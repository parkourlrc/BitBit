export interface ApiProvider {
  id: string;
  name: string;
  provider: "openai" | "gemini" | "anthropic" | "openai-compatible";
  apiKey: string;
  model: string;
  baseUrl?: string;
}

export interface ShortcutConfig {
  toggleWindow: string;
  moveLeft: string;
  moveRight: string;
  moveUp: string;
  moveDown: string;
  togglePromptMode: string;
  decreaseOpacity: string;
  increaseOpacity: string;
  zoomOut: string;
  resetZoom: string;
  zoomIn: string;
}

export interface ApiConfig {
  primary: string;
  providers: ApiProvider[];
}

export interface AppConfig {
  apiConfig: ApiConfig;
  language: string;
  interfaceLanguage: 'en-US' | 'zh-CN';
  shortcuts: ShortcutConfig;
  theme: 'glassy' | 'dark' | 'light';
  opacity: number;
}

// Actual ElectronAPI definition from preload.ts
export interface ElectronAPI {
  // Config & Settings Handlers
  getConfig: () => Promise<AppConfig>;
  updateConfig: (newConfig: Partial<AppConfig>) => Promise<AppConfig>;
  checkApiKey: () => Promise<boolean>;
  openSettingsPortal: () => Promise<void>;

  // LLM Chat Handler
  llmChat: (message: string, history?: Array<{role: string, content: string}>) => Promise<any>;
  notifyInputFocus: (focused: boolean) => Promise<void>;


// Event listeners for settings and tasks
on: (channel: string, func: (...args: any[]) => void) => () => void; // Returns unsubscribe function
off: (channel: string, func: (...args: any[]) => void) => void;

updateContentDimensions: (dimensions: {
  width: number
  height: number
}) => Promise<void>
onSolutionsReady: (callback: (solutions: string) => void) => () => void
onResetView: (callback: () => void) => () => void
onSolutionStart: (callback: () => void) => () => void
onDebugStart: (callback: () => void) => () => void
onDebugSuccess: (callback: (data: any) => void) => () => void
onSolutionError: (callback: (error: string) => void) => () => void
onProcessingNoScreenshots: (callback: () => void) => () => void
onProblemExtracted: (callback: (data: any) => void) => () => void
onSolutionSuccess: (callback: (data: any) => void) => () => void

onUnauthorized: (callback: () => void) => () => void
onDebugError: (callback: (error: string) => void) => () => void
onRouterAgentMessage: (callback: (message: string) => void) => () => void // New Agent communication channel

startOver: () => Promise<void>;
moveWindowLeft: () => Promise<void>
moveWindowRight: () => Promise<void>
moveWindowUp: () => Promise<void>
moveWindowDown: () => Promise<void>
analyzeImageFile: (path: string) => Promise<void>
quitApp: () => Promise<void>
getImageBase64: (path: string) => Promise<string | null>;
invoke: (channel: string, ...args: any[]) => Promise<any>
}

declare global {
interface Window {
  electronAPI: ElectronAPI;
  // For convenience, also expose electron as a direct property
  electron: {};
}
}