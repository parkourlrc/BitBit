import React, { useState } from 'react';
import ReactDOM from 'react-dom/client';
import SettingsDialog from './components/SettingsDialog';
import './index.css'; // Import global styles
import './lib/i18n'; // Import i18n configuration

const SettingsApp = () => {
  // The dialog is always open in this context.
  // The window will be closed instead of the dialog.
  const [isOpen, setIsOpen] = useState(true);

  return (
    // We need a basic structure and some styles for the backdrop
    <div className="bg-background/50 w-full h-full flex items-center justify-center">
       <SettingsDialog
        open={isOpen}
        onClose={() => {
          // Instead of closing the dialog, we ask the main process to close the window
          // Instead of closing the dialog, we ask the main process to close the window
          window.electronAPI.invoke('close-settings-window');
        }}
      />
    </div>
  );
};

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SettingsApp />
  </React.StrictMode>
);