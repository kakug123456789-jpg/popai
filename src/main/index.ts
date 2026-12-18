import { app, BrowserWindow, Tray } from 'electron';
import { APP_NAME } from '@shared/constants/defaults';
import { IPC_CHANNELS } from '@shared/constants/ipc';
import { ContextManager } from './context/contextManager';
import { PopAIDatabase } from './database/database';
import { registerIpcHandlers } from './ipc/handlers';
import { CredentialManager } from './security/credentialManager';
import { SettingsManager } from './settings/settingsManager';
import { GlobalShortcutManager } from './shortcuts/globalShortcuts';
import { setupTray } from './tray';
import { AssistantWindowManager } from './window/assistantWindow';

let tray: Tray | null = null;
let database: PopAIDatabase | null = null;
let windowManager: AssistantWindowManager | null = null;
let shortcutManager: GlobalShortcutManager | null = null;

app.setName(APP_NAME);

// Prevent multiple PopAI instances from fighting over the same global shortcut.
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    windowManager?.showNearCursor(false);
  });

  app.whenReady().then(async () => {
    const settingsManager = new SettingsManager();
    const credentialManager = new CredentialManager();
    const contextManager = new ContextManager();
    database = new PopAIDatabase();
    await database.init();

    windowManager = new AssistantWindowManager(settingsManager);
    shortcutManager = new GlobalShortcutManager();

    const handleGlobalShortcut = async (): Promise<void> => {
      const settings = settingsManager.get();
      const win = windowManager?.getWindow();

      // If PopAI is currently visible and focused, toggle it hidden.
      if (win && win.isVisible() && win.isFocused()) {
        windowManager?.hide();
        return;
      }

      // Otherwise attempt selected-text capture BEFORE showing PopAI (keeps source app focused).
      let capturedItems = [] as Awaited<ReturnType<typeof contextManager.captureSelectionAsContext>>['contextItem'][];
      let notice: string | undefined;

      if (settings.autoCaptureSelection) {
        const { result, contextItem } = await contextManager.captureSelectionAsContext(
          settings.restoreClipboard
        );
        if (contextItem) {
          capturedItems = [contextItem];
        } else if (result.message) {
          notice = result.message;
        }
      }

      const targetWin = windowManager?.showNearCursor(true);
      const validItems = capturedItems.filter((item): item is NonNullable<typeof item> => Boolean(item));
      if (targetWin && (validItems.length > 0 || notice)) {
        const send = (): void => {
          if (!targetWin.isDestroyed()) {
            targetWin.webContents.send(IPC_CHANNELS.CONTEXT_UPDATED, {
              items: validItems,
              notice
            });
          }
        };
        if (targetWin.webContents.isLoading()) {
          targetWin.webContents.once('did-finish-load', send);
        } else {
          send();
        }
      }
    };

    registerIpcHandlers({
      windowManager,
      shortcutManager,
      contextManager,
      credentialManager,
      settingsManager,
      database,
      onShortcutTrigger: handleGlobalShortcut
    });

    const shortcutStatus = shortcutManager.register(
      settingsManager.get().shortcut,
      handleGlobalShortcut
    );
    if (!shortcutStatus.registered) {
      console.warn('[PopAI][Shortcut]', shortcutStatus.error);
    }

    windowManager.create();

    tray = setupTray({
      onShow: () => windowManager?.showNearCursor(true),
      onTogglePin: () => windowManager?.setPinned(!windowManager.getPinned()),
      getPinned: () => windowManager?.getPinned() ?? true,
      onQuit: () => {
        windowManager?.setQuitting(true);
        app.quit();
      }
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        windowManager?.create();
      } else {
        windowManager?.showNearCursor(false);
      }
    });
  });

  app.on('before-quit', () => {
    windowManager?.setQuitting(true);
    shortcutManager?.unregisterAll();
    database?.close();
    if (tray) {
      tray.destroy();
      tray = null;
    }
  });

  app.on('window-all-closed', () => {
    // Keep PopAI alive in the system tray on Windows/Linux so the global shortcut always works.
    if (process.platform === 'darwin') {
      // macOS standard behavior.
    }
  });
}
