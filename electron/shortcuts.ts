import { globalShortcut, app } from "electron"
import { AppState } from "./main" // Adjust the import path if necessary

export class ShortcutsHelper {
  private appState: AppState

  constructor(appState: AppState) {
    this.appState = appState
  }

  public registerGlobalShortcuts(): void {
    // Add global shortcut to show/center window
    globalShortcut.register("CommandOrControl+Shift+Space", () => {
      console.log("Show/Center window shortcut pressed...")
      this.appState.centerAndShowWindow()
    })


    // Removed: CommandOrControl+Enter shortcut - replaced by chat window functionality
    // globalShortcut.register("CommandOrControl+Enter", async () => {
    //   await this.appState.processingHelper.processScreenshots()
    // })

    // Removed: Ctrl+R shortcut - freed for other uses
    // globalShortcut.register("CommandOrControl+R", () => {
    //   console.log("Command + R pressed. Canceling requests and resetting queues...")
    //   this.appState.processingHelper.cancelOngoingRequests()
    //   this.appState.clearQueues()
    //   this.appState.setView("queue")
    //
    //   const mainWindow = this.appState.getMainWindow()
    //   if (mainWindow && !mainWindow.isDestroyed()) {
    //     mainWindow.webContents.send("reset-view")
    //   }
    // })

    // New shortcuts for moving the window - direct and simple, no conditional logic
    globalShortcut.register("CommandOrControl+Left", () => {
      console.log("Command/Ctrl + Left pressed. Moving window left.")
      this.appState.moveWindowLeft()
    })

    globalShortcut.register("CommandOrControl+Right", () => {
      console.log("Command/Ctrl + Right pressed. Moving window right.")
      this.appState.moveWindowRight()
    })

    globalShortcut.register("CommandOrControl+Down", () => {
      console.log("Command/Ctrl + down pressed. Moving window down.")
      this.appState.moveWindowDown()
    })

    globalShortcut.register("CommandOrControl+Up", () => {
      console.log("Command/Ctrl + Up pressed. Moving window Up.")
      this.appState.moveWindowUp()
    })

    globalShortcut.register("CommandOrControl+B", () => {
      this.appState.toggleMainWindow()
      // If window exists and we're showing it, bring it to front
      const mainWindow = this.appState.getMainWindow()
      if (mainWindow && !this.appState.isVisible()) {
        // Force the window to the front on macOS
        if (process.platform === "darwin") {
          mainWindow.setAlwaysOnTop(true, "normal")
          // Reset alwaysOnTop after a brief delay
          setTimeout(() => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.setAlwaysOnTop(true, "floating")
            }
          }, 100)
        }
      }
    })

    // Opacity adjustment shortcuts - following reference project
    globalShortcut.register("CommandOrControl+[", () => {
      console.log("CommandOrControl+[ pressed. Decreasing opacity.")
      this.appState.adjustOpacity(-0.1)
    })

    globalShortcut.register("CommandOrControl+]", () => {
      console.log("CommandOrControl+] pressed. Increasing opacity.")
      this.appState.adjustOpacity(0.1)
    })

    // Scaling shortcuts
    globalShortcut.register("CommandOrControl+-", () => {
      console.log("Command/Ctrl + - pressed. Zooming out.")
      this.appState.adjustZoom(-0.5)
    })

    globalShortcut.register("CommandOrControl+0", () => {
      console.log("Command/Ctrl + 0 pressed. Resetting zoom.")
      this.appState.adjustZoom(null) // null = reset to 100%
    })

    globalShortcut.register("CommandOrControl+=", () => {
      console.log("Command/Ctrl + = pressed. Zooming in.")
      this.appState.adjustZoom(0.5)
    })

    // Quit application shortcut
    globalShortcut.register("CommandOrControl+Q", () => {
      console.log("Command/Ctrl + Q pressed. Quitting application.")
      app.quit()
    })

    // Unregister shortcuts when quitting
    app.on("will-quit", () => {
      globalShortcut.unregisterAll()
    })
  }
}
