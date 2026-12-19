import { BrowserWindow, desktopCapturer, screen } from 'electron';
import { randomUUID } from 'crypto';
import { join } from 'path';
import type { CaptureSourceInfo, ContextItem } from '@shared/types';
import { IPC_CHANNELS } from '@shared/constants/ipc';

/**
 * ScreenshotManager handles ONLY user-initiated captures.
 * PopAI never captures or monitors the screen in the background.
 */
export class ScreenshotManager {
  private regionWindow: BrowserWindow | null = null;
  private pendingRegionResolve: ((item: ContextItem | null) => void) | null = null;
  private regionScreenshotDataUrl: string | null = null;

  async listSources(): Promise<CaptureSourceInfo[]> {
    const sources = await desktopCapturer.getSources({
      types: ['screen', 'window'],
      thumbnailSize: { width: 320, height: 180 },
      fetchWindowIcons: false
    });

    return sources
      .filter((s) => s.name && s.name !== 'PopAI')
      .map((source) => ({
        id: source.id,
        name: source.name,
        thumbnailDataUrl: source.thumbnail.toDataURL(),
        type: source.id.startsWith('screen:') ? 'screen' : 'window'
      }));
  }

  async captureScreen(hideWindow?: () => void, restoreWindow?: () => void): Promise<ContextItem | null> {
    try {
      hideWindow?.();
      await delay(140);

      const cursor = screen.getCursorScreenPoint();
      const display = screen.getDisplayNearestPoint(cursor);
      const scaleFactor = display.scaleFactor || 1;

      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: {
          width: Math.round(display.size.width * scaleFactor),
          height: Math.round(display.size.height * scaleFactor)
        }
      });

      if (sources.length === 0) {
        return null;
      }

      const match =
        sources.find((s) => s.display_id === String(display.id)) ?? sources[0];
      const dataUrl = match.thumbnail.toDataURL();

      return {
        id: randomUUID(),
        type: 'screenshot-full',
        label: `Screen (${match.name})`,
        imageDataUrl: dataUrl,
        capturedAt: Date.now()
      };
    } catch (error) {
      console.error('[PopAI][Screenshot] Screen capture failed:', error);
      return null;
    } finally {
      restoreWindow?.();
    }
  }

  async captureWindow(
    sourceId: string,
    name: string,
    hideWindow?: () => void,
    restoreWindow?: () => void
  ): Promise<ContextItem | null> {
    try {
      hideWindow?.();
      await delay(140);

      const sources = await desktopCapturer.getSources({
        types: ['window', 'screen'],
        thumbnailSize: { width: 1600, height: 1000 }
      });

      const match = sources.find((s) => s.id === sourceId);
      if (!match) {
        return null;
      }

      return {
        id: randomUUID(),
        type: 'screenshot-window',
        label: name || match.name,
        sourceApp: name || match.name,
        imageDataUrl: match.thumbnail.toDataURL(),
        capturedAt: Date.now()
      };
    } catch (error) {
      console.error('[PopAI][Screenshot] Window capture failed:', error);
      return null;
    } finally {
      restoreWindow?.();
    }
  }

  async captureRegion(
    hideWindow?: () => void,
    restoreWindow?: () => void
  ): Promise<ContextItem | null> {
    if (this.regionWindow && !this.regionWindow.isDestroyed()) {
      this.regionWindow.close();
    }

    hideWindow?.();
    await delay(160);

    let screenshotDataUrl = '';
    let display: Electron.Display;
    try {
      const cursor = screen.getCursorScreenPoint();
      display = screen.getDisplayNearestPoint(cursor);
      const scaleFactor = display.scaleFactor || 1;

      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: {
          width: Math.round(display.size.width * scaleFactor),
          height: Math.round(display.size.height * scaleFactor)
        }
      });

      if (sources.length === 0) {
        restoreWindow?.();
        return null;
      }

      const match = sources.find((s) => s.display_id === String(display.id)) ?? sources[0];
      screenshotDataUrl = match.thumbnail.toDataURL();
      this.regionScreenshotDataUrl = screenshotDataUrl;
    } catch (error) {
      console.error('[PopAI][Screenshot] Region capture failed:', error);
      restoreWindow?.();
      return null;
    }

    return new Promise<ContextItem | null>((resolve) => {
      this.pendingRegionResolve = (item) => {
        this.regionScreenshotDataUrl = null;
        this.pendingRegionResolve = null;
        this.closeRegionOverlay();
        restoreWindow?.();
        resolve(item);
      };

      const overlay = new BrowserWindow({
        x: display.bounds.x,
        y: display.bounds.y,
        width: display.bounds.width,
        height: display.bounds.height,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        skipTaskbar: true,
        resizable: false,
        movable: false,
        fullscreenable: false,
        hasShadow: false,
        webPreferences: {
          preload: join(__dirname, '../preload/index.js'),
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true
        }
      });

      overlay.setAlwaysOnTop(true, 'screen-saver');
      overlay.on('closed', () => {
        this.regionWindow = null;
        if (this.pendingRegionResolve) {
          const done = this.pendingRegionResolve;
          this.pendingRegionResolve = null;
          restoreWindow?.();
          done(null);
        }
      });

      // Keep data:text/html tiny (no 2MB URL limit on 4K displays!) and inject the
      // screenshot directly in memory once the overlay shell loads — zero temp files on disk.
      const html = buildRegionOverlayHtml(IPC_CHANNELS.CONTEXT_CAPTURE_REGION_COMPLETE);
      overlay.webContents.once('did-finish-load', () => {
        if (!overlay.isDestroyed() && screenshotDataUrl) {
          void overlay.webContents.executeJavaScript(
            `window.__setPopAIBackground && window.__setPopAIBackground(${JSON.stringify(screenshotDataUrl)});`
          );
        }
      });
      void overlay.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
      this.regionWindow = overlay;
    });
  }

  completeRegion(croppedDataUrl: string): void {
    if (!this.pendingRegionResolve) return;
    const item: ContextItem = {
      id: randomUUID(),
      type: 'screenshot-region',
      label: 'Selected screen region',
      imageDataUrl: croppedDataUrl,
      capturedAt: Date.now()
    };
    this.pendingRegionResolve(item);
  }

  cancelRegion(): void {
    if (!this.pendingRegionResolve) return;
    this.pendingRegionResolve(null);
  }

  private closeRegionOverlay(): void {
    if (this.regionWindow && !this.regionWindow.isDestroyed()) {
      const win = this.regionWindow;
      this.regionWindow = null;
      win.close();
    }
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildRegionOverlayHtml(_channel: string): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; user-select: none; }
  html, body {
    margin: 0; padding: 0; width: 100%; height: 100%;
    overflow: hidden; cursor: crosshair; background: #000;
  }
  #bg {
    position: fixed; inset: 0; width: 100%; height: 100%;
    object-fit: cover; opacity: 0.72; pointer-events: none;
  }
  #shade {
    position: fixed; inset: 0; background: rgba(8, 10, 16, 0.35); pointer-events: none;
  }
  #hint {
    position: fixed; top: 20px; left: 50%; transform: translateX(-50%);
    background: rgba(15, 23, 42, 0.9); color: #e2e8f0;
    padding: 8px 16px; border-radius: 999px; font-family: system-ui, sans-serif;
    font-size: 13px; border: 1px solid rgba(148, 163, 184, 0.35);
    pointer-events: none; box-shadow: 0 8px 24px rgba(0,0,0,0.45);
  }
  #sel {
    position: fixed; border: 2px solid #38bdf8; background: rgba(56, 189, 248, 0.14);
    display: none; pointer-events: none; border-radius: 4px;
  }
</style>
</head>
<body>
  <img id="bg" />
  <div id="shade"></div>
  <div id="hint">Drag to select a region • Press Esc to cancel</div>
  <div id="sel"></div>
  <script>
    let bgDataUrl = '';
    const img = document.getElementById('bg');
    window.__setPopAIBackground = (url) => {
      bgDataUrl = url;
      img.src = url;
    };
    const sel = document.getElementById('sel');
    let startX = 0, startY = 0, dragging = false;

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        window.popai?.cancelRegionCapture?.();
      }
    });

    window.addEventListener('mousedown', (e) => {
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      sel.style.display = 'block';
      sel.style.left = startX + 'px';
      sel.style.top = startY + 'px';
      sel.style.width = '0px';
      sel.style.height = '0px';
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const x = Math.min(startX, e.clientX);
      const y = Math.min(startY, e.clientY);
      const w = Math.abs(e.clientX - startX);
      const h = Math.abs(e.clientY - startY);
      sel.style.left = x + 'px';
      sel.style.top = y + 'px';
      sel.style.width = w + 'px';
      sel.style.height = h + 'px';
    });

    window.addEventListener('mouseup', (e) => {
      if (!dragging) return;
      dragging = false;
      const x = Math.min(startX, e.clientX);
      const y = Math.min(startY, e.clientY);
      const w = Math.abs(e.clientX - startX);
      const h = Math.abs(e.clientY - startY);
      if (w < 12 || h < 12 || !bgDataUrl) {
        window.popai?.cancelRegionCapture?.();
        return;
      }
      const sourceImg = new Image();
      sourceImg.onload = () => {
        const scaleX = sourceImg.naturalWidth / window.innerWidth;
        const scaleY = sourceImg.naturalHeight / window.innerHeight;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scaleX));
        canvas.height = Math.max(1, Math.round(h * scaleY));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(
          sourceImg,
          Math.round(x * scaleX),
          Math.round(y * scaleY),
          canvas.width,
          canvas.height,
          0,
          0,
          canvas.width,
          canvas.height
        );
        const cropped = canvas.toDataURL('image/png');
        window.popai?.completeRegionCapture?.(cropped);
      };
      sourceImg.src = bgDataUrl;
    });
  </script>
</body>
</html>`;
}
