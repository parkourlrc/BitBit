# 聊天窗口任务模式项目优化方案 (基于现有 `Queue.tsx` 改造版 - 小步快跑)

这份文档将实现聊天窗口任务模式的方案细化为一系列更小的、按功能划分的模块。目标是让您能以小步快跑的方式逐步实现功能，最大限度地利用现有代码，降低初始复杂性，并允许您在每个小功能完成后进行独立的测试和验证。

## 模块 1: `isTaskMode` 状态的利用与任务输入行为调整 (前端)

**目标**: 利用 `src/_pages/Queue.tsx` 中已有的 `isTaskMode` 状态来切换 UI 视图，并在任务模式下，**直接使用现有的聊天输入框**来接收任务提示，其提交行为将转变为任务提交。
**主要涉及文件**:
*   [`src/_pages/Queue.tsx`](src/_pages/Queue.tsx) (修改)
*   [`src/types/task.ts`](src/types/task.ts) (新增 - 仅定义最基础的 `TaskPrompt` 接口)

**关键任务**:
1.  **最小化 `src/types/task.ts`**:
    *   创建 [`src/types/task.ts`](src/types/task.ts) 文件，只定义一个最基本的任务提示接口：
        ```typescript
        // src/types/task.ts
        export interface TaskPrompt {
          prompt: string;
        }
        // 后续模块会逐步完善此文件
        ```
2.  **在 `Queue.tsx` 中利用 `isTaskMode` 调整输入框行为**:
    *   在 `Queue: React.FC<QueueProps>` 组件内部，您已经定义了 `const [isTaskMode, setIsTaskMode] = useState(false)`。
    *   找到渲染聊天输入框的 JSX 部分。这涉及到 `<input />` 或类似输入组件，以及与 `chatInput` (用于绑定输入值) 和 `setChatInput` (用于更新输入值) 相关的逻辑。
    *   **可选优化**: 根据 `isTaskMode` 的值，修改输入框的 `placeholder` 文本。这有助于用户区分当前是聊天模式还是任务模式。
        *   例如：`placeholder={isTaskMode ? "输入您想要执行的任务..." : "输入您要聊天内容..."}`
    *   **核心修改**: 调整用于发送消息的函数（例如 `handleSendMessage`）。此函数通常由提交按钮或回车键触发。
        *   在 `handleSendMessage` 内部，添加条件判断：
            *   如果 `isTaskMode` 为 `true`，则不再执行常规的聊天消息发送逻辑，而是调用一个新的 `handleTaskSubmit` 函数，并将 `chatInput` 的内容作为 `prompt` 传递。
            *   如果 `isTaskMode` 为 `false`，则保留原有的聊天消息发送逻辑。
3.  **在 `Queue.tsx` 中添加 `handleTaskSubmit` 骨架**:
    *   在 `Queue` 组件内部定义一个 `handleTaskSubmit(prompt: string)` 函数。
    *   此函数目前仅需 `console.log("任务模式：前端接收到任务提示:", prompt)`，并清空 `chatInput`。

**示例 `Queue.tsx` (关键部分修改)**:
```typescript
// src/_pages/Queue.tsx (示例关键修改)
// ... 其他 import 和组件定义

const Queue: React.FC<QueueProps> = ({ setView }) => {
  // ... 现有状态和 hooks
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<{role: "user"|"gemini" | "assistant", text: string, hasImages?: boolean, images?: File[]}[]>([])
  const [attachedImages, setAttachedImages] = useState<File[]>([])
  const [chatLoading, setChatLoading] = useState(false)
  const [isChatOpen, setIsChatOpen] = useState(true)
  const [isTaskMode, setIsTaskMode] = useState(false) // 假设这是您已有的状态

  // ... 其他现有函数

  const handleTaskSubmit = (prompt: string) => {
    console.log("任务模式：前端接收到任务提示:", prompt);
    // 后续模块会在这里添加 IPC 调用
    setChatInput(""); // 清空输入框
  };

  const handleSendMessage = async () => {
    if (chatLoading) return;

    const currentInput = chatInput.trim();
    if (!currentInput && attachedImages.length === 0) return;

    if (isTaskMode) { // 如果是任务模式
      handleTaskSubmit(currentInput);
      return; // 阻止执行常规聊天发送逻辑
    }

    // --- 以下是常规聊天发送逻辑 (保持不变) ---
    // ... 现有代码来处理聊天消息发送
  };

  return (
    <div className="queue-page p-4">
      {/* ... 现有 UI 元素，包括模式切换按钮（假设您已有） */}

      {/* 现有输入框部分，现在它将根据 isTaskMode 调整其内部行为 */}
      <div className="chat-input-area">
        <input
          type="text"
          placeholder={isTaskMode ? "输入您想要执行的任务..." : "输入您要聊天内容..."}
          value={chatInput}
          onChange={(e) => setChatInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              handleSendMessage(); // 依然调用 handleSendMessage，让其内部判断模式
            }
          }}
          // ... 其他输入框属性
        />
        <button onClick={handleSendMessage} disabled={chatLoading}>
          {isTaskMode ? "提交任务" : "发送"}
        </button>
      </div>

      {/* 现有消息显示区域，后续模块会改造此区域来显示任务结果 */}
      {/* {chatMessages.map((msg, index) => (
        <div key={index}>
          <MessageContent message={msg.text} hasImages={msg.hasImages} role={msg.role} />
        </div>
      ))} */}
    </div>
  );
};

export default Queue;
```

**验证**:
*   在 `Queue` 页面，通过您已有的方式将 `isTaskMode` 切换为 `true`。
*   当 `isTaskMode` 为 `true` 时，输入框的 `placeholder` 文本会显示“输入您想要执行的任务...” (如果实现了)。
*   在任务模式下，**使用现有的输入框**输入文本并点击**现有的发送按钮**后，渲染进程的控制台应该打印出 `任务模式：前端接收到任务提示: [您的输入内容]`。

---

## 模块 2: 任务提示发送到主进程 (最小化 IPC)

**目标**: 建立从渲染进程发送任务提示到主进程的最基本 IPC 通信，主进程仅做接收并打印。
**主要涉及文件**:
*   [`src/_pages/Queue.tsx`](src/_pages/Queue.tsx) (修改)
*   [`electron/preload.ts`](electron/preload.ts) (修改)
*   [`electron/main.ts`](electron/main.ts) (修改)
*   [`electron/ipcHandlers.ts`](electron/ipcHandlers.ts) (新增)
*   [`src/types/electron.d.ts`](src/types/electron.d.ts) (修改 - 确保 `window.electron` 接口声明完整)

**关键任务**:
1.  **修改 `src/types/electron.d.ts` (更新 `ElectronAPI` 接口)**:
    *   确保 `ElectronAPI` 包含 `task` 属性及其方法。
        ```typescript
        // src/types/electron.d.ts (示例修改，合并到您现有文件中)
        import { Task } from './task'; // 导入 Task 接口 (Task 接口会在模块 3 中完善)

        export interface ElectronAPI {
          sendMessage: (message: string) => void;
          // ... 其他已有的 IPC 方法
          task: {
            sendTaskPrompt: (prompt: string) => void;
            // 后续模块会在这里添加更多 IPC 方法
          };
        }

        declare global {
          interface Window {
            electron: ElectronAPI;
          }
        }
        ```
2.  **修改 `electron/preload.ts`**:
    *   在 `contextBridge.exposeInMainWorld('electron', { ... })` 中，添加一个用于发送任务提示的 IPC 方法：
        ```typescript
        // electron/preload.ts (示例修改)
        import { contextBridge, ipcRenderer } from 'electron';
        // ... 其他 import

        contextBridge.exposeInMainWorld('electron', {
          sendMessage: (message: string) => ipcRenderer.send('message:send', message),
          // ... 其他已有的 IPC 暴露
          task: {
            sendTaskPrompt: (prompt: string) => ipcRenderer.send('task:sendPrompt', prompt),
            // 后续模块会在这里添加更多 IPC 方法
          }
        });
        ```
3.  **创建 `electron/ipcHandlers.ts`**:
    *   创建此文件，并添加一个处理器函数。
    *   **注意**: 暂时不依赖 `TaskRouter` 实例，只做简单打印。
        ```typescript
        // electron/ipcHandlers.ts
        import { ipcMain } from 'electron';

        export function registerIpcHandlers() {
          ipcMain.on('task:sendPrompt', (event, prompt: string) => {
            console.log(`主进程收到任务提示: ${prompt}`);
            // 后续模块会在这里处理任务提示
          });
          // 后续模块会在这里添加更多 IPC 处理器
        }
        ```
4.  **修改 `electron/main.ts`**:
    *   导入 `registerIpcHandlers` 函数并在 `createWindow` 中调用它：
        ```typescript
        // electron/main.ts (示例修改)
        import { app, BrowserWindow, ipcMain } from 'electron';
        import * as path from 'path'; // 确保 path 已导入
        import { registerIpcHandlers } from './ipcHandlers'; // 导入 IPC 处理器

        function createWindow() {
          const mainWindow = new BrowserWindow({
            // ... 现有窗口配置
            webPreferences: {
              preload: path.join(__dirname, 'preload.js'),
              contextIsolation: true,
              nodeIntegration: false,
            },
          });

          // ... 加载 index.html 等现有逻辑

          registerIpcHandlers(); // 注册 IPC 处理器
        }
        // ... app.on('ready', createWindow); 等现有 Electron 生命周期事件
        ```
5.  **修改 `src/_pages/Queue.tsx`**:
    *   `handleTaskSubmit` 函数现在应该调用 `window.electron.task.sendTaskPrompt(prompt)`。
        ```typescript
        // src/_pages/Queue.tsx (handleTaskSubmit 函数修改)
        const handleTaskSubmit = (prompt: string) => {
          console.log("前端发送任务提示:", prompt);
          // 确保 window.electron 和 window.electron.task 存在
          if (window.electron && window.electron.task && window.electron.task.sendTaskPrompt) {
            window.electron.task.sendTaskPrompt(prompt); // 调用新的 IPC 方法
          } else {
            console.error("Electron IPC 'task.sendTaskPrompt' not available.");
          }
          setChatInput(""); // 清空输入框
        };
        ```

**验证**:
*   在任务模式下，**使用现有的输入框**输入文本并点击**现有的发送按钮**后，**主进程的控制台**（您运行 Electron 应用的终端）应该打印出 `主进程收到任务提示: [您的输入内容]`。
*   确认 `src/types/electron.d.ts`、`electron/preload.ts` 和 `electron/ipcHandlers.ts` 中只包含了此功能所需的最小 IPC 通道和类型定义。

---

## 模块 3: 最小化 Agent 骨架与模拟响应 (主进程)

**目标**: 建立 Agent 的概念和注册机制，让主进程能够模拟 Agent 对任务提示进行“处理”，并返回一个模拟的“结果”给渲染进程。
**主要涉及文件**:
*   [`src/types/task.ts`](src/types/task.ts) (修改 - 完善 `Task` 接口)
*   [`electron/task/IAgent.ts`](electron/task/IAgent.ts) (新增)
*   [`electron/task/AgentRegistry.ts`](electron/task/AgentRegistry.ts) (新增)
*   [`electron/task/agents/MockAgent.ts`](electron/task/agents/MockAgent.ts) (新增)
*   [`electron/task/TaskRouter.ts`](electron/task/TaskRouter.ts) (新增 - 仅包含 Agent 交互逻辑骨架)
*   [`electron/main.ts`](electron/main.ts) (修改)
*   [`electron/ipcHandlers.ts`](electron/ipcHandlers.ts) (修改)
*   [`electron/preload.ts`](electron/preload.ts) (修改 - 增加 `onTaskUpdate`)
*   [`src/types/electron.d.ts`](src/types/electron.d.ts) (修改 - 增加 `onTaskUpdate`)

**关键任务**:
1.  **完善 `src/types/task.ts`**:
    *   在现有 `TaskPrompt` 接口的基础上，添加 `Task` 接口的最小定义，并更新 `IpcRendererAPI` 和 `Window` 接口。
        ```typescript
        // src/types/task.ts (示例修改，合并到您现有文件中)
        export interface TaskPrompt {
          prompt: string;
        }

        export interface Task {
          id: string;
          prompt: string;
          status: 'pending' | 'analyzing' | 'completed' | 'failed';
          result?: string; // 模拟结果
          errorMessage?: string;
        }

        // --- 建议将以下部分移动到 src/types/electron.d.ts 中，确保类型定义的集中管理 ---
        // 以下内容假设您在 src/types/electron.d.ts 中进行更新
        /*
        // src/types/electron.d.ts
        import { Task } from './task'; // 确保 Task 接口从 task.ts 导入

        export interface ElectronAPI {
          sendMessage: (message: string) => void;
          // ... 其他已有的 IPC 方法

          task: {
            sendTaskPrompt: (prompt: string) => void;
            onTaskUpdate: (callback: (task: Task) => void) => () => void; // 用于接收任务更新
          };
        }

        declare global {
          interface Window {
            electron: ElectronAPI;
          }
        }
        */
        ```
    *   **重要提示**: 您的项目已有 `src/types/electron.d.ts`，强烈建议将 `ElectronAPI` 和 `declare global` 的定义移动到 `src/types/electron.d.ts` 中，并确保 `Task` 接口也被正确导入。这里为避免冗余和冲突，只给出 `task.ts` 中 `Task` 接口的更新，并提示 `electron.d.ts` 的更新方式。
2.  **定义 `IAgent`**:
    *   创建 `electron/task/IAgent.ts` 文件，定义 `IAgent` 接口，包含 `id`, `name`, `execute(prompt: string): Promise<string>` 方法。
        ```typescript
        // electron/task/IAgent.ts
        export interface IAgent {
          id: string;
          name: string;
          execute: (prompt: string) => Promise<string>;
        }
        ```
3.  **创建 `MockAgent.ts`**:
    *   创建 `electron/task/agents/MockAgent.ts`，实现 `IAgent` 接口，并返回模拟响应：
        ```typescript
        // electron/task/agents/MockAgent.ts
        import { IAgent } from '../IAgent'; // 确保路径正确

        export class MockAgent implements IAgent {
          id = 'mock-agent-001';
          name = 'Mock Processor Agent';

          async execute(prompt: string): Promise<string> {
            console.log(`MockAgent 正在处理任务: "${prompt}"`);
            await new Promise(resolve => setTimeout(resolve, 1000)); // 模拟异步处理
            return `MockAgent 已完成任务："${prompt}" 的处理，这是模拟结果。`;
          }
        }
        ```
4.  **创建 `AgentRegistry.ts`**:
    *   创建 `electron/task/AgentRegistry.ts` 类，负责注册和获取 `IAgent` 实例：
        ```typescript
        // electron/task/AgentRegistry.ts
        import { IAgent } from './IAgent';
        import { MockAgent } from './agents/MockAgent'; // 导入 MockAgent

        export class AgentRegistry {
          private agents: Map<string, IAgent> = new Map();

          constructor() {
            this.registerAgent(new MockAgent());
            // 后续模块会注册更多 Agent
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
        }
        ```
5.  **创建 `TaskRouter.ts`**:
    *   创建 `electron/task/TaskRouter.ts`，包含核心逻辑骨架：
        ```typescript
        // electron/task/TaskRouter.ts
        import { WebContents } from 'electron';
        import { Task } from '../../src/types/task'; // 确保路径正确
        import { AgentRegistry } from './AgentRegistry';

        export class TaskRouter {
          private agentRegistry: AgentRegistry;
          private tasks: Map<string, Task> = new Map(); // 存储活跃任务，以便后续更新

          constructor() {
            this.agentRegistry = new AgentRegistry();
          }

          // 用于向渲染进程发送任务更新
          notifyRendererTaskUpdate(sender: WebContents, task: Task): void {
            sender.send('task:update', task);
          }

          async processTaskPrompt(sender: WebContents, prompt: string): Promise<Task> {
            const taskId = `task-${Date.now()}`;
            let currentTask: Task = {
              id: taskId,
              prompt: prompt,
              status: 'pending',
            };
            this.tasks.set(taskId, currentTask);
            this.notifyRendererTaskUpdate(sender, currentTask); // 发送初始状态

            try {
              // 模拟任务处理流程
              currentTask.status = 'analyzing';
              this.notifyRendererTaskUpdate(sender, currentTask); // 更新为分析中

              const mockAgent = this.agentRegistry.getAgent('mock-agent-001');
              if (!mockAgent) {
                throw new Error('MockAgent not found in registry.');
              }
              const result = await mockAgent.execute(prompt); // 调用 MockAgent 处理任务

              currentTask = { ...currentTask, status: 'completed', result: result };
              this.notifyRendererTaskUpdate(sender, currentTask); // 更新为完成
              return currentTask;

            } catch (error: any) {
              currentTask = { ...currentTask, status: 'failed', errorMessage: error.message };
              this.notifyRendererTaskUpdate(sender, currentTask); // 更新为失败
              throw error; // 将错误抛出，以便 IPC 处理器可以捕获
            }
          }
        }
        ```
6.  **修改 `electron/main.ts`**:
    *   实例化 `TaskRouter`。
    *   在 `createWindow` 中，获取 `mainWindow.webContents` 的引用，并将其传递给 `registerIpcHandlers`。
        ```typescript
        // electron/main.ts (示例修改)
        import { app, BrowserWindow, ipcMain, WebContents } from 'electron';
        import * as path from 'path';
        import { registerIpcHandlers } from './ipcHandlers';
        import { TaskRouter } from './task/TaskRouter'; // 导入 TaskRouter

        let taskRouter: TaskRouter;
        // 使用一个 Map 来管理所有窗口的 webContents，以便 TaskRouter 可以向特定窗口发送更新
        const webContentsMap = new Map<number, WebContents>();

        function createWindow() {
          const mainWindow = new BrowserWindow({
            // ... 现有窗口配置
            webPreferences: {
              preload: path.join(__dirname, 'preload.js'),
              contextIsolation: true,
              nodeIntegration: false,
            },
          });

          webContentsMap.set(mainWindow.id, mainWindow.webContents); // 存储 webContents 引用
          taskRouter = new TaskRouter(); // 实例化 TaskRouter

          registerIpcHandlers(ipcMain, taskRouter, webContentsMap); // 传递 taskRouter 和 webContentsMap

          // ... 加载 index.html 等现有逻辑

          mainWindow.on('closed', () => {
            webContentsMap.delete(mainWindow.id); // 窗口关闭时移除引用
          });
        }
        // ... app.on('ready', createWindow); 等现有 Electron 生命周期事件
        ```
7.  **修改 `electron/ipcHandlers.ts`**:
    *   修改 `registerIpcHandlers` 函数签名，接收 `TaskRouter` 和 `webContentsMap` 实例。
    *   修改 `task:sendPrompt` 处理器，调用 `TaskRouter.processTaskPrompt`。
        ```typescript
        // electron/ipcHandlers.ts (示例修改)
        import { ipcMain, WebContents } from 'electron';
        import { TaskRouter } from './task/TaskRouter'; // 导入 TaskRouter

        // 接收 taskRouter 和 webContentsMap 实例
        export function registerIpcHandlers(ipc: typeof ipcMain, taskRouter: TaskRouter, webContentsMap: Map<number, WebContents>) {
          ipc.on('task:sendPrompt', async (event, prompt: string) => {
            console.log(`IPC 接收到任务提示: ${prompt}`);
            try {
              // 调用 TaskRouter 处理任务，并传递 event.sender 用于发送更新
              await taskRouter.processTaskPrompt(event.sender, prompt);
            } catch (error) {
              console.error('处理任务提示失败:', error);
              // 可以在这里发送一个失败的任务更新到渲染进程
            }
          });
          // 后续模块会在这里添加更多 IPC 处理器
        }
        ```
8.  **修改 `electron/preload.ts` (再次)**:
    *   在 `electron.task` 中添加 `onTaskUpdate` 方法，用于渲染进程监听主进程发送的任务更新。
        ```typescript
        // electron/preload.ts (示例修改)
        import { contextBridge, ipcRenderer } from 'electron';
        import { Task } from '../../src/types/task'; // 导入 Task 接口

        contextBridge.exposeInMainWorld('electron', {
          sendMessage: (message: string) => ipcRenderer.send('message:send', message),
          // ... 其他已有的 IPC 暴露
          task: {
            sendTaskPrompt: (prompt: string) => ipcRenderer.send('task:sendPrompt', prompt),
            onTaskUpdate: (callback: (task: Task) => void) => {
              const subscription = (_event: Electron.IpcRendererEvent, task: Task) => callback(task);
              ipcRenderer.on('task:update', subscription);
              return () => ipcRenderer.removeListener('task:update', subscription);
            },
          }
        });
        ```

**验证**:
*   前端提交任务后，主进程能通过 `TaskRouter` 调用 `MockAgent`。
*   渲染进程能够通过 `window.electron.task.onTaskUpdate` 接收到任务状态的实时更新，包括 `pending`, `analyzing`, `completed` 状态，以及 `MockAgent` 返回的模拟结果。

---

## 模块 4: 任务结果显示在 `Queue.tsx` 中 (前端)

**目标**: 在 `Queue.tsx` 中已有的消息显示区域，显示主进程返回的模拟任务结果。
**主要涉及文件**:
*   [`src/_pages/Queue.tsx`](src/_pages/Queue.tsx) (修改)

**关键任务**:
1.  **在 `Queue.tsx` 中管理 `activeTasks`**:
    *   在 `Queue` 组件内部添加一个状态 `activeTasks: Task[]`，用于存储所有正在进行或已完成的任务。
    *   在 `useEffect` 中监听 `window.electron.task.onTaskUpdate` 事件。当收到任务更新时：
        *   如果任务 ID 已存在于 `activeTasks` 中，则更新该任务。
        *   如果任务 ID 不存在，则将新任务添加到 `activeTasks` 列表中。
2.  **在 `Queue.tsx` 中渲染 `activeTasks`**:
    *   在 `isTaskMode` 为 `true` 时，**替换**或**补充**现有的消息显示区域来显示 `activeTasks`。
    *   可以创建一个简单的组件或直接在 `Queue.tsx` 中渲染一个简洁的 `div` 或 `Card` 来显示 `Task.id`、`Task.prompt`、`Task.status` 和 `Task.result`。
    *   **重要**: 确保任务模式下的消息显示与常规聊天消息显示区分开来。这意味着在任务模式下，您可能需要隐藏常规的 `chatMessages` 列表，而只显示 `activeTasks` 的内容。

**示例 `Queue.tsx` (关键部分修改)**:
```typescript
// src/_pages/Queue.tsx (示例关键修改)
import React, { useState, useEffect, useRef } from "react"
// ... 其他 import

import { Task } from '../types/task'; // 导入 Task 接口

const Queue: React.FC<QueueProps> = ({ setView }) => {
  // ... 现有状态和 hooks
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<{role: "user"|"gemini" | "assistant", text: string, hasImages?: boolean, images?: File[]}[]>([])
  const [attachedImages, setAttachedImages] = useState<File[]>([])
  const [chatLoading, setChatLoading] = useState(false)
  const [isChatOpen, setIsChatOpen] = useState(true)
  const [isTaskMode, setIsTaskMode] = useState(false) // 您已有的状态

  const [activeTasks, setActiveTasks] = useState<Task[]>([]); // 新增：管理活跃任务

  // ... 其他现有函数

  // 监听主进程的任务更新
  useEffect(() => {
    if (window.electron && window.electron.task && window.electron.task.onTaskUpdate) {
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
      });
      return () => {
        unsubscribe(); // 组件卸载时取消订阅
      };
    }
  }, []);

  const handleTaskSubmit = (prompt: string) => {
    console.log("前端发送任务提示:", prompt);
    if (window.electron && window.electron.task && window.electron.task.sendTaskPrompt) {
      window.electron.task.sendTaskPrompt(prompt); // 调用新的 IPC 方法
    }
    setChatInput(""); // 清空输入框
  };

  const handleSendMessage = async () => {
    if (chatLoading) return;

    const currentInput = chatInput.trim();
    if (!currentInput && attachedImages.length === 0) return;

    if (isTaskMode) { // 如果是任务模式
      handleTaskSubmit(currentInput);
      return; // 阻止执行常规聊天发送逻辑
    }

    // --- 以下是常规聊天发送逻辑 (保持不变) ---
    // ... 现有代码来处理聊天消息发送
  };

  return (
    <div className="queue-page p-4">
      {/* ... 现有 UI 元素，包括模式切换按钮（假设您已有） */}

      {/* 现有输入框部分，现在它将根据 isTaskMode 调整其内部行为 */}
      <div className="chat-input-area">
        <input
          type="text"
          placeholder={isTaskMode ? "输入您想要执行的任务..." : "输入您要聊天内容..."}
          value={chatInput}
          onChange={(e) => setChatInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              handleSendMessage(); // 依然调用 handleSendMessage，让其内部判断模式
            }
          }}
          // ... 其他输入框属性
        />
        <button onClick={handleSendMessage} disabled={chatLoading}>
          {isTaskMode ? "提交任务" : "发送"}
        </button>
      </div>

      {isTaskMode ? ( // 任务模式下的显示区域
        <div className="task-display-area mt-4">
          <h2 className="text-xl font-bold mb-2">活跃任务</h2>
          {activeTasks.length === 0 ? (
            <p className="text-gray-500">暂无任务</p>
          ) : (
            activeTasks.map((task) => (
              <div key={task.id} className="task-card border p-3 rounded-md mb-2">
                <p><strong>任务 ID:</strong> {task.id}</p>
                <p><strong>提示:</strong> {task.prompt}</p>
                <p><strong>状态:</strong> {task.status}</p>
                {task.result && <p><strong>结果:</strong> {task.result}</p>}
                {task.errorMessage && <p className="text-red-500"><strong>错误:</strong> {task.errorMessage}</p>}
              </div>
            ))
          )}
        </div>
      ) : ( // 常规聊天模式下的显示区域
        <div className="chat-messages-area mt-4">
          {chatMessages.map((msg, index) => (
            <div key={index}>
              <MessageContent message={msg.text} hasImages={msg.hasImages} role={msg.role} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Queue;
```

**验证**:
*   切换到任务模式，提交任务后，页面上能实时显示任务的状态变化（`pending` -> `analyzing` -> `completed`），并最终显示 MockAgent 返回的模拟结果。
*   切换回聊天模式，能正常进行聊天。

---

**后续模块将在此基础上逐步构建和完善，确保每个模块都是独立的，可测试的增量改动。**

## 模块 5: 完善 Agent 系统与任务拆解 (主进程)

**目标**: 引入任务拆解概念，并允许 `TaskRouter` 根据拆解步骤选择不同的模拟 Agent 进行处理。
**主要涉及文件**:
*   [`src/types/task.ts`](src/types/task.ts) (修改 - 完善 `Task`、`Agent`、`TaskStep` 定义)
*   [`electron/task/AgentRegistry.ts`](electron/task/AgentRegistry.ts) (修改)
*   [`electron/task/IAgent.ts`](electron/task/IAgent.ts) (修改 - 增加 `capabilities` 和 `estimateCost`)
*   [`electron/task/agents/SimpleAgent.ts`](electron/task/agents/SimpleAgent.ts) (新增)
*   [`electron/task/agents/WebSearchAgent.ts`](electron/task/agents/WebSearchAgent.ts) (新增)
*   [`electron/task/TaskRouter.ts`](electron/task/TaskRouter.ts) (修改 - 实现 `analyzeTaskWithLLM` 模拟和 `executeTask` 流程)

**关键任务**:
1.  **完善 `src/types/task.ts`**:
    *   `Task` 接口增加 `analysis` 属性（包含 `breakdown: TaskStep[]`, `suggestedAgents: Agent[]`, `estimatedPrice: string` 等）。
    *   `TaskStep` 增加 `agentId`, `status: 'pending' | 'in-progress' | 'completed' | 'failed'`, `result`。
    *   `Agent` 接口增加 `description` 和 `capabilities`。
2.  **更新 `IAgent`**:
    *   修改 `electron/task/IAgent.ts`，增加 `capabilities: string[]` 属性和 `estimateCost(step: TaskStep): Promise<number>` 方法。
3.  **创建 `SimpleAgent.ts` 和 `WebSearchAgent.ts`**:
    *   在 `electron/task/agents/` 目录下创建这两个文件。
    *   实现这两个 Agent，都实现更新后的 `IAgent` 接口。
    *   `execute` 方法返回更真实的模拟结果（例如 `SimpleAgent` 对文本进行大小写转换，`WebSearchAgent` 返回模拟的搜索结果）。
    *   `estimateCost` 返回模拟的成本。
4.  **修改 `AgentRegistry.ts`**:
    *   在构造函数中注册 `SimpleAgent` 和 `WebSearchAgent`。
    *   增加 `findAgentsByCapability(capability: string): IAgent[]` 方法，用于根据能力查找 Agent。
5.  **修改 `TaskRouter.ts`**:
    *   实现 `analyzeTaskWithLLM(prompt: string): Promise<TaskStep[]>` 的模拟版本。该函数将根据 `prompt` 的内容返回不同的 `TaskStep` 数组。例如，如果 `prompt` 包含“搜索”，则返回一个包含搜索步骤的数组。
    *   在 `processTaskPrompt` 方法中，调用 `analyzeTaskWithLLM`，并根据 `TaskStep` 的描述，通过 `AgentRegistry` 的 `findAgentsByCapability` 方法匹配合适的 Agent，并将其 `agentId` 赋值给 `TaskStep`。
    *   在 `processTaskPrompt` 方法中，计算模拟的 `estimatedPrice` (通过调用匹配到的 Agent 的 `estimateCost` 方法累加)，并将任务状态更新为 `awaiting-confirmation`。
    *   实现 `executeTask(task: Task)` 方法，它将遍历 `task.analysis.breakdown` 中的 `TaskStep`，根据 `agentId` 获取 Agent，调用其 `execute` 方法，并实时更新 `TaskStep` 的状态，通过 `notifyRendererTaskUpdate` 推送给前端。

**验证**:
*   提交任务后，前端能收到包含任务拆解和建议 Agent 的 `Task` 对象，状态为 `awaiting-confirmation`，并显示预估价格。
*   `TaskRouter` 能根据任务描述模拟拆解任务，并匹配对应的模拟 Agent。
*   `TaskRouter` 能模拟计算任务的预估价格。

---

## 模块 6: 任务定价与支付确认 (前端增强与模拟 IPC)

**目标**: 在前端显示任务的预估价格，并添加“确认支付”按钮。同时，在主进程中模拟接收支付确认的 IPC 调用。
**主要涉及文件**:
*   [`src/types/task.ts`](src/types/task.ts) (修改 - 增加 `paymentToken` 等)
*   [`electron/preload.ts`](electron/preload.ts) (修改 - 增加 `confirmPayment`)
*   [`electron/ipcHandlers.ts`](electron/ipcHandlers.ts) (修改 - 增加 `task:confirmPayment` 处理器)
*   [`electron/task/TaskRouter.ts`](electron/task/TaskRouter.ts) (修改 - 增加 `confirmTaskPayment` 骨架)
*   [`src/_pages/Queue.tsx`](src/_pages/Queue.tsx) (修改)

**关键任务**:
1.  **完善 `src/types/task.ts`**:
    *   在 `Task` 接口的 `analysis` 属性中，增加 `paymentToken?: string;`。
2.  **修改 `electron/preload.ts`**:
    *   在 `electron.task` 属性中，添加 `confirmPayment` 方法：
        ```typescript
        // electron/preload.ts (示例修改)
        // ...
            task: {
              sendTaskPrompt: (prompt: string) => ipcRenderer.send('task:sendPrompt', prompt),
              onTaskUpdate: (callback: (task: Task) => void) => { /* ... */ },
              confirmPayment: (taskId: string) => ipcRenderer.invoke('task:confirmPayment', taskId), // 使用 invoke
            },
        // ...
        ```
3.  **修改 `electron/ipcHandlers.ts`**:
    *   增加 `task:confirmPayment` 的 IPC 处理器。此时处理器仅需打印日志并返回一个模拟的更新任务对象。
        ```typescript
        // electron/ipcHandlers.ts (示例修改)
        // ...
          ipc.handle('task:confirmPayment', async (event, taskId: string) => {
            console.log(`IPC 接收到支付确认，任务 ID: ${taskId}`);
            // 后续模块会调用 TaskRouter 的 confirmTaskPayment 方法
            // 暂时返回一个模拟的更新任务
            return { id: taskId, status: 'executing', prompt: '模拟任务', result: '支付已确认，任务执行中...' };
          });
        // ...
        ```
4.  **修改 `electron/task/TaskRouter.ts`**:
    *   添加 `confirmTaskPayment(sender: WebContents, taskId: string): Promise<Task>` 的骨架方法。
    *   此方法首先获取 `this.tasks.get(taskId)`，然后更新任务状态为 `executing`，并通过 `notifyRendererTaskUpdate` 推送给前端。
5.  **修改 `src/_pages/Queue.tsx`**:
    *   在 `handleTaskSubmit` 成功获取到 `awaiting-confirmation` 状态的任务后，更新 `activeTasks`。
    *   在任务模式显示区域，当任务状态为 `awaiting-confirmation` 时，显示预估价格和一个“确认支付”按钮。
    *   点击“确认支付”按钮后，调用 `window.electron.task.confirmPayment(task.id)`。

**验证**:
*   任务分析完成后，前端任务卡片上能显示预估价格和“确认支付”按钮。
*   点击“确认支付”按钮后，主进程控制台能打印出接收到支付确认的信息。
*   前端收到任务更新，显示任务状态变为 `executing`。

---

## 模块 7: Web3 钱包集成 (主进程模拟)

**目标**: 在主进程中模拟 Web3 钱包的连接和交易发送，并集成到 `TaskRouter` 的支付流程中。
**主要涉及文件**:
*   [`src/types/task.ts`](src/types/task.ts) (修改 - 增加 `walletAddress`, `transactionHash`)
*   [`electron/task/WalletService.ts`](electron/task/WalletService.ts) (新增)
*   [`electron/task/TaskRouter.ts`](electron/task/TaskRouter.ts) (修改)

**关键任务**:
1.  **完善 `src/types/task.ts`**:
    *   在 `Task` 接口中增加 `walletAddress?: string;` 和 `transactionHash?: string;`。
2.  **创建 `electron/task/WalletService.ts`**:
    *   实现 `connectWallet()` 方法，模拟连接钱包并返回一个模拟的钱包地址（例如 `0xAbc123...`）。
    *   实现 `getConnectedAddress()` 方法，返回当前模拟连接的地址。
    *   实现 `sendTransaction(toAddress: string, amount: number, tokenSymbol: string)` 方法，模拟发送交易并返回一个模拟的交易哈希。
3.  **修改 `electron/task/TaskRouter.ts`**:
    *   在构造函数中实例化 `WalletService`。
    *   在 `confirmTaskPayment` 方法中：
        *   调用 `walletService.getConnectedAddress()` 获取用户钱包地址并更新 `Task`，通过 `notifyRendererTaskUpdate` 推送给前端。
        *   调用 `walletService.sendTransaction()` 模拟发送交易，并更新 `Task` 的 `transactionHash`，通过 `notifyRendererTaskUpdate` 推送给前端。

**验证**:
*   点击“确认支付”后，主进程能打印出模拟的钱包连接和交易发送信息。
*   前端能实时收到任务更新，显示模拟的钱包地址和交易哈希。

---

## 模块 8: 任务执行与 x402 分配 (主进程模拟)

**目标**: 在主进程中集成任务的实际执行流程，并模拟 x402 代币的分配。
**主要涉及文件**:
*   [`src/types/task.ts`](src/types/task.ts) (修改 - 增加 `errorMessage`, `executionResult` 到 `Task` 和 `result` 到 `TaskStep`)
*   [`electron/task/X402PaymentService.ts`](electron/task/X402PaymentService.ts) (新增)
*   [`electron/task/TaskRouter.ts`](electron/task/TaskRouter.ts) (修改)

**关键任务**:
1.  **完善 `src/types/task.ts`**:
    *   在 `Task` 接口中增加 `errorMessage?: string;` 和 `executionResult?: any;`。
    *   在 `TaskStep` 接口中增加 `result?: any;`。
2.  **创建 `electron/task/X402PaymentService.ts`**:
    *   实现 `distributeRewards(task: Task, executionResult: any)` 方法，模拟根据任务执行结果分配 X402 代币。
    *   实现 `calculateAgentContributions` 和 `sendRewardToAgent` 的模拟版本。
3.  **修改 `electron/task/TaskRouter.ts`**:
    *   在构造函数中实例化 `X402PaymentService`。
    *   在 `confirmTaskPayment` 方法中：
        *   在模拟支付成功后，调用 `this.executeTask(updatedTask)` 来执行任务（此方法已在模块 5 中有骨架）。确保 `executeTask` 能够遍历 `TaskStep` 并调用 Agent 的 `execute` 方法。
        *   任务执行完成后，调用 `x402PaymentService.distributeRewards()`。
        *   根据任务执行结果，将 `Task` 的 `status` 更新为 `completed` 或 `failed`，并更新 `executionResult` 或 `errorMessage`。
        *   在每次更新 `Task` 后，调用 `this.notifyRendererTaskUpdate(updatedTask)` 将更新推送给前端。

**验证**:
*   任务成功执行后，主进程能打印出 Agent 的模拟执行结果和 X402 代币分配信息。
*   前端能实时收到任务更新，显示任务的最终执行结果。
*   任务失败时，前端能显示错误信息。

---

## 模块 9: 前端 UI 进一步完善与用户反馈

**目标**: 进一步完善 `Queue.tsx` 中的任务模式 UI，提供更好的用户体验和状态反馈。
**主要涉及文件**:
*   [`src/_pages/Queue.tsx`](src/_pages/Queue.tsx) (修改)
*   `src/components/ui/toast.tsx` (可能用到)

**关键任务**:
1.  **更丰富的状态可视化**:
    *   在 `Queue.tsx` 渲染 `activeTasks` 的区域，为不同的任务和步骤状态（`pending`, `analyzing`, `executing`, `completed`, `failed`, `awaiting-confirmation` 等）设计更直观的视觉反馈（如颜色、图标、加载动画）。可以考虑引入 `Badge` 或其他 UI 组件来显示状态。
2.  **任务详情展示**:
    *   完善任务卡片内容，清晰展示所有可用信息，包括拆解步骤的详细信息 (`TaskStep` 的 `description`, `status`, `result`)，最终执行结果 (`task.executionResult`)。
    *   格式化显示钱包地址和交易哈希，使其更易读。
3.  **用户操作提示**:
    *   当任务状态为 `awaiting-confirmation` 时，显示明确的支付确认提示，并提供一个可点击的“确认支付”按钮。
    *   在支付成功、任务完成、或发生错误时，使用您已有的 `Toast` 组件提供短暂的用户通知。
4.  **错误信息展示**:
    *   确保任务卡片能清晰地显示 `task.errorMessage`，并用醒目的方式（如红色文本）突出显示。
5.  **加载状态与交互禁用**:
    *   在任务处理过程中（例如 `analyzing`, `executing` 状态），禁用输入框和提交按钮，并显示加载指示器。

**验证**:
*   界面能清晰地显示任务的各个阶段和详细信息。
*   用户能获得及时的操作反馈和错误提示。
*   加载状态下，交互元素被正确禁用。

---

## 模块 10: 系统测试与调试

**目标**: 确保所有模块协同工作，功能符合预期，并有效处理各种边界情况。
**主要涉及文件**: (所有相关文件)

**关键任务**:
1.  **编写单元测试**:
    *   为 `AgentRegistry`、`MockAgent`、`SimpleAgent`、`WebSearchAgent` 编写单元测试，验证其核心逻辑。
    *   为 `WalletService` 和 `X402PaymentService` 的核心逻辑编写单元测试（可以使用 mock Web3 提供者）。
    *   为 `TaskRouter` 中的任务分析、定价、Agent 调度等独立逻辑编写单元测试。
2.  **编写集成测试**:
    *   测试 IPC 通信的正确性，确保数据在主进程和渲染进程之间准确传递，特别是任务更新消息。
    *   测试 `TaskRouter` 与 `AgentRegistry` 的集成，验证 Agent 选择和执行流程。
    *   测试 `TaskRouter` 与 `WalletService` 和 `X402PaymentService` 的集成，模拟支付流程。
3.  **编写端到端测试**:
    *   使用 Puppeteer/Spectron 等工具模拟用户从输入任务到完成支付和执行任务的整个流程。
    *   验证 UI 状态、页面内容、以及最终结果的正确性。
4.  **调试环境配置**:
    *   配置 VS Code 以便调试 Electron 主进程和渲染进程。
    *   利用 `console.log` 和开发者工具进行日常调试，特别是关注 IPC 消息流。
    *   考虑集成日志记录库，以便在生产环境中进行故障排查。
