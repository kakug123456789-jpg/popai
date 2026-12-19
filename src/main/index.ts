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
    // Clicking the desktop icon again opens the full ChatGPT-like workspace.
    windowManager?.showFull();
  });

  app.whenReady().then(async () => {
    const settingsManager = new SettingsManager();
    const credentialManager = new CredentialManager();
    const contextManager = new ContextManager();
    database = new PopAIDatabase();
    await database.init();

    windowManager = new AssistantWindowManager(settingsManager);
    shortcutManager = new GlobalShortcutManager();

    const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T | null> =>
      new Promise((resolve) => {
        const timer = setTimeout(() => resolve(null), ms);
        promise
          .then((val) => {
            clearTimeout(timer);
            resolve(val);
          })
          .catch(() => {
            clearTimeout(timer);
            resolve(null);
          });
      });

    const handleGlobalShortcut = async (): Promise<void> => {
      const settings = settingsManager.get();
      const win = windowManager?.getWindow();

      // If PopAI is currently visible and focused, toggle it hidden.
      if (win && win.isVisible() && win.isFocused()) {
        windowManager?.hide();
        return;
      }

      // Attempt selected-text capture BEFORE showing PopAI so the active app keeps focus,
      // but cap latency strictly so PopAI ALWAYS pops up immediately even with nothing selected.
      let capturedItem: Awaited<
        ReturnType<typeof contextManager.captureSelectionAsContext>
      >['contextItem'] = null;

    if (settings.autoCaptureSelection) {
      let cancelled = false;
      const capturePromise = contextManager.captureSelectionAsContext(
        settings.restoreClipboard,
        () => cancelled
      );
      const capture = await withTimeout(capturePromise, 750);
      if (!capture) {
        cancelled = true;
      } else if (capture.contextItem) {
        capturedItem = capture.contextItem;
      }
    }

      // Always pop up and focus the input bar — even when nothing was selected.
      const targetWin = windowManager?.showNearCursor(true);
      if (targetWin && capturedItem) {
        const send = (): void => {
          if (!targetWin.isDestroyed()) {
            targetWin.webContents.send(IPC_CHANNELS.CONTEXT_UPDATED, {
              items: [capturedItem]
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

    const primaryShortcut = settingsManager.get().shortcut;
    let shortcutStatus = shortcutManager.register(primaryShortcut, handleGlobalShortcut);
    if (!shortcutStatus.registered && primaryShortcut !== 'CommandOrControl+Alt+Space') {
      console.warn('[PopAI][Shortcut]', shortcutStatus.error);
      const fallback = shortcutManager.register('CommandOrControl+Alt+Space', handleGlobalShortcut);
      if (fallback.registered) {
        console.info('[PopAI][Shortcut] Registered fallback shortcut: CommandOrControl+Alt+Space');
        settingsManager.update({ shortcut: fallback.accelerator });
        shortcutStatus = fallback;
      }
    }
    if (!shortcutStatus.registered) {
      console.warn('[PopAI][Shortcut]', shortcutStatus.error);
    }

    // Apply login autostart ONLY for packaged builds so dev mode never launches bare electron.exe.
    if (app.isPackaged) {
      try {
        app.setLoginItemSettings({ openAtLogin: settingsManager.get().openAtLogin });
      } catch {
        // Ignore on unsupported environments.
      }
    }

    // Launch in full ChatGPT-like desktop mode when opened from the Desktop icon.
    // Global shortcut (Ctrl+Shift+Space) opens the compact floating pop-up anytime.
    windowManager.create('full');

    tray = setupTray({
      onShowFull: () => windowManager?.showFull(),
      onShowPopup: () => windowManager?.showNearCursor(true),
      onTogglePin: () => windowManager?.setPinned(!windowManager.getPinned()),
      getPinned: () => windowManager?.getPinned() ?? true,
      onQuit: () => {
        windowManager?.setQuitting(true);
        app.quit();
      }
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        windowManager?.create('full');
      } else {
        windowManager?.showFull();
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
