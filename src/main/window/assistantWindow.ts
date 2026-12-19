import { app, BrowserWindow, nativeImage, screen, shell } from 'electron';
import { existsSync } from 'fs';
import { join } from 'path';
import { APP_NAME, WINDOW_LIMITS } from '@shared/constants/defaults';
import { IPC_CHANNELS } from '@shared/constants/ipc';
import type { ViewMode } from '@shared/types';
import type { SettingsManager } from '../settings/settingsManager';

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function resolveAppIconPath(): string | undefined {
  const candidates = [
    join(process.resourcesPath ?? '', 'icon.png'),
    join(app.getAppPath(), 'build', 'icon.png'),
    join(process.cwd(), 'build', 'icon.png'),
    join(__dirname, '../../build/icon.png')
  ];
  return candidates.find((p) => p && existsSync(p));
}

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

export function computeFullBounds(workArea: Bounds): Bounds {
  const width = Math.round(clamp(Math.min(workArea.width * 0.82, 1220), 860, workArea.width - 24));
  const height = Math.round(clamp(Math.min(workArea.height * 0.86, 800), 580, workArea.height - 24));
  return {
    width,
    height,
    x: Math.round(workArea.x + (workArea.width - width) / 2),
    y: Math.round(workArea.y + (workArea.height - height) / 2)
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export class AssistantWindowManager {
  private window: BrowserWindow | null = null;
  private isQuitting = false;
  private mode: ViewMode = 'full';
  private savedPopupBounds: Bounds | null = null;
  private savedFullBounds: Bounds | null = null;

  constructor(private settingsManager: SettingsManager) {}

  setQuitting(value: boolean): void {
    this.isQuitting = value;
  }

  getMode(): ViewMode {
    return this.mode;
  }

  getWindow(): BrowserWindow | null {
    if (this.window && !this.window.isDestroyed()) {
      return this.window;
    }
    return null;
  }

  create(initialMode: ViewMode = 'full'): BrowserWindow {
    if (this.window && !this.window.isDestroyed()) {
      return this.window;
    }

    this.mode = initialMode;
    const settings = this.settingsManager.get();
    const cursor = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursor);
    const bounds =
      initialMode === 'full'
        ? computeFullBounds(display.workArea)
        : computeFloatingBounds(
            display.workArea,
            cursor,
            settings.windowWidthRatio,
            settings.windowHeightRatio
          );

    const iconPath = resolveAppIconPath();
    const icon = iconPath ? nativeImage.createFromPath(iconPath) : undefined;

    const win = new BrowserWindow({
      title: APP_NAME,
      icon,
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      minWidth: initialMode === 'full' ? 760 : WINDOW_LIMITS.MIN_WIDTH,
      minHeight: initialMode === 'full' ? 500 : WINDOW_LIMITS.MIN_HEIGHT,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      resizable: true,
      minimizable: true,
      maximizable: true,
      fullscreenable: false,
      alwaysOnTop: initialMode === 'popup' ? settings.pinned : false,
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

    if (initialMode === 'popup' && settings.pinned) {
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
      win.webContents.send(IPC_CHANNELS.WINDOW_MODE_CHANGED, this.mode);
      win.show();
      win.focus();
      win.webContents.send(IPC_CHANNELS.WINDOW_SHOWN);
    });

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

  setMode(nextMode: ViewMode, reposition = true): ViewMode {
    const win = this.getWindow();
    if (!win) {
      this.create(nextMode);
      return nextMode;
    }

    // Remember current geometry per mode so switching back & forth feels effortless.
    if (win.isVisible()) {
      const current = win.getBounds();
      if (this.mode === 'full') {
        if (!win.isMaximized()) this.savedFullBounds = current;
      } else {
        this.savedPopupBounds = current;
      }
    }

    const modeChanged = this.mode !== nextMode;
    this.mode = nextMode;

    if (nextMode === 'full') {
      win.setAlwaysOnTop(false);
      win.setMinimumSize(760, 500);
      win.setMaximumSize(0, 0);
      if (reposition || modeChanged) {
        const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
        const target = this.savedFullBounds ?? computeFullBounds(display.workArea);
        win.setBounds(target);
      }
    } else {
      if (win.isMaximized()) {
        win.unmaximize();
      }
      win.setMinimumSize(WINDOW_LIMITS.MIN_WIDTH, WINDOW_LIMITS.MIN_HEIGHT);
      win.setMaximumSize(WINDOW_LIMITS.MAX_WIDTH, WINDOW_LIMITS.MAX_HEIGHT);
      const settings = this.settingsManager.get();
      if (reposition || modeChanged) {
        const cursor = screen.getCursorScreenPoint();
        const display = screen.getDisplayNearestPoint(cursor);
        const base =
          this.savedPopupBounds ??
          computeFloatingBounds(
            display.workArea,
            cursor,
            settings.windowWidthRatio,
            settings.windowHeightRatio
          );
        const width = clamp(
          base.width,
          WINDOW_LIMITS.MIN_WIDTH,
          Math.min(WINDOW_LIMITS.MAX_WIDTH, display.workArea.width - WINDOW_LIMITS.SCREEN_EDGE_MARGIN * 2)
        );
        const height = clamp(
          base.height,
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
      win.setAlwaysOnTop(settings.pinned, settings.pinned ? 'floating' : 'normal');
    }

    if (!win.webContents.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.WINDOW_MODE_CHANGED, nextMode);
    }

    return nextMode;
  }

  showFull(): BrowserWindow {
    const win = this.getWindow() ?? this.create('full');
    this.setMode('full', this.mode !== 'full');
    this.bringToFront(win, false);
    return win;
  }

  showNearCursor(reposition = true): BrowserWindow {
    const win = this.getWindow() ?? this.create('popup');
    if (this.mode !== 'popup') {
      this.setMode('popup', reposition);
    } else if (reposition) {
      this.setMode('popup', true);
    }
    this.bringToFront(win, this.settingsManager.get().pinned);
    return win;
  }

  private bringToFront(win: BrowserWindow, keepPinned: boolean): void {
    if (win.isMinimized()) {
      win.restore();
    }
    win.show();
    win.moveTop();
    win.focus();
    app.focus({ steal: true });

    if (keepPinned) {
      win.setAlwaysOnTop(true, 'floating');
    } else if (this.mode === 'popup') {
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
    if (win && this.mode === 'popup') {
      win.setAlwaysOnTop(pinned, pinned ? 'floating' : 'normal');
    }
    if (win && !win.webContents.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.WINDOW_PINNED_CHANGED, pinned);
    }
    return pinned;
  }

  getPinned(): boolean {
    return this.settingsManager.get().pinned;
  }

  resetBounds(): void {
    const win = this.getWindow();
    if (!win) return;

    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    if (this.mode === 'full') {
      this.savedFullBounds = null;
      win.setBounds(computeFullBounds(display.workArea));
    } else {
      this.savedPopupBounds = null;
      const settings = this.settingsManager.get();
      const cursor = screen.getCursorScreenPoint();
      win.setBounds(
        computeFloatingBounds(
          display.workArea,
          cursor,
          settings.windowWidthRatio,
          settings.windowHeightRatio
        )
      );
    }
  }
}
