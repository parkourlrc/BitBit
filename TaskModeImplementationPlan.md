# 聊天窗口任务模式实现方案

本文档详细阐述了在聊天窗口的“任务模式”下实现由路由Agent驱动的任务处理系统的具体方案，包括用户任务输入、任务拆解、Agent路由、Web3钱包绑定、任务定价、用户确认以及x402支付与Agent收益分配。

## 整体架构概览

为了在聊天窗口中实现任务模式功能，核心在于构建一个主进程的 `TaskRouter` 来协调任务的分析、Agent 的调度、Web3 支付和 x402 代币的分配。前端 [`src/_pages/Queue.tsx`](src/_pages/Queue.tsx) 将整合任务输入和展示的用户界面，并通过 IPC (进程间通信) 与主进程进行交互。

*   **前端 (Renderer Process - `src/`)**: 负责用户界面（任务输入、路由结果、价格显示、支付确认）。
*   **后端 (Main Process - `electron/`)**: 核心逻辑层，包含路由Agent、Agent库、Web3钱包集成、任务执行协调和x402支付机制。
*   **IPC通信 (Inter-Process Communication)**: 用于前端和后端之间的数据交换。

## 文件结构与关键文件变动

以下是实现此功能所需的核心文件及可能的修改点：

### 新增文件

*   [`src/types/task.ts`](src/types/task.ts): 定义任务相关的数据类型接口。
*   [`src/components/TaskMode/TaskInput.tsx`](src/components/TaskMode/TaskInput.tsx): 前端任务输入组件。
*   [`src/components/TaskMode/TaskDisplay.tsx`](src/components/TaskMode/TaskDisplay.tsx): 前端任务显示组件。
*   `electron/task/` 目录：
    *   [`electron/task/TaskRouter.ts`](electron/task/TaskRouter.ts): 路由Agent的核心逻辑。
    *   [`electron/task/AgentRegistry.ts`](electron/task/AgentRegistry.ts): Agent注册中心。
    *   [`electron/task/WalletService.ts`](electron/task/WalletService.ts): Web3钱包服务。
    *   [`electron/task/X402PaymentService.ts`](electron/task/X402PaymentService.ts): x402支付服务。
    *   [`electron/task/agents/SimpleAgent.ts`](electron/task/agents/SimpleAgent.ts): 示例Agent 1。
    *   [`electron/task/agents/WebSearchAgent.ts`](electron/task/agents/WebSearchAgent.ts): 示例Agent 2。

### 修改文件

*   [`src/_pages/Queue.tsx`](src/_pages/Queue.tsx): 集成任务模式UI。
*   [`electron/preload.ts`](electron/preload.ts): 暴露 IPC 渲染器接口。
*   [`electron/main.ts`](electron/main.ts): 初始化 IPC 处理器和 `TaskRouter`。
*   [`electron/ipcHandlers.ts`](electron/ipcHandlers.ts): 处理与任务模式相关的 IPC 事件。

## 具体实现步骤与方案

### 1. 定义任务相关的数据类型接口

在 [`src/types/task.ts`](src/types/task.ts) 中定义核心数据结构，确保前后端数据一致性。

```typescript
// src/types/task.ts

export interface Agent {
  id: string;
  name: string;
  description: string;
  // 其他 Agent 相关属性，如能力集、预估成本函数等
}

export interface TaskStep {
  description: string;
  agentId: string; // 负责执行该步骤的 Agent ID
  status: 'pending' | 'in-progress' | 'completed' | 'failed';
  result?: any;
}

export interface Task {
  id: string;
  userId: string;
  prompt: string; // 用户的原始任务描述
  status: 'analyzing' | 'awaiting-confirmation' | 'executing' | 'completed' | 'failed';
  analysis?: {
    breakdown: TaskStep[]; // 任务拆解
    suggestedAgents: Agent[]; // 建议使用的 Agent 列表
    estimatedPrice: string; // 预估价格 (如：ETH、token数量)
    paymentToken?: string; // 支付代币类型
  };
  walletAddress?: string; // 用户绑定的钱包地址
  transactionHash?: string; // 支付交易哈希
  executionResult?: any; // 最终执行结果
  errorMessage?: string; // 错误信息
}

export interface IpcRendererAPI {
  send: (channel: string, ...args: any[]) => void;
  receive: (channel: string, listener: (...args: any[]) => void) => () => void;
}

declare global {
  interface Window {
    electron: IpcRendererAPI;
  }
}
```

### 2. 设置Electron主进程与渲染进程的IPC通信基础

#### 2.1. 修改 [`electron/preload.ts`](electron/preload.ts)

通过 `contextBridge` 安全地向渲染进程暴露 IPC 功能。

```typescript
// electron/preload.ts (示例修改)

import { contextBridge, ipcRenderer } from 'electron';

// ... 其他 preload 逻辑

contextBridge.exposeInMainWorld('electron', {
  send: (channel: string, ...args: any[]) => ipcRenderer.send(channel, ...args),
  receive: (channel: string, listener: (...args: any[]) => void) => {
    const subscription = (_event: Electron.IpcRendererEvent, ...args: any[]) => listener(...args);
    ipcRenderer.on(channel, subscription);
    return () => ipcRenderer.removeListener(channel, subscription);
  },
  // 暴露与任务模式相关的具体 IPC 通道
  task: {
    requestAnalysis: (prompt: string) => ipcRenderer.invoke('task:requestAnalysis', prompt),
    confirmPayment: (taskId: string) => ipcRenderer.invoke('task:confirmPayment', taskId),
    onTaskUpdate: (callback: (task: Task) => void) => {
      const subscription = (_event: Electron.IpcRendererEvent, task: Task) => callback(task);
      ipcRenderer.on('task:update', subscription);
      return () => ipcRenderer.removeListener('task:update', subscription);
    },
    // ... 其他任务模式相关的 IPC 方法
  }
});
```

#### 2.2. 修改 [`electron/main.ts`](electron/main.ts)

在主进程中引入并初始化 IPC 处理器。

```typescript
// electron/main.ts (示例修改)

import { app, BrowserWindow, ipcMain } from 'electron';
// ... 其他导入

import { registerIpcHandlers } from './ipcHandlers'; // 导入 IPC 处理器注册函数
import { TaskRouter } from './task/TaskRouter'; // 导入 TaskRouter

let taskRouter: TaskRouter; // 声明 TaskRouter 实例

function createWindow() {
  const mainWindow = new BrowserWindow({
    // ... 窗口配置
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, // 确保 contextIsolation 启用
      nodeIntegration: false, // 确保 nodeIntegration 禁用
    },
  });

  // ... 加载 index.html

  // 初始化 TaskRouter
  taskRouter = new TaskRouter(mainWindow); // 传递 mainWindow 实例用于发送更新

  // 注册所有 IPC 处理器
  registerIpcHandlers(ipcMain, taskRouter); // 将 taskRouter 传递给 ipcHandlers
}

app.on('ready', createWindow);

// ... 其他 Electron 生命周期事件
```

#### 2.3. 新增/修改 [`electron/ipcHandlers.ts`](electron/ipcHandlers.ts)

处理所有与任务模式相关的 IPC 事件。

```typescript
// electron/ipcHandlers.ts

import { ipcMain } from 'electron';
import { TaskRouter } from './task/TaskRouter';
import { Task } from '../src/types/task'; // 导入 Task 接口

export function registerIpcHandlers(ipc: typeof ipcMain, taskRouter: TaskRouter) {

  // 接收渲染进程的任务分析请求
  ipc.handle('task:requestAnalysis', async (event, prompt: string): Promise<Task> => {
    console.log(`Received task analysis request: ${prompt}`);
    try {
      const task = await taskRouter.requestTaskAnalysis(event.sender, prompt);
      return task;
    } catch (error: any) {
      console.error('Task analysis failed:', error);
      // 返回一个包含错误信息的 Task 对象
      return {
        id: 'error-' + Date.now(),
        userId: 'renderer',
        prompt: prompt,
        status: 'failed',
        errorMessage: error.message || 'Unknown error during task analysis',
      };
    }
  });

  // 接收渲染进程的任务支付确认
  ipc.handle('task:confirmPayment', async (event, taskId: string): Promise<Task> => {
    console.log(`Received payment confirmation for task: ${taskId}`);
    try {
      const updatedTask = await taskRouter.confirmTaskPayment(event.sender, taskId);
      return updatedTask;
    } catch (error: any) {
      console.error('Task payment confirmation failed:', error);
      // 获取当前任务状态，并更新为失败
      const currentTask = taskRouter.getTaskById(taskId);
      if (currentTask) {
        currentTask.status = 'failed';
        currentTask.errorMessage = error.message || 'Unknown error during payment confirmation';
        taskRouter.notifyRendererTaskUpdate(currentTask);
        return currentTask;
      }
      return { // 如果任务不存在，返回一个错误任务
        id: taskId,
        userId: 'renderer',
        prompt: 'unknown',
        status: 'failed',
        errorMessage: error.message || 'Task not found or unknown error during payment confirmation',
      };
    }
  });

  // 其他 IPC 处理器...
}
```

### 3. 实现Agent注册中心与简易示例Agent

#### 3.1. Agent注册中心 ([`electron/task/AgentRegistry.ts`](electron/task/AgentRegistry.ts))

用于管理和分发 Agent 实例。

```typescript
// electron/task/AgentRegistry.ts

import { Agent, TaskStep } from '../../src/types/task'; // 确保路径正确

export interface IAgent {
  id: string;
  name: string;
  description: string;
  capabilities: string[]; // Agent 的能力列表，用于路由判断
  execute: (step: TaskStep, context: any) => Promise<any>; // 执行任务步骤的方法
  estimateCost: (step: TaskStep) => Promise<number>; // 评估成本的方法
}

export class AgentRegistry {
  private agents: Map<string, IAgent> = new Map();

  constructor() {
    this.registerAgent(new SimpleAgent());
    this.registerAgent(new WebSearchAgent());
    // 注册更多 Agent
  }

  registerAgent(agent: IAgent): void {
    if (this.agents.has(agent.id)) {
      console.warn(`Agent with ID ${agent.id} already registered. Overwriting.`);
    }
    this.agents.set(agent.id, agent);
  }

  getAgent(id: string): IAgent | undefined {
    return this.agents.get(id);
  }

  listAgents(): Agent[] {
    return Array.from(this.agents.values()).map(agent => ({
      id: agent.id,
      name: agent.name,
      description: agent.description,
      // ... 其他 Agent 属性
    }));
  }

  findAgentsByCapability(capability: string): IAgent[] {
    return Array.from(this.agents.values()).filter(agent =>
      agent.capabilities.includes(capability)
    );
  }
}
```

#### 3.2. 简易示例Agent ([`electron/task/agents/SimpleAgent.ts`](electron/task/agents/SimpleAgent.ts), [`electron/task/agents/WebSearchAgent.ts`](electron/task/agents/WebSearchAgent.ts))

实现 `IAgent` 接口，提供具体任务执行逻辑。

```typescript
// electron/task/agents/SimpleAgent.ts

import { IAgent } from '../AgentRegistry';
import { TaskStep } from '../../../src/types/task';

export class SimpleAgent implements IAgent {
  id = 'simple-agent';
  name = 'Simple Data Processor';
  description = 'Can process simple text data and return a modified version.';
  capabilities = ['text-processing', 'data-transformation'];

  async execute(step: TaskStep, context: any): Promise<any> {
    console.log(`SimpleAgent executing step: ${step.description}`);
    // 模拟耗时操作
    await new Promise(resolve => setTimeout(resolve, 1000));
    return {
      output: `Processed: ${step.description.toUpperCase()}`,
      originalContext: context,
    };
  }

  async estimateCost(step: TaskStep): Promise<number> {
    // 模拟成本评估，例如根据描述长度
    return step.description.length * 0.001; // 假设每个字符0.001单位成本
  }
}
```

```typescript
// electron/task/agents/WebSearchAgent.ts

import { IAgent } from '../AgentRegistry';
import { TaskStep } from '../../../src/types/task';
// 假设有一个 Web 搜索 API 客户端
// import { WebSearchAPI } from './webSearchApi';

export class WebSearchAgent implements IAgent {
  id = 'web-search-agent';
  name = 'Web Searcher';
  description = 'Can perform web searches to gather information.';
  capabilities = ['information-retrieval', 'web-search'];

  async execute(step: TaskStep, context: any): Promise<any> {
    console.log(`WebSearchAgent executing step: ${step.description}`);
    // 模拟 Web 搜索
    // const results = await WebSearchAPI.search(step.description);
    await new Promise(resolve => setTimeout(resolve, 2000)); // 模拟网络请求
    return {
      output: `Search results for "${step.description}": [Mock Result 1, Mock Result 2]`,
      query: step.description,
      context: context,
    };
  }

  async estimateCost(step: TaskStep): Promise<number> {
    // 模拟成本评估
    return 0.05; // 假设每次搜索固定成本
  }
}
```

### 4. 实现路由Agent骨架 ([`electron/task/TaskRouter.ts`](electron/task/TaskRouter.ts))

这是主进程中的核心，负责任务分析、Agent 选择、定价和协调执行。

```typescript
// electron/task/TaskRouter.ts

import { BrowserWindow, WebContents } from 'electron';
import { Task, TaskStep, Agent } from '../../src/types/task';
import { AgentRegistry, IAgent } from './AgentRegistry';
import { WalletService } from './WalletService';
import { X402PaymentService } from './X402PaymentService';

export class TaskRouter {
  private agentRegistry: AgentRegistry;
  private walletService: WalletService;
  private x402PaymentService: X402PaymentService;
  private tasks: Map<string, Task> = new Map(); // 存储当前活跃任务
  private mainWindow: BrowserWindow; // 用于向渲染进程发送更新

  constructor(mainWindow: BrowserWindow) {
    this.agentRegistry = new AgentRegistry();
    this.walletService = new WalletService(); // 实例化钱包服务
    this.x402PaymentService = new X402PaymentService(); // 实例化 x402 支付服务
    this.mainWindow = mainWindow;
  }

  // 向渲染进程发送任务更新
  notifyRendererTaskUpdate(task: Task): void {
    this.mainWindow.webContents.send('task:update', task);
  }

  getTaskById(taskId: string): Task | undefined {
    return this.tasks.get(taskId);
  }

  async requestTaskAnalysis(sender: WebContents, prompt: string): Promise<Task> {
    const taskId = `task-${Date.now()}`;
    const initialTask: Task = {
      id: taskId,
      userId: 'user-id-placeholder', // 实际应用中应获取真实用户ID
      prompt: prompt,
      status: 'analyzing',
    };
    this.tasks.set(taskId, initialTask);
    this.notifyRendererTaskUpdate(initialTask);

    try {
      // 1. 任务分析与拆解 (这里需要一个 LLM 来完成，目前先用模拟数据)
      const breakdown: TaskStep[] = await this.analyzeTaskWithLLM(prompt);

      // 2. 根据步骤匹配合适的 Agent
      const suggestedAgents: IAgent[] = [];
      for (const step of breakdown) {
        // 简单的 Agent 匹配逻辑，实际中可能更复杂，例如使用 LLM 进行匹配
        const suitableAgent = this.agentRegistry.findAgentsByCapability(step.description.includes('search') ? 'web-search' : 'text-processing')[0];
        if (suitableAgent) {
          step.agentId = suitableAgent.id;
          if (!suggestedAgents.some(a => a.id === suitableAgent.id)) {
            suggestedAgents.push(suitableAgent);
          }
        } else {
          throw new Error(`No suitable agent found for step: ${step.description}`);
        }
      }

      // 3. 评估任务难度与定价
      const estimatedPrice = await this.estimateTaskPrice(breakdown);

      const analyzedTask: Task = {
        ...initialTask,
        status: 'awaiting-confirmation',
        analysis: {
          breakdown: breakdown,
          suggestedAgents: suggestedAgents.map(a => ({ id: a.id, name: a.name, description: a.description })),
          estimatedPrice: estimatedPrice.toFixed(4), // 格式化价格
          paymentToken: 'ETH', // 假设使用 ETH 支付
        },
      };
      this.tasks.set(taskId, analyzedTask);
      this.notifyRendererTaskUpdate(analyzedTask);
      return analyzedTask;

    } catch (error: any) {
      console.error(`Error analyzing task ${taskId}:`, error);
      const failedTask: Task = {
        ...initialTask,
        status: 'failed',
        errorMessage: error.message,
      };
      this.tasks.set(taskId, failedTask);
      this.notifyRendererTaskUpdate(failedTask);
      throw error; // 将错误抛回给 IPC 调用者
    }
  }

  private async analyzeTaskWithLLM(prompt: string): Promise<TaskStep[]> {
    // 这是一个模拟的 LLM 任务分析和拆解过程
    console.log(`Simulating LLM analysis for: ${prompt}`);
    await new Promise(resolve => setTimeout(resolve, 1500)); // 模拟 LLM 调用延迟
    if (prompt.includes('search')) {
      return [
        { description: prompt, agentId: '', status: 'pending' },
      ];
    } else if (prompt.includes('process')) {
      return [
        { description: prompt, agentId: '', status: 'pending' },
      ];
    }
    return [
      { description: `Understand user request: ${prompt}`, agentId: '', status: 'pending' },
      { description: `Break down into sub-tasks for processing`, agentId: '', status: 'pending' },
      { description: `Synthesize final output`, agentId: '', status: 'pending' },
    ];
  }

  private async estimateTaskPrice(breakdown: TaskStep[]): Promise<number> {
    let totalCost = 0;
    for (const step of breakdown) {
      const agent = this.agentRegistry.getAgent(step.agentId);
      if (agent) {
        totalCost += await agent.estimateCost(step);
      }
    }
    // 增加一个基础费用或利润
    return totalCost * 1.2;
  }

  async confirmTaskPayment(sender: WebContents, taskId: string): Promise<Task> {
    const task = this.tasks.get(taskId);
    if (!task || task.status !== 'awaiting-confirmation' || !task.analysis) {
      throw new Error('Task not found or not awaiting confirmation.');
    }

    const updatedTask: Task = { ...task, status: 'executing' };
    this.tasks.set(taskId, updatedTask);
    this.notifyRendererTaskUpdate(updatedTask);

    try {
      // 1. 获取用户钱包地址 (这里需要从前端或某种配置中获取)
      const userWalletAddress = await this.walletService.getConnectedAddress(); // 假设钱包已连接
      if (!userWalletAddress) {
        throw new Error('No wallet connected for payment.');
      }
      updatedTask.walletAddress = userWalletAddress;
      this.notifyRendererTaskUpdate(updatedTask);


      // 2. 执行 Web3 支付
      const { estimatedPrice, paymentToken } = task.analysis;
      const txHash = await this.walletService.sendTransaction(userWalletAddress, parseFloat(estimatedPrice), paymentToken);
      updatedTask.transactionHash = txHash;
      this.notifyRendererTaskUpdate(updatedTask);

      // 3. 执行任务
      const executionResult = await this.executeTask(updatedTask);

      // 4. x402 POW 与收益分配
      await this.x402PaymentService.distributeRewards(updatedTask, executionResult);

      const completedTask: Task = {
        ...updatedTask,
        status: 'completed',
        executionResult: executionResult,
      };
      this.tasks.set(taskId, completedTask);
      this.notifyRendererTaskUpdate(completedTask);
      return completedTask;

    } catch (error: any) {
      console.error(`Error confirming payment or executing task ${taskId}:`, error);
      const failedTask: Task = { ...updatedTask, status: 'failed', errorMessage: error.message };
      this.tasks.set(taskId, failedTask);
      this.notifyRendererTaskUpdate(failedTask);
      throw error;
    }
  }

  private async executeTask(task: Task): Promise<any> {
    if (!task.analysis || !task.analysis.breakdown) {
      throw new Error('Task breakdown missing for execution.');
    }

    const results: any[] = [];
    let currentContext: any = { initialPrompt: task.prompt };

    for (let i = 0; i < task.analysis.breakdown.length; i++) {
      const step = task.analysis.breakdown[i];
      const agent = this.agentRegistry.getAgent(step.agentId);
      if (!agent) {
        throw new Error(`Agent ${step.agentId} not found for step "${step.description}".`);
      }

      step.status = 'in-progress';
      this.notifyRendererTaskUpdate(task); // 通知前端步骤状态更新

      try {
        const stepResult = await agent.execute(step, currentContext);
        step.status = 'completed';
        step.result = stepResult;
        results.push(stepResult);
        currentContext = { ...currentContext, ...stepResult }; // 更新上下文供后续步骤使用
      } catch (error: any) {
        step.status = 'failed';
        task.status = 'failed'; // 整个任务失败
        task.errorMessage = `Step "${step.description}" failed: ${error.message}`;
        this.notifyRendererTaskUpdate(task); // 通知前端任务失败
        throw error;
      }
      this.notifyRendererTaskUpdate(task); // 通知前端步骤状态更新
    }
    return results; // 返回所有步骤的结果
  }
}
```

### 5. 集成Web3钱包 ([`electron/task/WalletService.ts`](electron/task/WalletService.ts))

封装 Web3 钱包的连接、交易签名和支付功能。这里以 MetaMask 类似的浏览器扩展为例进行模拟。

```typescript
// electron/task/WalletService.ts

// 实际项目中会使用 web3.js 或 ethers.js
// import Web3 from 'web3'; 或 import { ethers } from 'ethers';

export class WalletService {
  private connectedAddress: string | null = null;
  // private web3: Web3; 或 private provider: ethers.Provider;

  constructor() {
    // 实际项目中，这里会初始化 Web3 提供者，例如通过 Electron 的 contextBridge 访问 window.ethereum
    // if (window.ethereum) {
    //   this.web3 = new Web3(window.ethereum);
    // } else {
    //   console.warn('MetaMask or other Web3 provider not detected.');
    // }
  }

  async connectWallet(): Promise<string> {
    console.log('Attempting to connect wallet...');
    // 模拟连接钱包
    await new Promise(resolve => setTimeout(resolve, 1000));
    this.connectedAddress = '0xAbc123...'; // 模拟连接后的地址
    console.log(`Wallet connected: ${this.connectedAddress}`);
    return this.connectedAddress;
  }

  getConnectedAddress(): string | null {
    return this.connectedAddress;
  }

  async sendTransaction(toAddress: string, amount: number, tokenSymbol: string = 'ETH'): Promise<string> {
    if (!this.connectedAddress) {
      throw new Error('Wallet not connected.');
    }
    console.log(`Sending ${amount} ${tokenSymbol} from ${this.connectedAddress} to ${toAddress}`);
    // 模拟发送交易
    await new Promise(resolve => setTimeout(resolve, 3000));
    const txHash = `0x${Math.random().toString(16).substr(2, 64)}`; // 模拟交易哈希
    console.log(`Transaction sent. Hash: ${txHash}`);
    return txHash;
  }

  // 更多钱包相关功能，如获取余额、切换网络等
}
```

### 6. 实现x402代币分配机制 ([`electron/task/X402PaymentService.ts`](electron/task/X402PaymentService.ts))

实现 x402 支付和 POW (工作量证明) 的分配机制。

```typescript
// electron/task/X402PaymentService.ts

import { Task, TaskStep } from '../../src/types/task';

export class X402PaymentService {
  constructor() {
    // 初始化 X402 相关合约或服务
  }

  async distributeRewards(task: Task, executionResult: any): Promise<void> {
    console.log(`Distributing X402 rewards for task ${task.id}...`);

    // 假设根据每个 Agent 的贡献进行 POW 验证和奖励分配
    const agentContributions = this.calculateAgentContributions(task.analysis?.breakdown || []);
    let totalRewardAmount = parseFloat(task.analysis?.estimatedPrice || '0') * 0.8; // 假设 80% 作为 Agent 奖励

    for (const [agentId, contributionWeight] of Object.entries(agentContributions)) {
      const rewardForAgent = totalRewardAmount * (contributionWeight as number);
      console.log(`Agent ${agentId} receives ${rewardForAgent.toFixed(4)} X402 tokens.`);
      // 这里可以调用智能合约或后端服务，将奖励分配给 Agent
      await this.sendRewardToAgent(agentId, rewardForAgent);
    }

    console.log('X402 rewards distribution completed.');
  }

  private calculateAgentContributions(breakdown: TaskStep[]): { [agentId: string]: number } {
    // 简单的模拟：每个完成的步骤贡献相等，由其 Agent 获得
    const contributions: { [agentId: string]: number } = {};
    const completedSteps = breakdown.filter(step => step.status === 'completed');
    if (completedSteps.length === 0) return {};

    const baseWeight = 1 / completedSteps.length;

    for (const step of completedSteps) {
      if (step.agentId) {
        contributions[step.agentId] = (contributions[step.agentId] || 0) + baseWeight;
      }
    }
    return contributions;
  }

  private async sendRewardToAgent(agentId: string, amount: number): Promise<void> {
    // 模拟链上奖励发放或通过中心化系统发放
    await new Promise(resolve => setTimeout(resolve, 500));
    console.log(`Simulated transfer of ${amount} X402 to Agent ${agentId} address.`);
    // 实际中可能调用智能合约:
    // await x402Contract.methods.transfer(agentAddress, amount).send({ from: distributorAddress });
  }
}
```

### 7. 搭建前端任务输入与显示组件 ([`src/components/TaskMode/TaskInput.tsx`](src/components/TaskMode/TaskInput.tsx), [`src/components/TaskMode/TaskDisplay.tsx`](src/components/TaskMode/TaskDisplay.tsx))

#### 7.1. 任务输入组件 ([`src/components/TaskMode/TaskInput.tsx`](src/components/TaskMode/TaskInput.tsx))

```typescript
// src/components/TaskMode/TaskInput.tsx

import React, { useState } from 'react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Task } from '../../types/task';

interface TaskInputProps {
  onTaskSubmit: (prompt: string) => Promise<Task>;
  isLoading: boolean;
}

export const TaskInput: React.FC<TaskInputProps> = ({ onTaskSubmit, isLoading }) => {
  const [prompt, setPrompt] = useState('');

  const handleSubmit = async () => {
    if (prompt.trim() && !isLoading) {
      await onTaskSubmit(prompt);
      setPrompt(''); // 提交后清空输入
    }
  };

  return (
    <div className="flex w-full max-w-sm items-center space-x-2 p-4">
      <Input
        type="text"
        placeholder="输入您想执行的任务..."
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            handleSubmit();
          }
        }}
        disabled={isLoading}
      />
      <Button onClick={handleSubmit} disabled={isLoading}>
        {isLoading ? '分析中...' : '提交任务'}
      </Button>
    </div>
  );
};
```

#### 7.2. 任务显示组件 ([`src/components/TaskMode/TaskDisplay.tsx`](src/components/TaskMode/TaskDisplay.tsx))

```typescript
// src/components/TaskMode/TaskDisplay.tsx

import React from 'react';
import { Task, TaskStep } from '../../types/task';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '../ui/card';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge'; // 假设你有一个 Badge 组件

interface TaskDisplayProps {
  task: Task;
  onConfirmPayment: (taskId: string) => void;
  isLoading: boolean;
}

const getStatusBadgeVariant = (status: Task['status'] | TaskStep['status']) => {
  switch (status) {
    case 'analyzing':
    case 'in-progress':
    case 'executing':
      return 'secondary';
    case 'awaiting-confirmation':
      return 'warning'; // 假设有 warning 变体
    case 'completed':
      return 'success'; // 假设有 success 变体
    case 'failed':
      return 'destructive';
    default:
      return 'default';
  }
};

export const TaskDisplay: React.FC<TaskDisplayProps> = ({ task, onConfirmPayment, isLoading }) => {
  return (
    <Card className="w-full max-w-sm mb-4">
      <CardHeader>
        <CardTitle>任务 ID: {task.id}</CardTitle>
        <CardDescription>
          <Badge variant={getStatusBadgeVariant(task.status)}>{task.status.toUpperCase()}</Badge>
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm font-medium">用户输入: {task.prompt}</p>
        {task.analysis && (
          <div className="mt-2">
            <h4 className="font-semibold">分析结果:</h4>
            <p className="text-sm">预估价格: {task.analysis.estimatedPrice} {task.analysis.paymentToken}</p>
            {task.walletAddress && (
              <p className="text-sm">您的钱包地址: {task.walletAddress.substring(0, 6)}...{task.walletAddress.substring(task.walletAddress.length - 4)}</p>
            )}
            {task.transactionHash && (
              <p className="text-sm">交易哈希: {task.transactionHash.substring(0, 6)}...</p>
            )}

            <h5 className="font-medium mt-2">任务拆解:</h5>
            <ul className="list-disc pl-5 text-sm">
              {task.analysis.breakdown.map((step, index) => (
                <li key={index}>
                  <Badge variant={getStatusBadgeVariant(step.status)} className="mr-2">{step.status.toUpperCase()}</Badge>
                  {step.description} (Agent: {step.agentId || 'N/A'})
                  {step.result && (
                    <p className="text-xs text-gray-500 mt-1">结果: {JSON.stringify(step.result.output || step.result)}</p>
                  )}
                </li>
              ))}
            </ul>
            {task.analysis.suggestedAgents.length > 0 && (
              <>
                <h5 className="font-medium mt-2">建议 Agent:</h5>
                <p className="text-sm">
                  {task.analysis.suggestedAgents.map(a => a.name).join(', ')}
                </p>
              </>
            )}
          </div>
        )}

        {task.executionResult && task.status === 'completed' && (
          <div className="mt-2">
            <h4 className="font-semibold">最终结果:</h4>
            <pre className="text-xs p-2 bg-gray-100 rounded overflow-auto">
              {JSON.stringify(task.executionResult, null, 2)}
            </pre>
          </div>
        )}

        {task.errorMessage && (
          <p className="text-sm text-red-500 mt-2">错误: {task.errorMessage}</p>
        )}
      </CardContent>
      <CardFooter className="flex justify-end">
        {task.status === 'awaiting-confirmation' && (
          <Button onClick={() => onConfirmPayment(task.id)} disabled={isLoading}>
            {isLoading ? '确认中...' : `确认支付 ${task.analysis?.estimatedPrice} ${task.analysis?.paymentToken}`}
          </Button>
        )}
      </CardFooter>
    </Card>
  );
};
```

### 8. 将任务模式集成到 [`src/_pages/Queue.tsx`](src/_pages/Queue.tsx)

修改 `Queue.tsx`，添加任务模式的 UI 和逻辑。

```typescript
// src/_pages/Queue.tsx (示例修改)

import React, { useState, useEffect } from 'react';
import { TaskInput } from '../components/TaskMode/TaskInput';
import { TaskDisplay } from '../components/TaskMode/TaskDisplay';
import { Task } from '../types/task';
// ... 其他导入

const Queue: React.FC = () => {
  const [activeTasks, setActiveTasks] = useState<Task[]>([]);
  const [isTaskLoading, setIsTaskLoading] = useState(false);

  useEffect(() => {
    // 监听主进程的任务更新
    const unsubscribe = window.electron.task.onTaskUpdate((updatedTask) => {
      setActiveTasks((prevTasks) => {
        const existingTaskIndex = prevTasks.findIndex(t => t.id === updatedTask.id);
        if (existingTaskIndex > -1) {
          const newTasks = [...prevTasks];
          newTasks[existingTaskIndex] = updatedTask;
          return newTasks;
        }
        return [...prevTasks, updatedTask]; // 新任务直接添加
      });
      // 如果任务完成或失败，停止加载状态
      if (updatedTask.status === 'completed' || updatedTask.status === 'failed') {
        setIsTaskLoading(false);
      }
    });

    return () => {
      unsubscribe(); // 组件卸载时取消订阅
    };
  }, []);

  const handleTaskSubmit = async (prompt: string) => {
    setIsTaskLoading(true);
    try {
      // 通过 IPC 向主进程请求任务分析
      const newTask = await window.electron.task.requestAnalysis(prompt);
      // 任务分析请求成功后，状态会在 onTaskUpdate 中更新
      return newTask;
    } catch (error) {
      console.error('Failed to request task analysis:', error);
      setIsTaskLoading(false);
      // 返回一个错误任务或重新抛出错误
      throw error;
    }
  };

  const handleConfirmPayment = async (taskId: string) => {
    setIsTaskLoading(true);
    try {
      // 通过 IPC 向主进程确认支付
      await window.electron.task.confirmPayment(taskId);
      // 支付确认成功后，状态会在 onTaskUpdate 中更新
    } catch (error) {
      console.error('Failed to confirm payment:', error);
      setIsTaskLoading(false);
    }
  };

  return (
    <div className="queue-page p-4">
      {/* ... 其他 Queue 页面内容 */}

      <h2 className="text-xl font-bold mb-4">任务模式</h2>
      <TaskInput onTaskSubmit={handleTaskSubmit} isLoading={isTaskLoading} />

      <div className="mt-4">
        {activeTasks.map((task) => (
          <TaskDisplay
            key={task.id}
            task={task}
            onConfirmPayment={handleConfirmPayment}
            isLoading={isTaskLoading && task.id === activeTasks[activeTasks.length - 1]?.id} // 只对最新任务显示加载状态
          />
        ))}
      </div>
    </div>
  );
};

export default Queue;
```

### 9. 完善前端UI交互与状态显示

*   **任务状态可视化**: 在 [`TaskDisplay.tsx`](src/components/TaskMode/TaskDisplay.tsx) 中，根据 `Task['status']` 和 `TaskStep['status']` 字段，使用不同的 `Badge` 变体或 UI 元素展示 "Analyzing"、"Awaiting Confirmation"、"Executing"、"Completed"、"Failed" 等状态。
*   **任务详情展示**: 清晰地展示路由 Agent 分析出的任务拆解步骤、建议的 Agent 列表、预估的价格、以及 Web3 钱包地址和交易哈希等信息。使用 `Card` 和列表结构来组织信息。
*   **用户操作提示与反馈**: 当任务需要用户确认时，显示明确的确认按钮和提示信息。支付成功或失败后，通过 `Toast` 组件显示临时的成功或失败提示。
*   **Agent 输出展示**: 任务完成后，展示 Agent 的执行结果，确保链接可点击。
*   **错误处理与显示**: 在 [`TaskDisplay.tsx`](src/components/TaskMode/TaskDisplay.tsx) 中以用户友好的方式显示错误信息。
*   **加载状态与禁用交互**: 在主进程处理耗时操作期间，前端应显示加载指示器，并禁用可能导致冲突的用户交互元素。

### 10. 进行系统测试与调试

*   **单元测试**:
    *   **Agent**: 为 `SimpleAgent` 和 `WebSearchAgent` 编写单元测试，验证其在给定输入时是否能返回正确的输出。
    *   **`WalletService`**: 测试钱包连接、地址获取、交易签名和发送功能。
    *   **`X402PaymentService`**: 测试 POW 验证逻辑和代币分配机制。
    *   **`TaskRouter`**: 验证任务分析、Agent 选择、定价等核心逻辑。
*   **集成测试**:
    *   **IPC 通信**: 验证渲染进程和主进程之间的 IPC 消息传递是否正确。
    *   **`TaskRouter` 与 Agent**: 测试 `TaskRouter` 能否正确地选择、调用 Agent，并处理结果。
    *   **`TaskRouter` 与 `WalletService` / `X402PaymentService`**: 模拟支付确认，测试 `TaskRouter` 能否正确触发支付流程并更新任务状态。
*   **端到端测试 (E2E Tests)**:
    *   使用 Puppeteer 或 Spectron 编写 E2E 测试，模拟用户完整操作流程：输入任务 -> 显示分析结果和价格 -> 确认支付 -> 显示任务执行中 -> 显示任务完成和结果。
    *   验证 UI 状态、文本内容、以及最终结果的正确性。
*   **调试策略**:
    *   **Electron 主进程调试**: 在 VS Code 中配置 Electron 主进程的调试，设置断点，并使用 `console.log()` 追踪执行流程。
    *   **Electron 渲染进程调试**: 利用 Chromium DevTools (通过 `Ctrl+Shift+I` 或 `Cmd+Option+I` 打开) 调试前端代码。
    *   **网络请求监控**: 使用 DevTools 的 "Network" 标签页监控 Web3 钱包或外部服务的 API 请求。
    *   **日志记录**: 在主进程和渲染进程中实现结构化的日志记录，便于故障排查。

这份文档包含了实现您所需功能的完整方案。