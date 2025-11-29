// src/lib/i18n.ts
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

const resources = {
  en: {
    translation: {
      // Settings related
      settings: 'Settings',
      settingsDescription: 'Manage API configurations and application settings.',
      cancel: 'Cancel',
      save: 'Save',
      saving: 'Saving...',

      // Appearance section
      appearance: 'Appearance',
      appearanceDescription: 'Customize the look and feel of the application.',
      theme: 'Theme',
      language: 'Language',

      // AI Configuration section
      aiConfiguration: 'AI Configuration',
      aiConfigurationDescription: 'Set up multiple AI providers and choose a primary one.',

      // Provider names
      gemini: 'Gemini',
      openai: 'OpenAI',
      anthropic: 'Anthropic',
      openaiCompatible: 'OpenAI Compatible',

      // Shortcuts related
      keyboardShortcuts: 'Keyboard Shortcuts',
      toggleWindow: 'Toggle Window',
      solveProblem: 'Solve Problem',
      showOrHideThisWindow: 'Show or hide this window.',
      generateSolutionFromCurrentProblem: 'Generate a solution based on the current problem.',

      // Commands section
      showHide: 'Show/Hide',
      solve: 'Solve',
      chat: 'Chat',

      // Buttons
      login: 'Sign Out',

      // Solutions page
      solutions: 'Solutions',
      retryAll: 'Retry All',
      deleteAll: 'Delete All',
      expandAll: 'Expand All',
      collapseAll: 'Collapse All',
      closeWindow: 'Close Window',

      // Queue page
      queue: 'Queue',
      processingQueue: 'Processing Queue',

      // Placeholder texts
      apiKey: 'API Key',
      modelName: 'Model Name',
      baseUrl: 'Base URL',
      enterApiKey: 'Enter API Key',
      enterModelName: 'Enter Model Name',
      enterBaseUrl: 'e.g., http://localhost:8080/v1',

      // Validation messages
      apiKeyRequired: 'API Key is required',
      modelRequired: 'Model is required',

      // Language options
      'en-US': 'English',
      'zh-CN': '中文',

      // Error messages
      configLoadFailed: 'Failed to load configuration',
      settingsSaveFailed: 'Failed to save settings',

      // Success messages
      settingsSaved: 'Settings saved successfully',
      configUpdated: 'Configuration updated successfully',


      // Help text

      // Queue status
      idle: 'Idle',
      processing: 'Processing...',
      completed: 'Completed',
      failed: 'Failed',

      // Debug page
      debugConsole: 'Debug Console',
      clearConsole: 'Clear Console',


      // Queue page chat interface
      chatWithAIAssistant: 'Chat with AI Assistant',
      typeYourMessage: 'Type your message...',
      assistantIsThinking: 'Assistant is thinking...',
      send: 'Send',
      copied: 'Copied!',
      error: 'Error',
      taskModeOn: 'Task Mode',
      taskModeOff: 'Chat Mode'
    }
  },
  'zh-CN': {
    translation: {
      // Settings related
      settings: '设置',
      taskModeOn: '任务模式',
      taskModeOff: '聊天模式',
      settingsDescription: '管理 API 配置和应用设置。',
      cancel: '取消',
      save: '保存',
      saving: '保存中...',

      // Appearance section
      appearance: '外观',
      appearanceDescription: '自定义应用的外观和感觉。',
      theme: '主题',
      language: '语言',

      // AI Configuration section
      aiConfiguration: 'AI 配置',
      aiConfigurationDescription: '设置多个 AI 提供商并选择主要提供商。',

      // Provider names
      gemini: 'Gemini',
      openai: 'OpenAI',
      anthropic: 'Anthropic',
      openaiCompatible: '兼容 OpenAI',

      // Shortcuts related
      keyboardShortcuts: '键盘快捷键',
      toggleWindow: '切换窗口',
      solveProblem: '解决问题',
      showOrHideThisWindow: '显示或隐藏此窗口。',
      generateSolutionFromCurrentProblem: '基于当前问题生成解决方案。',

      // Commands section
      showHide: '显示/隐藏',
      solve: '解决',
      chat: '聊天',

      // Buttons
      login: '退出登录',

      // Solutions page
      solutions: '解决方案',
      retryAll: '重试全部',
      deleteAll: '删除全部',
      expandAll: '展开全部',
      collapseAll: '收起全部',
      closeWindow: '关闭窗口',

      // Queue page
      queue: '队列',
      processingQueue: '处理队列',

      // Placeholder texts
      apiKey: 'API 密钥',
      modelName: '模型名称',
      baseUrl: '基础 URL',
      enterApiKey: '输入 API 密钥',
      enterModelName: '输入模型名称',
      enterBaseUrl: '例如: http://localhost:8080/v1',

      // Validation messages
      apiKeyRequired: 'API 密钥是必需的',
      modelRequired: '模型是必需的',

      // Language options
      'en-US': '英文',
      'zh-CN': '中文',

      // Error messages
      configLoadFailed: '加载配置失败',
      settingsSaveFailed: '保存设置失败',

      // Success messages
      settingsSaved: '设置保存成功',
      configUpdated: '配置更新成功',


      // Help text

      // Queue status
      idle: '空闲',
      processing: '处理中...',
      completed: '完成',
      failed: '失败',

      // Debug page
      debugConsole: '调试控制台',
      clearConsole: '清除控制台',


      // Queue page chat interface
      chatWithAIAssistant: '与 AI 助手聊天',
      typeYourMessage: '输入您的消息...',
      assistantIsThinking: '助手正在思考...',
      send: '发送',
      copied: '已复制！',
      error: '错误'
    }
  }
};

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'en',
    debug: process.env.NODE_ENV === 'development',

    interpolation: {
      escapeValue: false,
    },

    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: 'i18nextLng',
    }
  });

export default i18n;