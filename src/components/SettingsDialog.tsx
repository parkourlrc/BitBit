import React, { useState, useEffect, useCallback } from 'react';
import { AppConfig, ApiProvider } from '../../electron/ConfigHelper';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import i18n from 'i18next';
import { useTranslation } from 'react-i18next';

interface SettingsDialogProps {
  open: boolean;
  onClose: (isOpen: boolean) => void;
}

const defaultConfig: AppConfig = {
  apiConfig: {
    primary: 'gemini-1',
    providers: [
      { id: 'gemini-1', name: 'Gemini', provider: 'gemini', apiKey: '', model: 'gemini-2.5-flash' },
      { id: 'openai-1', name: 'OpenAI', provider: 'openai', apiKey: '', model: 'gpt-4o' },
      { id: 'anthropic-1', name: 'Anthropic', provider: 'anthropic', apiKey: '', model: 'claude-3-opus-20240229' },
      { id: 'openai-compatible-1', name: 'OpenAI Compatible', provider: 'openai-compatible', apiKey: '', model: '', baseUrl: '' },
    ],
  },
  language: "python",
  interfaceLanguage: 'zh-CN',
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
};


const SettingsDialog: React.FC<SettingsDialogProps> = ({ open, onClose }) => {
  const { t } = useTranslation();
  const [config, setConfig] = useState<AppConfig>(defaultConfig);
  const [isLoading, setIsLoading] = useState(false);

  const loadConfig = useCallback(() => {
    setIsLoading(true);
    window.electronAPI.getConfig()
      .then((loadedConfig: AppConfig) => {
        if (loadedConfig) {
            // A simple merge, you might want to make this more robust
            const mergedConfig = {
                ...defaultConfig,
                ...loadedConfig,
                apiConfig: {
                    ...defaultConfig.apiConfig,
                    ...(loadedConfig.apiConfig || {}),
                    providers: defaultConfig.apiConfig.providers.map((dp: ApiProvider) => {
                        const loadedProvider = loadedConfig.apiConfig?.providers?.find((lp: ApiProvider) => lp.id === dp.id);
                        return loadedProvider ? { ...dp, ...loadedProvider } : dp;
                    })
                },
                shortcuts: {
                    ...defaultConfig.shortcuts,
                    ...(loadedConfig.shortcuts || {})
                },
                theme: loadedConfig.theme || defaultConfig.theme,
                interfaceLanguage: loadedConfig.interfaceLanguage || defaultConfig.interfaceLanguage
            };
            setConfig(mergedConfig);
        } else {
            setConfig(defaultConfig);
        }
      })
      .catch((error: unknown) => {
        console.error("Failed to load config:", error);
      })
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    if (open) {
      loadConfig();
    }
  }, [open, loadConfig]);

  useEffect(() => {
    // Apply theme to body
    if (config.theme) {
      document.body.classList.remove('theme-glassy', 'theme-dark', 'theme-light');
      document.body.classList.add(`theme-${config.theme}`);
    }
  }, [config.theme]);

  useEffect(() => {
    // Apply language to i18n when component mounts or language changes
    if (config.interfaceLanguage && config.interfaceLanguage !== i18n.language) {
      i18n.changeLanguage(config.interfaceLanguage);
    }
  }, [config.interfaceLanguage]);

  const handleProviderConfigChange = (id: string, key: keyof ApiProvider, value: string) => {
    setConfig((prev: AppConfig) => ({
      ...prev,
      apiConfig: {
        ...prev.apiConfig,
        providers: prev.apiConfig.providers.map((p: ApiProvider) =>
          p.id === id ? { ...p, [key]: value } : p
        ),
      },
    }));
  };

  const handlePrimaryChange = (id: string) => {
    setConfig((prev: AppConfig) => ({ ...prev, apiConfig: { ...prev.apiConfig, primary: id } }));
  };

  const handleThemeChange = (theme: 'glassy' | 'dark' | 'light') => {
    setConfig((prev: AppConfig) => ({ ...prev, theme }));
  };

  const handleLanguageChange = (language: 'zh-CN' | 'en-US') => {
    setConfig((prev: AppConfig) => ({ ...prev, interfaceLanguage: language }));
    // Change i18n language
    i18n.changeLanguage(language);
  };

  const handleSave = async () => {
    setIsLoading(true);
    try {
      await window.electronAPI.updateConfig(config);
      window.electronAPI.invoke('reload-window');
      onClose(false);
    } catch (error: unknown) {
      console.error("Failed to save settings:", error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl h-[80vh] flex flex-col bg-gray-900 text-white border-gray-700">
        <DialogHeader
          data-tauri-drag-region
          className="cursor-move"
          style={{
            // @ts-ignore
            "-webkit-app-region": "drag"
          }}
        >
          <DialogTitle>{t('settings')}</DialogTitle>
          <DialogDescription className="text-gray-400">
            {t('settingsDescription')}
          </DialogDescription>
        </DialogHeader>
        <div className="flex-grow overflow-y-auto pr-4 space-y-6 py-4">
            <div className="space-y-4 p-4 border border-gray-700 rounded-lg">
                <h3 className="text-lg font-medium">{t('aiConfiguration')}</h3>
                <p className="text-sm text-gray-400">
                    {t('aiConfigurationDescription')}
                </p>
                {config.apiConfig.providers.map((provider: ApiProvider) => (
                    <div key={provider.id} className="p-3 border border-gray-700 rounded-md space-y-3">
                        <div className="flex items-center justify-between">
                            <label className="font-medium flex items-center">
                                <input
                                    type="radio"
                                    name="primary-provider"
                                    value={provider.id}
                                    checked={config.apiConfig.primary === provider.id}
                                    onChange={() => handlePrimaryChange(provider.id)}
                                    className="mr-2 h-4 w-4 bg-gray-800 border-gray-600 text-blue-500 focus:ring-blue-500"
                                />
                                {provider.name}
                            </label>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <Input
                                type="password"
                                value={provider.apiKey}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleProviderConfigChange(provider.id, 'apiKey', e.target.value)}
                                placeholder="API Key"
                                className="bg-gray-800 border-gray-600 text-white"
                            />
                            <Input
                                type="text"
                                value={provider.model}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleProviderConfigChange(provider.id, 'model', e.target.value)}
                                placeholder="Model Name"
                                className="bg-gray-800 border-gray-600 text-white"
                            />
                        </div>
                        {provider.provider === 'openai-compatible' && (
                            <Input
                                type="text"
                                value={provider.baseUrl || ""}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleProviderConfigChange(provider.id, 'baseUrl', e.target.value)}
                                placeholder="Base URL (e.g., http://localhost:8080/v1)"
                                className="bg-gray-800 border-gray-600 text-white"
                            />
                        )}
                    </div>
                ))}
            </div>
            <div className="space-y-4 p-4 border border-gray-700 rounded-lg">
                <h3 className="text-lg font-medium">{t('appearance')}</h3>
                <p className="text-sm text-gray-400">
                    {t('appearanceDescription')}
                </p>
                <div className="flex items-center justify-between">
                    <label className="font-medium">{t('theme')}</label>
                    <select
                        value={config.theme}
                        onChange={(e) => handleThemeChange(e.target.value as 'glassy' | 'dark' | 'light')}
                        className="bg-gray-800 border-gray-600 text-white rounded-md px-3 py-2"
                    >
                        <option value="glassy">{t('glassy')}</option>
                        <option value="dark">{t('dark')}</option>
                        <option value="light">{t('light')}</option>
                    </select>
                </div>
                <div className="flex items-center justify-between">
                    <label className="font-medium">{t('language')}</label>
                    <select
                        value={config.interfaceLanguage}
                        onChange={(e) => handleLanguageChange(e.target.value as 'zh-CN' | 'en-US')}
                        className="bg-gray-800 border-gray-600 text-white rounded-md px-3 py-2"
                    >
                        <option value="zh-CN">{t('zh-CN')}</option>
                        <option value="en-US">{t('en-US')}</option>
                    </select>
                </div>
            </div>
        </div>
        <DialogFooter className="bg-gray-900">
          <Button variant="ghost" onClick={() => onClose(false)}>{t('cancel')}</Button>
          <Button onClick={handleSave} disabled={isLoading}>
            {isLoading ? t('saving') : t('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default SettingsDialog;