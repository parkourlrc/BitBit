// ConfigHelper.ts
import fs from "node:fs"
import path from "node:path"
import { app } from "electron"
import { EventEmitter } from "events"


// Define the PromptMode enum, though it's not used in the new config,
// it might be useful for future features. Let's keep it for now.
export enum PromptMode {
  CODE_CHALLENGE = "CODE_CHALLENGE",
  GENERAL_QA = "GENERAL_QA",
}

// Define the structure for a single provider's configuration
export interface ApiProvider {
  id: string; // e.g., 'openai-1'
  name: string; // e.g., 'OpenAI'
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

// Define the overall configuration structure
export interface ApiConfig {
  primary: string; // The ID of the primary provider
  providers: ApiProvider[];
}

import { Message } from "../src/types/shared"; // Import Message for conversation history

export interface AppConfig {
  apiConfig: ApiConfig;
  language: string;
  interfaceLanguage: 'en-US' | 'zh-CN';
  shortcuts: ShortcutConfig;
  theme: 'glassy' | 'dark' | 'light';
  opacity: number; // 新增：窗口透明度设置
}

export class ConfigHelper extends EventEmitter {
  private configPath: string;
  
  // Define the default configuration
  private defaultConfig: AppConfig = {
    apiConfig: {
      primary: 'gemini-1', // Set Gemini as default primary
      providers: [
        { id: 'gemini-1', name: 'Gemini', provider: 'gemini', apiKey: '', model: 'gemini-2.5-flash' },
        { id: 'openai-1', name: 'OpenAI', provider: 'openai', apiKey: '', model: 'gpt-4o' },
        { id: 'anthropic-1', name: 'Anthropic', provider: 'anthropic', apiKey: '', model: 'claude-3-opus-20240229' },
        { id: 'openai-compatible-1', name: 'OpenAI Compatible', provider: 'openai-compatible', apiKey: '', model: '', baseUrl: '' },
      ],
    },
    language: "python", // Default programming language
    interfaceLanguage: 'zh-CN', // Default UI language
    shortcuts: {
      toggleWindow: "CommandOrControl+B",
      moveLeft: "CommandOrControl+Left",
      moveRight: "CommandOrControl+Right",
      moveUp: "CommandOrControl+Up",
      moveDown: "CommandOrControl+Down",
      togglePromptMode: "CommandOrControl+M",
      decreaseOpacity: "CommandOrControl+[",
      increaseOpacity: "CommandOrControl+]",
      zoomOut: "CommandOrControl+-",
      resetZoom: "CommandOrControl+0",
      zoomIn: "CommandOrControl+=",
    },
    theme: 'glassy',
    opacity: 1.0, // Default window opacity
  };

  constructor() {
    super();
    try {
      this.configPath = path.join(app.getPath('userData'), 'app-config.json');
      console.log('Config path:', this.configPath);
    } catch (err) {
      console.warn('Could not access user data path, using fallback');
      this.configPath = path.join(process.cwd(), 'app-config.json');
    }
    this.ensureConfigExists();
  }

  // Ensures a config file exists, creating a default one if necessary.
  private ensureConfigExists(): void {
    try {
      if (!fs.existsSync(this.configPath)) {
        this.saveConfig(this.defaultConfig);
      }
    } catch (err) {
      console.error("Error ensuring config exists:", err);
    }
  }

  // Loads the configuration from disk, merging it with defaults to ensure all keys are present.
  public loadConfig(): AppConfig {
    try {
      if (fs.existsSync(this.configPath)) {
        const configData = fs.readFileSync(this.configPath, 'utf8');
        const config = JSON.parse(configData);
        // Deep merge with defaults to ensure no missing nested properties
        return {
          ...this.defaultConfig,
          ...config,
          apiConfig: {
            ...this.defaultConfig.apiConfig,
            ...config.apiConfig,
            providers: config.apiConfig?.providers || this.defaultConfig.apiConfig.providers,
          },
          shortcuts: { ...this.defaultConfig.shortcuts, ...config.shortcuts },
          theme: config.theme || this.defaultConfig.theme,
          interfaceLanguage: config.interfaceLanguage || this.defaultConfig.interfaceLanguage,
          conversationHistory: config.conversationHistory
        };
      }
      this.saveConfig(this.defaultConfig);
      return this.defaultConfig;
    } catch (err) {
      console.error("Error loading config:", err);
      return this.defaultConfig;
    }
  }

  // Saves the entire configuration object to disk.
  public saveConfig(config: AppConfig): void {
    try {
      const configDir = path.dirname(this.configPath);
      if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true });
      }
      fs.writeFileSync(this.configPath, JSON.stringify(config, null, 2));
    } catch (err) {
      console.error("Error saving config:", err);
    }
  }

  // Updates the configuration with partial data and saves it.
  public updateConfig(updates: Partial<AppConfig>): AppConfig {
    try {
      const currentConfig = this.loadConfig();
      // Deep merge the updates
      const newConfig: AppConfig = {
          ...currentConfig,
          ...updates,
          apiConfig: updates.apiConfig ? { ...currentConfig.apiConfig, ...updates.apiConfig } : currentConfig.apiConfig,
          shortcuts: updates.shortcuts ? { ...currentConfig.shortcuts, ...updates.shortcuts } : currentConfig.shortcuts,
      };
      
      this.saveConfig(newConfig);
      this.emit('config-updated', newConfig);
      return newConfig;
    } catch (error) {
      console.error('Error updating config:', error);
      return this.defaultConfig;
    }
  }

  // Gets the full config
  public getConfig(): AppConfig {
    return this.loadConfig();
  }

  // Checks if an API key is present for the currently selected provider.
  public hasApiKey(): boolean {
    const config = this.loadConfig();
    const primaryProviderId = config.apiConfig.primary;
    const primaryProvider = config.apiConfig.providers.find(p => p.id === primaryProviderId);
    
    if (!primaryProvider) {
      return false;
    }
    
    return !!primaryProvider.apiKey && primaryProvider.apiKey.trim().length > 0;
  }
  
  // Gets the window opacity.
  public getOpacity(): number {
    const config = this.loadConfig();
    return config.opacity !== undefined && config.opacity !== null ? config.opacity : 1.0;
  }

  // Sets the window opacity (0.1 to 1.0).
  public setOpacity(opacity: number): void {
    const clampedOpacity = Math.min(1.0, Math.max(0.1, opacity));
    this.updateConfig({ opacity: clampedOpacity });
  }

  // Gets the preferred programming language.
  public getLanguage(): string {
    const config = this.loadConfig();
    return config.language || "python";
  }

  // Sets the preferred programming language.
  public setLanguage(language: string): void {
    this.updateConfig({ language });
  }
}

// Export a singleton instance for use throughout the Electron main process
export const configHelper = new ConfigHelper();