import { Menu, Tray, nativeImage } from 'electron';
import { APP_NAME } from '@shared/constants/defaults';
import { resolveAppIconPath } from './window/assistantWindow';

function createTrayIcon(): Electron.NativeImage {
  const iconPath = resolveAppIconPath();
  if (iconPath) {
    const loaded = nativeImage.createFromPath(iconPath);
    if (!loaded.isEmpty()) {
      return loaded.resize({ width: 16, height: 16 });
    }
  }

  // Fallback programmatic icon if icon.png is unavailable.
  const size = 16;
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const cx = x - 7.5;
      const cy = y - 7.5;
      const dist = Math.sqrt(cx * cx + cy * cy);
      if (dist <= 6.8) {
        const inner = Math.abs(cx) + Math.abs(cy) <= 3.1;
        if (inner) {
          buf[idx] = 255;
          buf[idx + 1] = 255;
          buf[idx + 2] = 255;
          buf[idx + 3] = 255;
        } else {
          buf[idx] = 241;
          buf[idx + 1] = 102;
          buf[idx + 2] = 99;
          buf[idx + 3] = 255;
        }
      } else {
        buf[idx + 3] = 0;
      }
    }
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

export interface TrayCallbacks {
  onShowFull: () => void;
  onShowPopup: () => void;
  onTogglePin: () => void;
  getPinned: () => boolean;
  onQuit: () => void;
}

export function setupTray(callbacks: TrayCallbacks): Tray {
  const tray = new Tray(createTrayIcon());
  tray.setToolTip(`${APP_NAME} — Your AI. Everywhere. Instantly.`);

  const rebuildMenu = (): void => {
    const pinned = callbacks.getPinned();
    const menu = Menu.buildFromTemplate([
      { label: `Open ${APP_NAME} (Full App)`, click: () => callbacks.onShowFull() },
      { label: 'Quick Pop-Up (Ctrl+Shift+Space)', click: () => callbacks.onShowPopup() },
      { type: 'separator' },
      {
        label: pinned ? 'Unpin Pop-Up from Top' : 'Pin Pop-Up on Top',
        click: () => {
          callbacks.onTogglePin();
          rebuildMenu();
        }
      },
      { type: 'separator' },
      { label: `Quit ${APP_NAME}`, click: () => callbacks.onQuit() }
    ]);
    tray.setContextMenu(menu);
  };

  tray.on('click', () => {
    callbacks.onShowFull();
  });

  rebuildMenu();
  return tray;
}
