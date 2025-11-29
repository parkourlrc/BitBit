import { app, BrowserWindow, Tray, Menu, nativeImage } from "electron"
import { initializeIpcHandlers } from "./ipcHandlers"
import { WindowHelper } from "./WindowHelper"
import { ShortcutsHelper } from "./shortcuts"
import { ProcessingHelper } from "./ProcessingHelper"
import { configHelper } from "./ConfigHelper"
import { RouterAgent } from "./RouterAgent" // 导入 RouterAgent
import { Message } from "../src/types/shared"; // Retaining Message for conversation history
import * as dotenv from 'dotenv'; // 导入 dotenv
import path from 'path'; // 导入 path 模块

// 在应用程序启动时加载 .env 文件，确保环境变量在所有模块中都可用
// 使用 __dirname 确保路径解析正确，即使在生产环境中也指向 project root
dotenv.config({ path: path.resolve(app.getAppPath(), '.env') });
dotenv.config({ path: path.resolve(app.getAppPath(), '.env.local'), override: true });

export class AppState {
  private static instance: AppState | null = null

  private windowHelper: WindowHelper
  public shortcutsHelper: ShortcutsHelper
  public processingHelper: ProcessingHelper
  public routerAgent: RouterAgent | null = null // 确保是可选或延迟初始化
  private tray: Tray | null = null
  
  // 持久化数据
  private conversationHistory: Message[] = [];

  // View management
  private view: "queue" | "solutions" | "chat" = "chat"

  private problemInfo: {
    problem_statement: string
    input_format: Record<string, any>
    output_format: Record<string, any>
    constraints: Array<Record<string, any>>
    test_cases: Array<Record<string, any>>
  } | null = null // Allow null

  private hasDebugged: boolean = false

  // Processing events
  public readonly PROCESSING_EVENTS = {
    //global states
    UNAUTHORIZED: "procesing-unauthorized",
    NO_SCREENSHOTS: "processing-no-screenshots",

    //states for generating the initial solution
    INITIAL_START: "initial-start",
    PROBLEM_EXTRACTED: "problem-extracted",
    SOLUTION_SUCCESS: "solution-success",
    INITIAL_SOLUTION_ERROR: "solution-error",

    //states for processing the debugging
    DEBUG_START: "debug-start",
    DEBUG_SUCCESS: "debug-success",
    DEBUG_ERROR: "debug-error"
  } as const

  constructor() {
    // Initialize WindowHelper with this
    this.windowHelper = new WindowHelper(this)


    // Initialize ProcessingHelper
    this.processingHelper = new ProcessingHelper(this)

    // Initialize ShortcutsHelper
    this.shortcutsHelper = new ShortcutsHelper(this)

  }

  public initializeRouterAgent(mainWindow: BrowserWindow): void {
    if (this.routerAgent) return;
    const llmHelper = this.processingHelper.getLLMHelper();
    this.routerAgent = new RouterAgent(mainWindow, llmHelper);
  }

  public static getInstance(): AppState {
    if (!AppState.instance) {
      AppState.instance = new AppState()
    }
    return AppState.instance
  }

  // Getters and Setters
  public getMainWindow(): BrowserWindow | null {
    return this.windowHelper.getMainWindow()
  }

  public getSettingsWindow(): BrowserWindow | null {
    return this.windowHelper.getSettingsWindow()
  }
 
  public getView(): "queue" | "solutions" | "chat" {
    return this.view
  }

  public setView(view: "queue" | "solutions" | "chat"): void {
    this.view = view
  }

  public isVisible(): boolean {
    return this.windowHelper.isVisible()
  }


  public getProblemInfo(): any {
    return this.problemInfo
  }

  public setProblemInfo(problemInfo: any): void {
    this.problemInfo = problemInfo
  }


  // Chat Getters/Setters
  public getConversationHistory(): Message[] {
    return this.conversationHistory;
  }
  public setConversationHistory(history: Message[]): void {
    this.conversationHistory = history;
  }
  public addToConversationHistory(message: Message): void {
    this.conversationHistory.push(message);
  }

  // Window management methods
  public createWindow(): void {
    this.windowHelper.createWindow()
  }

  public createSettingsWindow(): void {
    this.windowHelper.createSettingsWindow()
  }
 
  public hideMainWindow(): void {
    this.windowHelper.hideMainWindow()
  }

  public showMainWindow(): void {
    this.windowHelper.showMainWindow()
  }

  public toggleMainWindow(): void {
    console.log(
    )
    this.windowHelper.toggleMainWindow()
  }

  public setWindowDimensions(width: number, height: number): void {
    this.windowHelper.setWindowDimensions(width, height)
  }

  // New method to adjust window opacity
  public adjustOpacity(delta: number): void {
    const mainWindow = this.getMainWindow()
    if (!mainWindow) {
      console.log("[APP STATE] No main window found for adjustOpacity")
      return
    }

    let currentOpacity = mainWindow.getOpacity()
    let newOpacity = Math.max(0.1, Math.min(1.0, currentOpacity + delta))
    console.log(`[APP STATE] Adjusting opacity from ${currentOpacity} to ${newOpacity} (delta: ${delta})`)

    mainWindow.setOpacity(newOpacity)

    // If we're making the window visible, also make sure it's shown and interaction is enabled
    if (newOpacity > 0.1 && !this.isVisible()) {
      this.showMainWindow()
    }

    // Save the opacity setting to config
    try {
      configHelper.setOpacity(newOpacity)
      console.log(`[APP STATE] Saved opacity ${newOpacity} to config`)
    } catch (error) {
      console.error('[APP STATE] Error saving opacity to config:', error)
    }
  }

  // New method to adjust window zoom
  public adjustZoom(deltaOrReset: number | null): void {
    const mainWindow = this.getMainWindow()
    if (!mainWindow) {
      console.log("[APP STATE] No main window found for adjustZoom")
      return
    }

    let newZoomLevel: number
    if (deltaOrReset === null) {
      // Reset to 100%
      newZoomLevel = 0
      console.log("[APP STATE] Resetting zoom to 100%")
    } else {
      const currentZoom = mainWindow.webContents.getZoomLevel()
      newZoomLevel = Math.max(-5.0, Math.min(5.0, currentZoom + deltaOrReset)) // Limit between 50% and 500%
      console.log(`[APP STATE] Adjusting zoom from ${currentZoom} to ${newZoomLevel} (delta: ${deltaOrReset})`)
    }

    mainWindow.webContents.setZoomLevel(newZoomLevel)

    // Send zoom change notification to renderer
    mainWindow.webContents.send('zoom-changed', newZoomLevel)
  }

  public clearQueues(): void {
    // Clear problem info (for compatibility)
    this.problemInfo = null
    // Reset view to queue state (for compatibility)
    this.setView("queue")

    console.log("Queues cleared and view reset to queue (chat mode compatible)")
  }
  
  // Screenshot management methods
  public async getImagePreview(filepath: string): Promise<string> {
    // Note: Since ScreenshotHelper is removed, the implementation of getImagePreview
    // must be moved elsewhere if needed, or this method should be removed/re-implemented
    // if a general-purpose image preview is still required.
    // However, LLMHelper implements its own Base64 conversion from path (analyzeImageFile),
    // so we can likely remove this AppState method entirely since it relied on the removed helper.

    // Removing this method entirely, as its functionality relied on the removed ScreenshotHelper.
    // If a generalized getImagePreview is needed later, it must be re-added without ScreenshotHelper dependency.
    throw new Error("getImagePreview is no longer available as ScreenshotHelper has been removed.")
  }


  // New methods to move the window
  public moveWindowLeft(): void {
    this.windowHelper.moveWindowLeft()
  }

  public moveWindowRight(): void {
    this.windowHelper.moveWindowRight()
  }
  public moveWindowDown(): void {
    this.windowHelper.moveWindowDown()
  }
  public moveWindowUp(): void {
    this.windowHelper.moveWindowUp()
  }

  public centerAndShowWindow(): void {
    this.windowHelper.centerAndShowWindow()
  }

  public createTray(): void {
    // Create a simple tray icon
    const image = nativeImage.createEmpty()
    
    // Try to use a system template image for better integration
    let trayImage = image
    try {
      // Create a minimal icon - just use an empty image and set the title
      trayImage = nativeImage.createFromBuffer(Buffer.alloc(0))
    } catch (error) {
      console.log("Using empty tray image")
      trayImage = nativeImage.createEmpty()
    }
    
    this.tray = new Tray(trayImage)
    
    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Show Interview Coder',
        click: () => {
          this.centerAndShowWindow()
        }
      },
      {
        label: 'Toggle Window',
        click: () => {
          this.toggleMainWindow()
        }
      },
      {
        type: 'separator'
      },
      {
        label: 'Quit',
        accelerator: 'Command+Q',
        click: () => {
          app.quit()
        }
      }
    ])
    
    this.tray.setToolTip('Interview Coder - Press Cmd+Shift+Space to show')
    this.tray.setContextMenu(contextMenu)
    
    // Set a title for macOS (will appear in menu bar)
    if (process.platform === 'darwin') {
      this.tray.setTitle('IC')
    }
    
    // Double-click to show window
    this.tray.on('double-click', () => {
      this.centerAndShowWindow()
    })
  }

  public setHasDebugged(value: boolean): void {
    this.hasDebugged = value
  }

  public getHasDebugged(): boolean {
    return this.hasDebugged
  }

}

// Application initialization
function initializeApp() {
  const appState = AppState.getInstance()

  app.whenReady().then(() => {
    console.log("App is ready")
    appState.createWindow()
    // 窗口创建后，初始化 RouterAgent
    const mainWindow = appState.getMainWindow();
    if (mainWindow) {
      appState.initializeRouterAgent(mainWindow);
      // Initialize IPC handlers after window creation and agent initialization
      initializeIpcHandlers(appState, mainWindow);
    } else {
      console.error("Main window is null after creation.");
      initializeIpcHandlers(appState, appState.getMainWindow()); // 确保即使为 null 也能调用，尽管这不理想
    }
    appState.createTray()
    // Register global shortcuts using ShortcutsHelper
    appState.shortcutsHelper.registerGlobalShortcuts()

    app.on("activate", () => {
      console.log("App activated")
      if (appState.getMainWindow() === null) {
        appState.createWindow()
      }
    })

    // Quit when all windows are closed, except on macOS
    app.on("window-all-closed", () => {
      if (process.platform !== "darwin") {
        app.quit()
      }
    })

    app.dock?.hide() // Hide dock icon (optional)
    app.commandLine.appendSwitch("disable-background-timer-throttling")
  }).catch(console.error)
}

// Start the application
initializeApp()

