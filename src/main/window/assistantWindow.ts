import { app, BrowserWindow, screen, shell } from 'electron';
import { join } from 'path';
import { APP_NAME, WINDOW_LIMITS } from '@shared/constants/defaults';
import { IPC_CHANNELS } from '@shared/constants/ipc';
import type { SettingsManager } from '../settings/settingsManager';

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Pure helper to calculate PopAI floating window size & clamped screen position.
 * Exported separately so we can unit-test boundary math cleanly without Electron.
 */
export function computeFloatingBounds(
  workArea: Bounds,
  cursor: { x: number; y: number },
  widthRatio: number,
  heightRatio: number
): Bounds {
  const targetWidth = Math.round(
    clamp(
      workArea.width * widthRatio,
      WINDOW_LIMITS.MIN_WIDTH,
      Math.min(WINDOW_LIMITS.MAX_WIDTH, workArea.width - WINDOW_LIMITS.SCREEN_EDGE_MARGIN * 2)
    )
  );
  const targetHeight = Math.round(
    clamp(
      workArea.height * heightRatio,
      WINDOW_LIMITS.MIN_HEIGHT,
      Math.min(WINDOW_LIMITS.MAX_HEIGHT, workArea.height - WINDOW_LIMITS.SCREEN_EDGE_MARGIN * 2)
    )
  );

  // Open slightly below-right of the cursor when possible, clamped inside the display workArea.
  const offset = 16;
  const preferredX = cursor.x + offset;
  const preferredY = cursor.y + offset;

  const minX = workArea.x + WINDOW_LIMITS.SCREEN_EDGE_MARGIN;
  const maxX = workArea.x + workArea.width - targetWidth - WINDOW_LIMITS.SCREEN_EDGE_MARGIN;
  const minY = workArea.y + WINDOW_LIMITS.SCREEN_EDGE_MARGIN;
  const maxY = workArea.y + workArea.height - targetHeight - WINDOW_LIMITS.SCREEN_EDGE_MARGIN;

  return {
    width: targetWidth,
    height: targetHeight,
    x: Math.round(clamp(preferredX, minX, Math.max(minX, maxX))),
    y: Math.round(clamp(preferredY, minY, Math.max(minY, maxY)))
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export class AssistantWindowManager {
  private window: BrowserWindow | null = null;
  private isQuitting = false;

  constructor(private settingsManager: SettingsManager) {}

  setQuitting(value: boolean): void {
    this.isQuitting = value;
  }

  getWindow(): BrowserWindow | null {
    if (this.window && !this.window.isDestroyed()) {
      return this.window;
    }
    return null;
  }

  create(): BrowserWindow {
    if (this.window && !this.window.isDestroyed()) {
      return this.window;
    }

    const settings = this.settingsManager.get();
    const cursor = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursor);
    const bounds = computeFloatingBounds(
      display.workArea,
      cursor,
      settings.windowWidthRatio,
      settings.windowHeightRatio
    );

    const win = new BrowserWindow({
      title: APP_NAME,
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      minWidth: WINDOW_LIMITS.MIN_WIDTH,
      minHeight: WINDOW_LIMITS.MIN_HEIGHT,
      maxWidth: WINDOW_LIMITS.MAX_WIDTH,
      maxHeight: WINDOW_LIMITS.MAX_HEIGHT,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      resizable: true,
      minimizable: true,
      maximizable: false,
      fullscreenable: false,
      alwaysOnTop: settings.pinned,
      skipTaskbar: false,
      show: false,
      hasShadow: true,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: true
      }
    });

    if (settings.pinned) {
      win.setAlwaysOnTop(true, 'floating');
    }

    // Security: never allow external URLs to open inside the Electron window.
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('https://') || url.startsWith('http://')) {
        void shell.openExternal(url);
      }
      return { action: 'deny' };
    });

    win.webContents.on('will-navigate', (event, url) => {
      const current = win.webContents.getURL();
      if (url !== current) {
        event.preventDefault();
        if (url.startsWith('https://') || url.startsWith('http://')) {
          void shell.openExternal(url);
        }
      }
    });

    win.once('ready-to-show', () => {
      win.show();
      win.focus();
    });

    // Keep hiding on close unless the user explicitly quits from tray/menu.
    win.on('close', (event) => {
      if (!this.isQuitting) {
        event.preventDefault();
        win.hide();
      }
    });

    win.on('closed', () => {
      this.window = null;
    });

    if (process.env.ELECTRON_RENDERER_URL) {
      void win.loadURL(process.env.ELECTRON_RENDERER_URL);
    } else {
      void win.loadFile(join(__dirname, '../renderer/index.html'));
    }

    this.window = win;
    return win;
  }

  showNearCursor(reposition = true): BrowserWindow {
    const win = this.getWindow() ?? this.create();

    if (reposition) {
      const settings = this.settingsManager.get();
      const cursor = screen.getCursorScreenPoint();
      const display = screen.getDisplayNearestPoint(cursor);
      const currentBounds = win.getBounds();
      const computed = computeFloatingBounds(
        display.workArea,
        cursor,
        settings.windowWidthRatio,
        settings.windowHeightRatio
      );

      // Keep user's resized width/height if valid, only clamp position to current monitor.
      const width = clamp(
        currentBounds.width || computed.width,
        WINDOW_LIMITS.MIN_WIDTH,
        Math.min(WINDOW_LIMITS.MAX_WIDTH, display.workArea.width - WINDOW_LIMITS.SCREEN_EDGE_MARGIN * 2)
      );
      const height = clamp(
        currentBounds.height || computed.height,
        WINDOW_LIMITS.MIN_HEIGHT,
        Math.min(WINDOW_LIMITS.MAX_HEIGHT, display.workArea.height - WINDOW_LIMITS.SCREEN_EDGE_MARGIN * 2)
      );

      const minX = display.workArea.x + WINDOW_LIMITS.SCREEN_EDGE_MARGIN;
      const maxX = display.workArea.x + display.workArea.width - width - WINDOW_LIMITS.SCREEN_EDGE_MARGIN;
      const minY = display.workArea.y + WINDOW_LIMITS.SCREEN_EDGE_MARGIN;
      const maxY = display.workArea.y + display.workArea.height - height - WINDOW_LIMITS.SCREEN_EDGE_MARGIN;

      win.setBounds({
        x: Math.round(clamp(cursor.x + 16, minX, Math.max(minX, maxX))),
        y: Math.round(clamp(cursor.y + 16, minY, Math.max(minY, maxY))),
        width: Math.round(width),
        height: Math.round(height)
      });
    }

    if (win.isMinimized()) {
      win.restore();
    }
    win.show();
    win.moveTop();
    win.focus();
    app.focus({ steal: true });

    if (this.settingsManager.get().pinned) {
      win.setAlwaysOnTop(true, 'floating');
    } else {
      // Briefly elevate then drop so Windows always brings PopAI to the front even when unpinned.
      win.setAlwaysOnTop(true, 'floating');
      win.setAlwaysOnTop(false);
    }

    if (!win.webContents.isDestroyed()) {
      if (win.webContents.isLoading()) {
        win.webContents.once('did-finish-load', () => {
          if (!win.isDestroyed()) {
            win.webContents.send(IPC_CHANNELS.WINDOW_SHOWN);
          }
        });
      } else {
        win.webContents.send(IPC_CHANNELS.WINDOW_SHOWN);
      }
    }

    return win;
  }

  hide(): void {
    const win = this.getWindow();
    if (win) {
      win.hide();
    }
  }

  minimize(): void {
    const win = this.getWindow();
    if (win) {
      win.minimize();
    }
  }

  setPinned(pinned: boolean): boolean {
    this.settingsManager.update({ pinned });
    const win = this.getWindow();
    if (win) {
      win.setAlwaysOnTop(pinned, pinned ? 'floating' : 'normal');
      win.webContents.send(IPC_CHANNELS.WINDOW_PINNED_CHANGED, pinned);
    }
    return pinned;
  }

  getPinned(): boolean {
    const win = this.getWindow();
    if (win) {
      return win.isAlwaysOnTop();
    }
    return this.settingsManager.get().pinned;
  }

  resetBounds(): void {
    const win = this.getWindow();
    if (!win) return;

    const settings = this.settingsManager.get();
    const cursor = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursor);
    const bounds = computeFloatingBounds(
      display.workArea,
      cursor,
      settings.windowWidthRatio,
      settings.windowHeightRatio
    );
    win.setBounds(bounds);
  }
}
