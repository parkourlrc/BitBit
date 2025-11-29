import { ToastProvider } from "./components/ui/toast"
import Queue from "./_pages/Queue"
import { ToastViewport } from "@radix-ui/react-toast"
import { useEffect, useRef, useState } from "react"
import { QueryClient, QueryClientProvider } from "react-query"
import unscreenGif from '../assets/images/9-1-2--unscreen.gif';

import { ElectronAPI } from './types/electron'; // 导入 ElectronAPI

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: Infinity,
      cacheTime: Infinity
    }
  }
})

const App: React.FC = () => {
  const [view, setView] = useState<"queue" | "debug" | "solutions" | "chat">("queue") // 将初始视图设置回 "queue"
  const containerRef = useRef<HTMLDivElement>(null)

  // Effect for height monitoring
  useEffect(() => {
    // Load and apply theme and language on startup
    const applyTheme = async () => {
      try {
        const config: any = await (window.electronAPI as ElectronAPI).getConfig();
        document.body.classList.remove('theme-glassy', 'theme-dark', 'theme-light');
        if (config && config.theme) {
          document.body.classList.add(`theme-${config.theme}`);
        } else {
          document.body.classList.add('theme-glassy'); // Default theme
        }

        // Apply language setting
        if (config && config.interfaceLanguage) {
          // i18n will automatically handle the language change if it's already initialized
          // in main.tsx, so no need to do anything here
          console.log('Language setting loaded:', config.interfaceLanguage);
        }
      } catch (error) {
        console.error("Failed to load config for theme:", error);
        document.body.classList.add('theme-glassy'); // Fallback theme
      }
    };
    applyTheme();

    const cleanup = window.electronAPI.onResetView(() => {
      console.log("Received 'reset-view' message from main process.")
      queryClient.invalidateQueries(["screenshots"])
      queryClient.invalidateQueries(["problem_statement"])
      queryClient.invalidateQueries(["solution"])
      queryClient.invalidateQueries(["new_solution"])
      setView("queue")
    })

    return () => {
      cleanup();
    }
  }, [])

  useEffect(() => {
    if (!containerRef.current) return

    const updateHeight = () => {
      if (!containerRef.current) return
      const height = containerRef.current.scrollHeight
      const width = containerRef.current.scrollWidth
      window.electronAPI?.updateContentDimensions({ width, height })
    }

    const resizeObserver = new ResizeObserver(() => {
      updateHeight()
    })

    // Initial height update
    updateHeight()

    // Observe for changes
    resizeObserver.observe(containerRef.current)

    // Also update height when view changes
    const mutationObserver = new MutationObserver(() => {
      updateHeight()
    })

    mutationObserver.observe(containerRef.current, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true
    })

    return () => {
      resizeObserver.disconnect()
      mutationObserver.disconnect()
    }
  }, [view]) // Re-run when view changes

  useEffect(() => {
    const cleanupFunctions = [
      window.electronAPI.onUnauthorized(() => {
        queryClient.removeQueries(["screenshots"])
        queryClient.removeQueries(["solution"])
        queryClient.removeQueries(["problem_statement"])
        setView("queue")
        console.log("Unauthorized")
      }),
      // Update this reset handler
      window.electronAPI.onResetView(() => {
        console.log("Received 'reset-view' message from main process")

        queryClient.removeQueries(["screenshots"])
        queryClient.removeQueries(["solution"])
        queryClient.removeQueries(["problem_statement"])
        setView("queue") // 将重置视图设置为 "queue"
        console.log("View reset to 'queue' via Command+R shortcut")
      }),
      window.electronAPI.onProblemExtracted((data: any) => {
        if (view === "queue") {
          console.log("Problem extracted successfully")
          queryClient.invalidateQueries(["problem_statement"])
          queryClient.setQueryData(["problem_statement"], data)
        }
      })
    ]
    return () => cleanupFunctions.forEach((cleanup) => cleanup())
  }, [])

  return (
    <div ref={containerRef} className="flex items-start">
      {view === "queue" && (
        <div className="w-1/4 p-4">
          <img src={unscreenGif} alt="Instructional GIF" className="w-full h-auto" />
        </div>
      )}
      <div className={view === "queue" ? "w-3/4" : "w-full"}>
        <QueryClientProvider client={queryClient}>
          <ToastProvider>
            <Queue setView={setView} /> {/* 始终渲染 Queue，因为聊天功能已集成在其中 */}
            <ToastViewport />
          </ToastProvider>
        </QueryClientProvider>
      </div>
    </div>
  )
}

export default App
