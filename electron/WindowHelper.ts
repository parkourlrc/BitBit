
import { BrowserWindow, screen } from "electron"
import { AppState } from "main"
import path from "node:path"

const isDev = process.env.NODE_ENV === "development"

const startUrl = isDev
  ? "http://localhost:54321"
  : `file://${path.join(__dirname, "../dist/index.html")}`

const settingsUrl = isDev
  ? "http://localhost:54321/electron/settings.html"
  : `file://${path.join(__dirname, "../dist/electron/settings.html")}`

export class WindowHelper {
  private mainWindow: BrowserWindow | null = null
  private settingsWindow: BrowserWindow | null = null
  private isWindowVisible: boolean = false
  private windowPosition: { x: number; y: number } | null = null
  private windowSize: { width: number; height: number } | null = null
  private appState: AppState

  // Initialize with explicit number type and 0 value
  private screenWidth: number = 0
  private screenHeight: number = 0
  private step: number = 0
  private currentX: number = 0
  private currentY: number = 0

  constructor(appState: AppState) {
    this.appState = appState
    // Initialize step value for window movement
    this.step = 60 // 60 pixels per movement step
  }

  public setWindowDimensions(width: number, height: number): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return

    // Get current window position
    const [currentX, currentY] = this.mainWindow.getPosition()

    // Get screen dimensions
    const primaryDisplay = screen.getPrimaryDisplay()
    const workArea = primaryDisplay.workAreaSize

    // Use 75% width if debugging has occurred, otherwise use 60%
    const maxAllowedWidth = Math.floor(
      workArea.width * (this.appState.getHasDebugged() ? 0.75 : 0.5)
    )

    // Ensure width doesn't exceed max allowed width and height is reasonable
    const newWidth = Math.min(width + 32, maxAllowedWidth)
    const newHeight = Math.ceil(height)

    // Center the window horizontally if it would go off screen
    const maxX = workArea.width - newWidth
    const newX = Math.min(Math.max(currentX, 0), maxX)

    // Update window bounds
    this.mainWindow.setBounds({
      x: newX,
      y: currentY,
      width: newWidth,
      height: newHeight
    })

    // Update internal state
    this.windowPosition = { x: newX, y: currentY }
    this.windowSize = { width: newWidth, height: newHeight }
    this.currentX = newX
  }

  public createWindow(): void {
    if (this.mainWindow !== null) return

    const primaryDisplay = screen.getPrimaryDisplay()
    const workArea = primaryDisplay.workAreaSize
    this.screenWidth = workArea.width
    this.screenHeight = workArea.height

    
    const windowSettings: Electron.BrowserWindowConstructorOptions = {
      width: 400,
      height: 600,
      minWidth: 300,
      minHeight: 200,
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: true,
        preload: path.join(__dirname, "preload.js")
      },
      show: false, // Start hidden, then show after setup
      alwaysOnTop: true,
      frame: false,
      transparent: true,
      fullscreenable: false,
      hasShadow: false,
      backgroundColor: "#00000000",
      focusable: true,
      resizable: true,
      movable: true,
      x: 100, // Start at a visible position
      y: 100,
      // 关键设置：允许窗口超出屏幕边界，防止截断
      enableLargerThanScreen: true,
      paintWhenInitiallyHidden: true,
      titleBarStyle: "hidden",
      // 提升窗口层级，确保持久在最顶层
      skipTaskbar: true,
      // 添加更高的window level设置
      ...(process.platform === 'darwin' && { level: 'floating' }),
      ...(process.platform === 'win32' && { alwaysOnTop: true })
    }

    this.mainWindow = new BrowserWindow(windowSettings)
    // this.mainWindow.webContents.openDevTools()
    this.mainWindow.setContentProtection(true)

    if (process.platform === "darwin") {
      this.mainWindow.setVisibleOnAllWorkspaces(true, {
        visibleOnFullScreen: true
      })
      this.mainWindow.setHiddenInMissionControl(true)
      this.mainWindow.setAlwaysOnTop(true, "floating")
    }
    if (process.platform === "linux") {
      // Linux-specific optimizations for stealth overlays
      if (this.mainWindow.setHasShadow) {
        this.mainWindow.setHasShadow(false)
      }
      // Keep focusable for user interaction on Linux
      // this.mainWindow.setFocusable(false)
    }
    // 确保在所有平台上窗口都能始终在最顶层
    this.mainWindow.setSkipTaskbar(true)
    this.mainWindow.setAlwaysOnTop(true)
    // 在Windows上设置更高的window level
    if (process.platform === "win32") {
      this.mainWindow.setAlwaysOnTop(true)
    }

    this.mainWindow.loadURL(startUrl).catch((err) => {
      console.error("Failed to load URL:", err)
    })

    // Show window after loading URL and center it
    this.mainWindow.once('ready-to-show', async () => {
      if (this.mainWindow) {
        // Center the window first
        this.centerWindow()

        // Load saved opacity from config and apply it
        try {
          const { configHelper } = await import('./ConfigHelper')
          const savedOpacity = configHelper.getOpacity()
          console.log(`[WINDOW DEBUG] Applying saved opacity: ${savedOpacity}`)
          this.mainWindow.setOpacity(savedOpacity)
        } catch (error) {
          console.error('[WINDOW DEBUG] Error loading opacity from config:', error)
          // Fall back to default opacity
          this.mainWindow.setOpacity(1.0)
        }

        this.mainWindow.show()
        this.mainWindow.focus()
        this.mainWindow.setAlwaysOnTop(true)
        console.log("Window is now visible and centered with saved opacity")
      }
    })

    const bounds = this.mainWindow.getBounds()
    this.windowPosition = { x: bounds.x, y: bounds.y }
    this.windowSize = { width: bounds.width, height: bounds.height }
    this.currentX = bounds.x
    this.currentY = bounds.y

    this.setupWindowListeners()
    this.isWindowVisible = true
  }

  private setupWindowListeners(): void {
    if (!this.mainWindow) return

    this.mainWindow.on("move", () => {
      if (this.mainWindow) {
        const bounds = this.mainWindow.getBounds()
        this.windowPosition = { x: bounds.x, y: bounds.y }
        this.currentX = bounds.x
        this.currentY = bounds.y
      }
    })

    this.mainWindow.on("resize", () => {
      if (this.mainWindow) {
        const bounds = this.mainWindow.getBounds()
        this.windowSize = { width: bounds.width, height: bounds.height }
      }
    })

    this.mainWindow.on("closed", () => {
      this.mainWindow = null
      this.isWindowVisible = false
      this.windowPosition = null
      this.windowSize = null
    })
  }

  public getMainWindow(): BrowserWindow | null {
    return this.mainWindow
  }

  public isVisible(): boolean {
    return this.isWindowVisible
  }

  public hideMainWindow(): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) {
      console.warn("Main window does not exist or is destroyed.")
      return
    }

    const bounds = this.mainWindow.getBounds()
    this.windowPosition = { x: bounds.x, y: bounds.y }
    this.windowSize = { width: bounds.width, height: bounds.height }
    this.mainWindow.hide()
    this.isWindowVisible = false
  }

  public showMainWindow(): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) {
      console.warn("Main window does not exist or is destroyed.")
      return
    }

    if (this.windowPosition && this.windowSize) {
      this.mainWindow.setBounds({
        x: this.windowPosition.x,
        y: this.windowPosition.y,
        width: this.windowSize.width,
        height: this.windowSize.height
      })
    }

    this.mainWindow.show()
    this.mainWindow.focus()
    this.mainWindow.setAlwaysOnTop(true)

    this.isWindowVisible = true
  }

  public toggleMainWindow(): void {
    if (this.isWindowVisible) {
      this.hideMainWindow()
    } else {
      this.showMainWindow()
    }
  }

  private centerWindow(): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) {
      return
    }

    const primaryDisplay = screen.getPrimaryDisplay()
    const workArea = primaryDisplay.workAreaSize
    
    // Get current window size or use defaults
    const windowBounds = this.mainWindow.getBounds()
    const windowWidth = windowBounds.width || 400
    const windowHeight = windowBounds.height || 600
    
    // Calculate center position
    const centerX = Math.floor((workArea.width - windowWidth) / 2)
    const centerY = Math.floor((workArea.height - windowHeight) / 2)
    
    // Set window position
    this.mainWindow.setBounds({
      x: centerX,
      y: centerY,
      width: windowWidth,
      height: windowHeight
    })
    
    // Update internal state
    this.windowPosition = { x: centerX, y: centerY }
    this.windowSize = { width: windowWidth, height: windowHeight }
    this.currentX = centerX
    this.currentY = centerY
  }

  public centerAndShowWindow(): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) {
      console.warn("Main window does not exist or is destroyed.")
      return
    }

    this.centerWindow()
    this.mainWindow.show()
    this.mainWindow.focus()
    // 确保始终在最顶层
    this.mainWindow.setAlwaysOnTop(true)
    // 在macOS上使用floating level
    if (process.platform === "darwin") {
      this.mainWindow.setAlwaysOnTop(true, "floating")
    }
    this.isWindowVisible = true

    console.log(`Window centered and shown - always on top set`)
  }

  private getActiveWindow(): BrowserWindow | null {
    if (this.settingsWindow && this.settingsWindow.isFocused()) {
      return this.settingsWindow
    }
    return this.mainWindow
  }
  // New methods for window movement
  public moveWindowRight(): void {
    const activeWindow = this.getActiveWindow()
    if (!activeWindow) {
      console.log("[WINDOW DEBUG] No active window found for moveWindowRight")
      return
    }

    const windowWidth = this.windowSize?.width || 0
    const halfWidth = windowWidth / 2

    // Ensure currentX and currentY are numbers
    this.currentX = Number(this.currentX) || 0
    this.currentY = Number(this.currentY) || 0

    const newX = Math.min(
      this.screenWidth - halfWidth,
      this.currentX + this.step
    )
    console.log(`[WINDOW DEBUG] Moving right: currentX=${this.currentX}, newX=${newX}, step=${this.step}`)
    this.currentX = newX

    activeWindow.setPosition(
      Math.round(this.currentX),
      Math.round(this.currentY)
    )
    console.log(`[WINDOW DEBUG] Window position set to: (${Math.round(this.currentX)}, ${Math.round(this.currentY)})`)
  }

  public moveWindowLeft(): void {
    const activeWindow = this.getActiveWindow()
    if (!activeWindow) {
      console.log("[WINDOW DEBUG] No active window found for moveWindowLeft")
      return
    }


    const windowWidth = this.windowSize?.width || 0
    const halfWidth = windowWidth / 2

    // Ensure currentX and currentY are numbers
    this.currentX = Number(this.currentX) || 0
    this.currentY = Number(this.currentY) || 0

    const newX = Math.max(-halfWidth, this.currentX - this.step)
    console.log(`[WINDOW DEBUG] Moving left: currentX=${this.currentX}, newX=${newX}, step=${this.step}`)
    this.currentX = newX

    activeWindow.setPosition(
      Math.round(this.currentX),
      Math.round(this.currentY)
    )
    console.log(`[WINDOW DEBUG] Window position set to: (${Math.round(this.currentX)}, ${Math.round(this.currentY)})`)
  }

  public moveWindowDown(): void {
    const activeWindow = this.getActiveWindow()
    if (!activeWindow) return

    const windowHeight = this.windowSize?.height || 0
    const halfHeight = windowHeight / 2

    // Ensure currentX and currentY are numbers
    this.currentX = Number(this.currentX) || 0
    this.currentY = Number(this.currentY) || 0

    this.currentY = Math.min(
      this.screenHeight - halfHeight,
      this.currentY + this.step
    )
    activeWindow.setPosition(
      Math.round(this.currentX),
      Math.round(this.currentY)
    )
  }

  public moveWindowUp(): void {
    const activeWindow = this.getActiveWindow()
    if (!activeWindow) return

    const windowHeight = this.windowSize?.height || 0
    const halfHeight = windowHeight / 2

    // Ensure currentX and currentY are numbers
    this.currentX = Number(this.currentX) || 0
    this.currentY = Number(this.currentY) || 0

    this.currentY = Math.max(-halfHeight, this.currentY - this.step)
    activeWindow.setPosition(
      Math.round(this.currentX),
      Math.round(this.currentY)
    )
  }
  public createSettingsWindow(): void {
    if (this.settingsWindow !== null) {
      this.settingsWindow.focus()
      return
    }

    const settingsWindowSettings: Electron.BrowserWindowConstructorOptions = {
      width: 800,
      height: 600,
      webPreferences: {
        preload: path.join(__dirname, "preload.js")
      },
      show: false,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      hasShadow: false,
      backgroundColor: "#00000000"
    }

    this.settingsWindow = new BrowserWindow(settingsWindowSettings)

    this.settingsWindow.loadURL(settingsUrl).catch(err => {
      console.error("Failed to load settings URL:", err)
    })

    this.settingsWindow.once("ready-to-show", () => {
      this.settingsWindow?.show()
    })

    this.settingsWindow.on("closed", () => {
      this.settingsWindow = null
    })
  }

  public getSettingsWindow(): BrowserWindow | null {
    return this.settingsWindow
  }
}
