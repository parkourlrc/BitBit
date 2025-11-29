# Free Cluely - 项目功能与架构详细梳理

## 项目概述
Free Cluely是一个桌面级AI辅助工具，使用Electron框架构建，支持开发者、学生等用户在各种场景下快速获取AI助力。

## 核心技术栈
- **前端**: React + TypeScript + TailwindCSS + Vite
- **后端**: Electron (主进程) + Node.js
- **UI组件**: Radix UI + Lucide Icons
- **AI集成**: Google Gemini + OpenAI + 兼容API
- **文本处理**: React Markdown + Syntax Highlighter
- **图表渲染**: Mermaid
- **数学公式**: KaTeX
- **图片处理**: Sharp
- **OCR识别**: Tesseract.js

## 架构分析

### 整体架构设计
```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   React UI      │    │   Electron Main  │    │    AI APIs      │
│   Components    │◄──►│   Process        │◄──►│  (Gemini/OpenAI)|
│                 │    │                  │    │                 │
│ • Chat Interface│    │ • Window Mgmt    │    │ • Text Chat     │
│ • Screenshot UI │    │ • IPC Handler    │    │ • Image Analysis│
│ • Settings      │    │ • Tray Icon      │    │ • Audio Analysis│
``````

### 文件结构分析
```
free-cluely-master/
├── electron/                 # 主进程代码
│   ├── main.ts              # 应用入口和主进程逻辑
│   ├── LLMHelper.ts         # AI模型集成 (37+ 方法)
│   ├── ProcessingHelper.ts  # 截屏和内容处理逻辑
│   ├── ScreenshotHelper.ts   # 截屏功能实现
│   ├── WindowHelper.ts      # 窗口管理
│   ├── ConfigHelper.ts      # 配置管理
│   ├── ipcHandlers.ts       # IPC通信处理
│   └── shortcuts.ts         # 全局快捷键
├── src/                     # 渲染进程React应用
│   ├── App.tsx              # 主应用组件
│   ├── _pages/Queue.tsx      # 聊天界面 (1154行)
│   ├── components/           # React组件
│   │   ├── ui/              # 基础UI组件
│   │   ├── Queue/           # 队列相关组件
│   │   └── SettingsDialog.tsx
│   ├── types/               # TypeScript类型定义
│   ├── lib/                 # 工具函数
│   └── settings.tsx         # 设置页面
└── renderer/                # 备用的渲染进程 (暂未使用)

## 核心功能模块

### 1. 多模态AI聊天系统
**文件**: `LLMHelper.ts`, `ProcessingHelper.ts`, `Queue.tsx`

**功能特性**:
- 支持文本、图片、音频多模态输入
- 自动检测附件类型 (图片/audio文件)
- 实时聊天界面
- 会话历史管理
- 代码语法高亮和复制功能
- Markdown渲染
- Mermaid图表渲染
- KaTeX数学公式支持

**实现细节**:
```typescript
export class LLMHelper {
  // 支持3种AI提供商: Gemini, OpenAI, 兼容API
  private async chat(message: string, history?: Array<{role: string, content: string}>)

  // 视觉分析: 从图片提取问题并生成回答
  private async extractProblemFromImages(imagePaths: string[])

  // 调试功能: 基于debug截屏提供改进建议
  private async debugSolutionWithImages(problemInfo: any, currentCode: string, debugImagePaths: string[], conversationHistory: any[])

  // 音频处理: 支持base64和文件形式的音频分析
  private async analyzeAudioFromBase64(data: string, mimeType: string)
}
```

### 2. 智能截屏处理系统
**文件**: `ScreenshotHelper.ts`, `main.ts`, `App.tsx`

**核心功能**:
- 全局快捷键捕获截屏 (Cmd+Shift+Space)
- 自动隐藏窗口避免干扰
- 截屏队列管理
- 实时预览和删除
- 支持批量处理

**工作流程**:
```
顺序图
截屏快捷键 → 隐藏窗口 → 截屏 → 重新显示窗口 → 队列处理 → AI分析 → 生成回答
```

### 3. 窗口管理系统
**文件**: `WindowHelper.ts`, `main.ts`

**功能特性**:
- 无边框窗口设计
- 透明度调节 (Cmd +/)
- 缩放控制 (Cmd +/-)
- 智能位置管理
- 多显示器支持
- 系统托盘集成

**快捷键支持**:
- `Cmd/Ctrl + B`: 切换窗口可见性
- `Cmd/Ctrl + H`: 截屏
- `Enter`: 获取解决方案
- 方向键: 移动窗口

### 4. 配置管理系统
**文件**: `ConfigHelper.ts`, `electron-store`

**配置项**:
- AI API密钥和模型选择
- 界面主题 (glassy/dark/light)
- 界面语言
- 窗口位置和尺寸
- 全局热键设置

### 5. 多语言支持
**文件**: `i18n.ts`, `react-i18next`

**实现方式**:
- 基于i18next的国际化框架
- 自动检测系统语言
- 支持动态语言切换
- 组件级别翻译管理

## 技术实现亮点

### 1. IPC通信设计
预加载脚本 (`preload.ts`) 提供安全的API桥接，确保主进程与渲染进程间安全通信。

### 2. 状态管理设计
采用单例模式的`AppState`类统一管理应用状态，包含：
- 窗口状态
- 截屏队列
- 会话历史
- 当前视图管理

### 3. 错误处理机制
完善的错误处理流程：
- API调用失败自动回退
- 图片加载失败降级处理
- 网络超时自动重试
- 用户友好的错误提示

### 4. 性能优化
- 图片懒加载和内存管理
- React Query数据缓存
- ResizeObserver监听优化
- Sharp图片处理优化

## 用户体验特性

### 智能交互
- 窗口自动居中定位
- 根据截屏内容自动切换视图
- 实时Toast消息反馈
- 响应式设计适配不同尺寸

### 无感知操作
- 截屏时自动隐藏窗口
- 托盘图标快捷访问
- 内存优化，长期运行稳定

### 个性化配置
- 主题切换
- 透明度调节
- 窗口移动和缩放
- 语言选择

## 部署和发布

### 构建配置
使用Electron Builder支持多平台打包：
- Windows: NSIS安装包 + 便携版
- macOS: DMG安装包 + ZIP压缩包
- Linux: AppImage + Debian包

### 依赖管理
- 主进程: Electron + Sharp + tesseract.js等
- 渲染进程: React + 全套UI库
- 开发依赖: Vite + TypeScript + ESLint等

## README更新计划

基于以上功能梳理，需要对README做以下更新：

1. **项目介绍**: 更新为更准确的AI助手描述
2. **功能特性**: 详细列出所有14大功能模块
3. **架构说明**: 添加详细的技术架构图
4. **使用指南**: 分步骤教程，包括快捷键说明
5. **配置文档**: 添加API配置和界面定制说明
6. **故障排除**: 扩展常见问题解决方案
7. **贡献指南**: 更新为当前贡献流程

## 后续优化建议

1. **Roo Code切换后**: 在Code模式下实施README更新
2. **文档完善**: 添加API文档和开发者指南
3. **功能扩展**: 考虑添加插件系统
4. **性能监控**: 添加应用性能分析工具

---

*此文档基于完整代码阅读和功能分析，为README更新提供技术支撑。*