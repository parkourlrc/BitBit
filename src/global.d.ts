import { Config } from '../electron/ConfigHelper';

declare global {
  interface Window {
    electronAPI: {
      // Config & Settings Handlers
      getConfig: () => Promise<Config>;
      updateConfig: (newConfig: Partial<Config>) => Promise<void>;
      checkApiKey: (provider: string, apiKey: string) => Promise<boolean>;
      openSettingsPortal: () => Promise<void>;

      // Event listeners for settings
      on: (channel: string, func: (...args: any[]) => void) => void;
      off: (channel: string, func: (...args: any[]) => void) => void;

      // Existing Electron API functions
      updateContentDimensions: (dimensions: { width: number; height: number }) => Promise<void>;
      getScreenshots: () => Promise<Array<{ path: string; preview: string }>>;
      onSolutionsReady: (callback: (solutions: string) => void) => () => void;
      onResetView: (callback: () => void) => () => void;
      onSolutionStart: (callback: () => void) => () => void;
      onDebugStart: (callback: () => void) => () => void;
      onDebugSuccess: (callback: (data: any) => void) => () => void;
      onSolutionError: (callback: (error: string) => void) => () => void;
      onProcessingNoScreenshots: (callback: () => void) => () => void;
      onProblemExtracted: (callback: (data: any) => void) => () => void;
      onSolutionSuccess: (callback: (data: any) => void) => () => void;
      onUnauthorized: (callback: () => void) => () => void;
      onDebugError: (callback: (error: string) => void) => () => void;
      takeScreenshot: () => Promise<void>;
      moveWindowLeft: () => Promise<void>;
      moveWindowRight: () => Promise<void>;
      moveWindowUp: () => Promise<void>;
      moveWindowDown: () => Promise<void>;
      analyzeAudioFromBase64: (data: string, mimeType: string) => Promise<{ text: string; timestamp: number }>;
      analyzeAudioRealtime: (data: string, mimeType: string, speakerDisposition?: string[]) => Promise<any>;
      analyzeAudioFile: (path: string) => Promise<{ text: string; timestamp: number }>;
      analyzeImageFile: (path: string) => Promise<void>;
      quitApp: () => Promise<void>;
      invoke: (channel: string, ...args: any[]) => Promise<any>;
    };
  }
}