// ProcessingHelper.ts

import { AppState } from "./main"
import { LLMHelper } from "./LLMHelper"

const isDev = process.env.NODE_ENV === "development"
const isDevTest = process.env.IS_DEV_TEST === "true"
const MOCK_API_WAIT_TIME = Number(process.env.MOCK_API_WAIT_TIME) || 500

export class ProcessingHelper {
  private appState: AppState
  private llmHelper: LLMHelper
  private currentProcessingAbortController: AbortController | null = null
  private currentExtraProcessingAbortController: AbortController | null = null

  constructor(appState: AppState) {
    this.appState = appState
    this.llmHelper = new LLMHelper()
  }

  public async processScreenshots(): Promise<void> {
    const mainWindow = this.appState.getMainWindow()
    if (!mainWindow) return

    // Since automatic screenshot queueing is removed, this method should ideally
    // only be called manually by chat/debug handlers if needed, or entirely removed.

    // Removing the logic that handles queue -> solution conversion (formerly view === "queue").
    // We retain the "Debug mode" logic, but must ensure 'extraScreenshotQueue' comes from chat history/LLM context, not AppState.

    // NOTE: The entire processScreenshots function is tightly coupled to the screenshot queue.
    // If the processScreenshots function is no longer called/needed to initiate a flow based on screenshots,
    // we should simply throw an error or log a warning.

    // Based on electron/main.ts, the processing queue is primarily managed by appState.
    // If the user intends to switch to a pure chat/LLM experience,
    // this entire function should likely be retired or simplified drastically.

    // Since the original design used this method for processing BOTH initial queue (problem extraction)
    // and extra queue (debugging), and both queues are removed, we are effectively breaking the problem extraction flow.
    
    // We will retire the function and expect the frontend to handle LLM calls directly via IPC methods
    // (like llmChat or analyzeImageFile, which are still intact).

    console.warn("processScreenshots is obsolete. Frontend should use direct LLM IPC calls.")
    return;
  }

  public cancelOngoingRequests(): void {
    console.log("ProcessingHelper.cancelOngoingRequests() called - but no ongoing requests to cancel in chat mode")
    if (this.currentProcessingAbortController) {
      this.currentProcessingAbortController.abort()
      this.currentProcessingAbortController = null
    }

    if (this.currentExtraProcessingAbortController) {
      this.currentExtraProcessingAbortController.abort()
      this.currentExtraProcessingAbortController = null
    }

    this.appState.setHasDebugged(false)
  }


  public getLLMHelper() {
    return this.llmHelper;
  }
}
