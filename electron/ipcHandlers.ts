// ipcHandlers.ts

import { ipcMain, app, BrowserWindow } from "electron"
import { AppState } from "./main"
import { configHelper, AppConfig } from "./ConfigHelper" // 导入ConfigHelper
import { RouterAgent } from "./RouterAgent" // 导入 RouterAgent

export function initializeIpcHandlers(appState: AppState, mainWindow: BrowserWindow): void {
  // Router Agent Handler
  ipcMain.handle("start-router-agent-task", async (event, userTask: string) => {
    const routerAgent = appState.routerAgent;
    if (!routerAgent) {
      throw new Error("Router Agent not initialized.");
    }
    // 异步启动任务，不阻塞主进程
    routerAgent.startTask(userTask);
    return { success: true };
  });

  // Removed: Input focus changes handler - simplified according to reference project
  // The reference project does not have input focus management for shortcuts,
  // which keeps the implementation simple and reliable.
  // ipcMain.handle('notify-input-focus', async (event, focused: boolean) => {
  //   console.log(`[MAIN DEBUG] Input focus changed: ${focused}`);
  //   return Promise.resolve();
  // });
  ipcMain.handle(
    "update-content-dimensions",
    async (event, { width, height }: { width: number; height: number }) => {
      if (width && height) {
        appState.setWindowDimensions(width, height)
      }
    }
  )


  ipcMain.handle("toggle-window", async () => {
    appState.toggleMainWindow()
  })

  ipcMain.handle("reset-queues", async () => {
    try {
      appState.clearQueues()
      console.log("Screenshot queues have been cleared.")
      return { success: true }
    } catch (error: any) {
      console.error("Error resetting queues:", error)
      return { success: false, error: error.message }
    }
  })


  // IPC handler for analyzing image from file path or base64 data
  ipcMain.handle("analyze-image-file", async (event, path: string, base64Data?: string, userMessage?: string) => {
    try {
      const llmHelper = appState.processingHelper.getLLMHelper();
  
      if (path && !base64Data) {
        // Original flow: analyze from file path
        const result = await llmHelper.analyzeImageFile(path);
        return result;
      } else if (base64Data) {
        // New flow: analyze from base64 data with optional user message
        const tempFileName = `temp-screenshot-${Date.now()}.png`;
        const imageData = base64Data.startsWith('data:image/') ? base64Data : `data:image/png;base64,${base64Data}`;
  
        // Use a temporary approach - create a buffer from base64
        const result = await llmHelper.analyzeImageFromBase64(imageData, userMessage);
        return result;
      } else {
        throw new Error("Either file path or base64 data must be provided");
      }
    } catch (error: any) {
      console.error("Error in analyze-image-file handler:", error)
      throw error
    }
  })
  

  ipcMain.handle("llm-chat", async (event, message: string, history?: Array<{role: string, content: string}>) => {
    try {
      const result = await appState.processingHelper.getLLMHelper().chat(message, history);
      return result;
    } catch (error: any) {
      console.error("Error in llm-chat handler:", error);
      throw error;
    }
  });


  ipcMain.handle("quit-app", () => {
    app.quit()
  })

  // Window movement handlers
  ipcMain.handle("move-window-left", async () => {
    appState.moveWindowLeft()
  })

  ipcMain.handle("move-window-right", async () => {
    appState.moveWindowRight()
  })

  ipcMain.handle("move-window-up", async () => {
    appState.moveWindowUp()
  })

  ipcMain.handle("move-window-down", async () => {
    appState.moveWindowDown()
  })

  ipcMain.handle("center-and-show-window", async () => {
    appState.centerAndShowWindow()
  })

  ipcMain.handle('get-config', () => {
    return configHelper.getConfig();
  });

  ipcMain.handle('update-config', (event, newConfig: Partial<AppConfig>) => {
    return configHelper.updateConfig(newConfig);
  });

  ipcMain.handle('check-api-key', (event) => {
    return configHelper.hasApiKey();
  });

  ipcMain.handle('open-settings-portal', () => {
    appState.createSettingsWindow();
  });

  ipcMain.handle('close-settings-window', () => {
    const settingsWindow = appState.getSettingsWindow();
    if (settingsWindow) {
      settingsWindow.close();
    }
  });

  ipcMain.handle('reload-window', () => {
    mainWindow.reload();
  });

  ipcMain.handle('start-over', () => {
    appState.clearQueues();
    mainWindow.webContents.send('reset-view');
  });

  // Deep search handler - integrates with beSwarm deepsearch functionality
  ipcMain.handle('deep-search', async (event, query: string) => {
    try {
      const { spawn } = require('child_process');
      const path = require('path');
      const fs = require('fs');

      return new Promise((resolve, reject) => {
        // Path to best_function deepsearch script (in current project)
        const bestFunctionPath = path.join(process.cwd(), 'best_function');
        const deepSearchScript = path.join(bestFunctionPath, 'tools', 'deep_search_cli.py');

        console.log('Starting deep search with script:', deepSearchScript);
        console.log('best_function directory:', bestFunctionPath);

        // Check if beSwarm script exists
        if (!fs.existsSync(deepSearchScript)) {
          reject(new Error(`beSwarm deepsearch script not found at: ${deepSearchScript}`));
          return;
        }

        // Function to try different Python commands
        const tryPythonCommand = (command: string, resolve: (value: any) => void, reject: (reason?: any) => void) => {
          console.log(`Trying Python command: ${command}`);

          const pythonProcess = spawn(command, [deepSearchScript, query || ''], {
            cwd: bestFunctionPath,
            stdio: ['pipe', 'pipe', 'pipe']
          });

          let output = '';
          let errorOutput = '';

          pythonProcess.stdout.on('data', (data: Buffer) => {
            const chunk = data.toString();
            console.log('Deep search output:', chunk);
            output += chunk;
          });

          pythonProcess.stderr.on('data', (data: Buffer) => {
            const chunk = data.toString();
            console.error('Deep search error:', chunk);
            errorOutput += chunk;
          });

          pythonProcess.on('close', (code: number) => {
            console.log(`Deep search process exited with code ${code}`);
            if (code === 0) {
              resolve(output || 'Deep search completed successfully');
            } else {
              reject(new Error(`Deep search failed with code ${code}: ${errorOutput}`));
            }
          });

          pythonProcess.on('error', (error: Error) => {
            console.error(`Failed to start with ${command}:`, error.message);
            // Try next Python command
            tryNextCommand(resolve, reject);
          });
        };

        // Array of Python commands to try
        const pythonCommands = ['python', 'python3', 'py'];
        let commandIndex = 0;

        const tryNextCommand = (resolve: (value: any) => void, reject: (reason?: any) => void) => {
          if (commandIndex < pythonCommands.length) {
            tryPythonCommand(pythonCommands[commandIndex], resolve, reject);
            commandIndex++;
          } else {
            reject(new Error('No Python executable found. Please ensure Python is installed and added to PATH'));
          }
        };

        // Start trying commands
        tryNextCommand(resolve, reject);
      });
    } catch (error: any) {
      console.error('Error in deep-search handler:', error);
      throw error;
    }
  });

  // Removed: regenerate-solution IPC handler - replaced by chat window functionality
  // ipcMain.handle('regenerate-solution', async () => {
  //   // This assumes the main `appState` or a similar object has a method
  //   // to re-trigger the solution generation process.
  //   // We might need to implement this method in `main.ts`
  //   appState.processingHelper.processScreenshots();
  // });

  ipcMain.handle('get-image-base64', async (event, path: string) => {
    try {
      return await appState.getImagePreview(path);
    } catch (error) {
      console.error(`Error getting base64 for image ${path}:`, error);
      return null;
    }
  });

}
