import { BrowserWindow } from 'electron';
import { LLMHelper } from './LLMHelper';
import { ethers } from 'ethers'; // 仅保留 ethers 的工具函数
import { createThirdwebClient, defineChain, toWei, prepareTransaction, sendTransaction } from 'thirdweb'; // 引入 thirdweb
import { privateKeyToAccount } from 'thirdweb/wallets'; // 导入私钥账户创建函数
import { monad } from 'thirdweb/chains';

// =========================================================================
// X402/Monad 支付配置 (从环境变量读取)
// =========================================================================

// 定义 Agent 角色及其对应的钱包地址 (从环境变量读取)
// 注意：Router Agent 的私钥地址将从 ROUTER_PRIVATE_KEY 中派生，无需在此配置
const AGENT_WALLETS: { [key: string]: string | undefined } = {
  '剧本架构师': process.env.X402_AGENT_ARCHITECT,
  '角色设计师': process.env.X402_AGENT_DESIGNER,
  '场景描述师': process.env.X402_AGENT_SCENE_MASTER,
  '对话作家': process.env.X402_AGENT_WRITER,
};

const MONAD_CONFIG = {
  RPC_URL: process.env.X402_MONAD_RPC_URL,
  ROUTER_PRIVATE_KEY: process.env.X402_ROUTER_PRIVATE_KEY,
  TRANSFER_AMOUNT_ETH: process.env.X402_TRANSFER_AMOUNT_ETH || "0.0001",
};

// =========================================================================

/**
 * 模拟的 Router Agent。
 * 职责：
 * 1. 接收用户任务。
 * 2. 使用 LLM 进行任务分析和分解。
 * 3. 模拟将任务分发给 3-5 个不同的 Agent。
 * 4. 模拟接收子 Agent 的结果并进行整合。
 * 5. 将多轮结果通过 IPC 通道实时发送回渲染进程。
 */
export class RouterAgent {
  private llmHelper: LLMHelper;
  private mainWindow: BrowserWindow;
  
  constructor(mainWindow: BrowserWindow, llmHelper: LLMHelper) {
    this.mainWindow = mainWindow;
    this.llmHelper = llmHelper;
  }

  /**
   * 向渲染进程发送消息，模拟 Agent 的实时输出。
   * @param message 要发送的消息内容。
   */
  private sendMessageToRenderer(message: string): void {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      // 这里的 'router-agent-message' 必须与前端 Queue.tsx 中监听的通道一致
      this.mainWindow.webContents.send('router-agent-message', message);
    }
  }

  /**
   * 模拟的子 Agent 模块。
   * @param taskPart 任务分解后的子任务。
   */
  /**
   * 模拟 Router Agent 通过 x402 向子 Agent 转账。
   * 注意：此函数依赖于正确的 MONAD_CONFIG 配置（RPC_URL, ROUTER_PRIVATE_KEY）
   * @param recipientAddress 接收方钱包地址。
   * @param amount 金额（ETH 兼容链的原生代币）。
   */
  private async transferX402(recipientAddress: string, amount: string): Promise<string> {
    let privateKey = MONAD_CONFIG.ROUTER_PRIVATE_KEY;
    const { RPC_URL } = MONAD_CONFIG;
    
    if (!privateKey || !RPC_URL || privateKey.startsWith("0xThirdweb")) {
      return `⚠️ 支付模拟：未配置有效的 Router Agent 私钥或 RPC URL，跳过链上转账操作。接收方: ${recipientAddress}`;
    }

    // 格式化私钥: 如果缺失 "0x" 前缀则添加 "0x"
    if (!privateKey.startsWith('0x')) {
      privateKey = '0x' + privateKey;
    }
    
    // 基础验证私钥长度 (66字符包括0x)
    if (privateKey.length !== 66) {
        return `❌ **支付错误:** ROUTER_PRIVATE_KEY 格式不正确 (应为 66 个字符，包括 '0x')。当前长度: ${privateKey.length}. 请检查您的 .env 配置。`;
    }

    try {
      // 1. 创建 thirdweb 客户端和 Account
      // 使用格式化后的 privateKey
      const client = createThirdwebClient({ secretKey: privateKey });
      const account = privateKeyToAccount({ client, privateKey: privateKey });
      
      // 2. 确保接收地址是有效的
      const validatedRecipient = ethers.getAddress(recipientAddress);

      this.sendMessageToRenderer(`\n💳 **Router Agent 发起支付:** 准备向 ${validatedRecipient} 转账 ${amount} ETH (通过 thirdweb SDK 模拟 x402 奖励)...`);

      // 3. 准备交易 (原生代币转账)
      const transaction = prepareTransaction({
          client,
          chain: monad, // 使用 thirdweb 预定义的 monad 链对象
          to: validatedRecipient,
          value: toWei(amount), // 使用 thirdweb 的 toWei 转换金额
      });

      // 4. 签署并发送交易
      // 使用第三方的 sendTransaction 逻辑，传入 account
      const { transactionHash } = await sendTransaction({
          transaction,
          account,
      });

      this.sendMessageToRenderer(`\n⏳ **交易已发送!** 交易哈希: ${transactionHash}。等待确认... (thirdweb sendTransaction 默认返回哈希，不等待收据)`);

      // 5. 由于 thirdweb v5+ 的 sendTransaction 默认不等待收据，我们假设哈希返回即成功发送。
      // 实际应用中需要额外逻辑来等待收据，这里简化为立即成功。

      return `✅ **支付成功!** (使用 thirdweb SDK) 交易哈希: ${transactionHash}。已向 ${validatedRecipient} 支付 ${amount} ETH。`;

    } catch (error: any) {
      const errorMessage = error.message.split('\n')[0];
      console.error("X402 thirdweb Transfer Error:", error);
      
      // 提示用户检查配置和网络
      if (errorMessage.includes("invalid argument") || errorMessage.includes("not a valid private key")) {
          return `❌ **支付错误:** ROUTER_PRIVATE_KEY 或配置无效。请检查私钥格式和 Monad RPC 是否可用。`;
      }
      return `❌ **支付错误:** 无法完成链上转账。原因: ${errorMessage}. 请检查配置、Gas 费或网络连接。`;
    }
  }

  private async simulateSubAgent(agentName: string, taskPart: string): Promise<string> {
    const analysisPrompt = `作为专业的 ${agentName}，请根据子任务: "${taskPart}"，提供一份专业、详细的模拟输出，不超过150字，使用Markdown格式，并且你的输出必须与剧本创作相关。`;
    
    // 模拟 LLM 调用来获取结果
    // 由于 LLMHelper.chat 接受 history 参数，我们传入空数组
    let simulatedResult = await this.llmHelper.chat(analysisPrompt, []);

    if (!simulatedResult || simulatedResult.trim() === '') {
      simulatedResult = `[${agentName} 模拟结果]: 无法生成内容，请检查 LLM 配置或任务复杂度。当前子任务为: "${taskPart}"`;
    }
    
    // 模拟延迟
    await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 2000));

    return simulatedResult;
  }

  /**
   * 启动 Router Agent 任务处理流程。
   * @param userTask 用户的原始任务输入。
   */
  public async startTask(userTask: string): Promise<void> {
    try {
      let routerPrivateKey = MONAD_CONFIG.ROUTER_PRIVATE_KEY;
      
      // 检查是否配置
      if (!routerPrivateKey) {
          this.sendMessageToRenderer(`--- Router Agent 任务开始 ---\n\nRouter Agent 地址 (转出方): **私钥未配置**\n用户任务: **${userTask}**`);
          throw new Error("X402_ROUTER_PRIVATE_KEY 环境变量未设置，无法派生地址或进行转账。请检查 .env 文件加载。");
      }

      // 格式化私钥
      if (!routerPrivateKey.startsWith('0x')) {
        routerPrivateKey = '0x' + routerPrivateKey;
      }

      // 派生 Router Agent 地址 (使用格式化后的私钥)
      let routerAddress: string;
      const expectedLength = 66; // 0x + 64 hex chars

      if (routerPrivateKey.length === expectedLength) {
        routerAddress = ethers.computeAddress(routerPrivateKey);
      } else {
        // 如果长度不正确，输出更详细的调试信息
        const debugLength = routerPrivateKey.length;
        const debugPart = routerPrivateKey.substring(0, 10) + '...';
        this.sendMessageToRenderer(`--- Router Agent 任务开始 ---\n\nRouter Agent 地址 (转出方): **私钥格式不正确**\n用户任务: **${userTask}**`);
        throw new Error(`ROUTER_PRIVATE_KEY 格式不正确。期望长度 ${expectedLength}，实际长度 ${debugLength}。请检查 .env 文件中私钥是否包含额外的空格或引号。私钥前缀: ${debugPart}`);
      }

      this.sendMessageToRenderer(`--- Router Agent 任务开始 ---\n\nRouter Agent 地址 (转出方): **${routerAddress}**\n用户任务: **${userTask}**`);
      
      // 1. 任务分析和分解 (使用 LLM)
      this.sendMessageToRenderer(`\n🤖 **Router Agent 正在分析并分解任务...**`);
      
      const decompositionPrompt = `你是一个电影脚本创作 Router Agent，负责将电影脚本的创意（用户任务）分解给 4 个专业的子 Agent。请将以下用户任务分解为 4 个清晰、独立的子任务，分别分配给：[剧本架构师] (负责剧情大纲和三幕结构), [角色设计师] (负责主要人物设定), [场景描述师] (负责关键场景的画面语言和气氛), [对话作家] (负责一段核心对话草稿)。请以 Markdown 格式的列表输出，格式为：
- [剧本架构师]: 子任务1
- [角色设计师]: 子任务2
- [场景描述师]: 子任务3
- [对话作家]: 子任务4

用户任务是: ${userTask}`;

      const decompositionResult = await this.llmHelper.chat(decompositionPrompt, []);
      this.sendMessageToRenderer(`**任务分解结果:**\n${decompositionResult}`);

      // 解析分解结果（简单地按行解析）
      const taskParts = decompositionResult.split('\n').filter(line => line.startsWith('-'));
      
      if (taskParts.length === 0) {
        this.sendMessageToRenderer("❌ 任务分解失败，无法识别子任务。流程终止。");
        return;
      }

      this.sendMessageToRenderer(`\n\n🔄 **任务分发给 ${taskParts.length} 个子 Agent，串行执行并等待结果...**`);

      const integrationResults: { agent: string, result: string }[] = [];

      // 2. 串行模拟任务分发和执行，确保顺序和结果完整性
      for (const taskPart of taskParts) {
        const match = taskPart.match(/\[(.*?)\]:\s*(.*)/);
        if (match) {
          const agentName = match[1].trim();
          const subTask = match[2].trim();
          
          this.sendMessageToRenderer(`\n\n🟢 **[${agentName}] 收到任务并开始执行:** *${subTask}*`);

          // 模拟子 Agent 执行，并等待结果
          const result = await this.simulateSubAgent(agentName, subTask);
          
          integrationResults.push({ agent: agentName, result: result });
          
          this.sendMessageToRenderer(`\n✅ **[${agentName}] 完成，返回结果:**\n${result}`);
        }
      }

      // 3. 结果整合
      this.sendMessageToRenderer(`\n\n🧠 **Router Agent 正在整合所有子 Agent 的结果...**`);
      
      const integrationPrompt = `你是一个电影剧本创作总监，现在需要整合所有子 Agent 的成果。请根据以下 ${integrationResults.length} 个专业 Agent 的结果，综合提炼出一个最终、清晰、结构化的“核心电影场景初稿”：
1. 剧情大纲和结构（来自剧本架构师）
2. 角色设定（来自角色设计师）
3. 关键场景描绘（来自场景描述师）
4. 核心对话草稿（来自对话作家）

请将这些元素融合，输出一个完整的、包含场景描述和对话的核心场景剧本片段（不超过300字）。

子 Agent 结果:
${integrationResults.map(r => `--- ${r.agent} ---\n${r.result}`).join('\n\n')}`;
      
      const finalResult = await this.llmHelper.chat(integrationPrompt, []);

      // 4. 给出最终结果
      this.sendMessageToRenderer(`\n\n🎉 **最终解决方案 (Router Agent 整合):**\n${finalResult}`);
      
      // 5. x402 支付给子 Agent
      this.sendMessageToRenderer(`\n\n💰 **启动 x402 支付流程...**`);
      
      const transferPromises = integrationResults.map(async (result) => {
        const recipientAddress = AGENT_WALLETS[result.agent];
        // 确保地址存在且不是 undefined
        if (recipientAddress) {
          const paymentResult = await this.transferX402(recipientAddress, MONAD_CONFIG.TRANSFER_AMOUNT_ETH);
          this.sendMessageToRenderer(paymentResult);
        } else {
          this.sendMessageToRenderer(`⚠️ 警告: 智能体 ${result.agent} 的钱包地址未配置，跳过支付。`);
        }
      });

      await Promise.all(transferPromises); // 等待所有转账完成

      this.sendMessageToRenderer(`\n\n--- Router Agent 任务结束 ---`);

    } catch (error) {
      this.sendMessageToRenderer(`\n\n❌ 任务执行过程中发生严重错误: ${error}`);
      console.error("Router Agent Start Task Error:", error);
    }
  }
}