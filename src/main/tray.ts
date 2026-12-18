import { Menu, Tray, nativeImage } from 'electron';
import { APP_NAME } from '@shared/constants/defaults';

/**
 * Generates a crisp 16x16 indigo-blue PopAI PNG tray icon from raw RGBA bytes
 * so we don't depend on external icon binaries while developing.
 */
function createTrayIcon(): Electron.NativeImage {
  const size = 16;
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const cx = x - 7.5;
      const cy = y - 7.5;
      const dist = Math.sqrt(cx * cx + cy * cy);
      if (dist <= 6.8) {
        // Sparkle diamond inside badge
        const inner = Math.abs(cx) + Math.abs(cy) <= 3.1;
        if (inner) {
          buf[idx] = 255;
          buf[idx + 1] = 255;
          buf[idx + 2] = 255;
          buf[idx + 3] = 255;
        } else {
          // BGRA order on Windows nativeImage bitmap
          buf[idx] = 241; // B
          buf[idx + 1] = 102; // G
          buf[idx + 2] = 99; // R (#6366f1 indigo)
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
  onShow: () => void;
  onTogglePin: () => void;
  getPinned: () => boolean;
  onQuit: () => void;
}

export function setupTray(callbacks: TrayCallbacks): Tray {
  const tray = new Tray(createTrayIcon());
  tray.setToolTip(APP_NAME);

  const rebuildMenu = (): void => {
    const pinned = callbacks.getPinned();
    const menu = Menu.buildFromTemplate([
      { label: `Open ${APP_NAME}`, click: () => callbacks.onShow() },
      {
        label: pinned ? 'Unpin from Top' : 'Pin on Top',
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
    callbacks.onShow();
  });

  rebuildMenu();
  return tray;
}
