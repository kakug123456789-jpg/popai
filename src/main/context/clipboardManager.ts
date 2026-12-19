import { clipboard } from 'electron';
import { execFile } from 'child_process';
import { randomUUID } from 'crypto';
import type { SelectionCaptureResult } from '@shared/types';

/**
 * ClipboardManager safely snapshots and restores clipboard contents while attempting
 * to retrieve currently selected text from the previously focused OS window.
 *
 * Uses Electron 45+'s async W3C-style ClipboardItem API so all clipboard formats
 * (text, HTML, images, custom MIME types) are preserved atomically.
 *
 * How Windows selection capture works:
 *   1. Snapshot the user's current clipboard via clipboard.read().
 *   2. Put a unique sentinel string on the clipboard to detect real copy changes.
 *   3. Release Shift/Alt/Space if held and send Ctrl+C to the active window via Win32 keybd_event.
 *   4. Poll briefly for the clipboard text to change away from our sentinel.
 *   5. Always restore the user's original clipboard in a finally block.
 */
export class ClipboardManager {
  async snapshot(): Promise<Electron.ClipboardItem[]> {
    try {
      return await clipboard.read();
    } catch (error) {
      console.warn('[PopAI][Clipboard] Failed to snapshot clipboard:', error);
      return [];
    }
  }

  async restore(items: Electron.ClipboardItem[]): Promise<void> {
    try {
      clipboard.clear();
      if (items.length > 0) {
        await clipboard.write(items);
      }
    } catch (error) {
      console.error('[PopAI][Clipboard] Failed to restore clipboard:', error);
    }
  }

  async readText(): Promise<string> {
    return clipboard.readText();
  }

  async writeText(text: string): Promise<void> {
    await clipboard.writeText(text);
  }

  async captureSelectedText(
    restoreClipboard = true,
    isCancelled?: () => boolean
  ): Promise<SelectionCaptureResult> {
    if (process.platform !== 'win32') {
      return {
        success: false,
        text: '',
        source: 'none',
        clipboardRestored: true,
        message: 'Automatic selection capture is currently tuned for Windows. Paste or enter context manually.'
      };
    }

    const previous = await this.snapshot();
    if (isCancelled?.()) {
      return {
        success: false,
        text: '',
        source: 'none',
        clipboardRestored: true
      };
    }

    const sentinel = `__POPAI_SENTINEL_${randomUUID()}__`;
    let sentinelWritten = false;

    try {
      await clipboard.writeText(sentinel);
      sentinelWritten = true;

      if (isCancelled?.()) {
        return {
          success: false,
          text: '',
          source: 'none',
          clipboardRestored: true
        };
      }

      await sendWindowsCopyShortcut();

      // Poll up to 220ms for target app to populate the clipboard so empty
      // shortcut presses pop PopAI up quickly instead of stalling.
      const copied = await waitForClipboardChange(sentinel, 220, 20, isCancelled);

      if (copied && copied !== sentinel && copied.trim().length > 0) {
        return {
          success: true,
          text: copied,
          source: 'selection',
          clipboardRestored: restoreClipboard
        };
      }

      return {
        success: false,
        text: '',
        source: 'none',
        clipboardRestored: restoreClipboard,
        message: 'No selected text detected. Highlight text before pressing the shortcut, or paste context below.'
      };
    } catch (error) {
      console.warn('[PopAI][Clipboard] Selection capture failed:', error);
      return {
        success: false,
        text: '',
        source: 'none',
        clipboardRestored: restoreClipboard,
        message: 'Could not read selection from the active app. You can paste or attach context manually.'
      };
    } finally {
      if (sentinelWritten) {
        if (restoreClipboard) {
          await delay(40);
          // Avoid overwriting anything the user copied *after* capture was cancelled.
          const current = await clipboard.readText().catch(() => '');
          if (!isCancelled?.() || current === sentinel) {
            await this.restore(previous);
          }
        } else if ((await clipboard.readText().catch(() => '')) === sentinel) {
          await this.restore(previous);
        }
      }
    }
  }
}

async function waitForClipboardChange(
  sentinel: string,
  timeoutMs: number,
  intervalMs: number,
  isCancelled?: () => boolean
): Promise<string> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (isCancelled?.()) {
      return sentinel;
    }
    const current = await clipboard.readText();
    if (current !== sentinel) {
      return current;
    }
    await delay(intervalMs);
  }
  return clipboard.readText();
}

function sendWindowsCopyShortcut(): Promise<void> {
  // Explicitly release Shift (0x10), Alt (0x12), and Space (0x20) before pressing Ctrl+C
  // so Ctrl+Shift+Space doesn't accidentally trigger Ctrl+Shift+C (DevTools) in browsers!
  const psScript = [
    `$sig = '[DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);'`,
    'Add-Type -MemberDefinition $sig -Name PopAIKey -Namespace Win32 -ErrorAction SilentlyContinue | Out-Null',
    '$KEYUP = 0x0002',
    '[Win32.PopAIKey]::keybd_event(0x20, 0, $KEYUP, [UIntPtr]::Zero)',
    '[Win32.PopAIKey]::keybd_event(0x10, 0, $KEYUP, [UIntPtr]::Zero)',
    '[Win32.PopAIKey]::keybd_event(0x12, 0, $KEYUP, [UIntPtr]::Zero)',
    'Start-Sleep -Milliseconds 35',
    '[Win32.PopAIKey]::keybd_event(0x11, 0, 0, [UIntPtr]::Zero)',
    '[Win32.PopAIKey]::keybd_event(0x43, 0, 0, [UIntPtr]::Zero)',
    'Start-Sleep -Milliseconds 25',
    '[Win32.PopAIKey]::keybd_event(0x43, 0, $KEYUP, [UIntPtr]::Zero)',
    '[Win32.PopAIKey]::keybd_event(0x11, 0, $KEYUP, [UIntPtr]::Zero)'
  ].join('; ');

  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', psScript],
      { timeout: 900, windowsHide: true },
      (error) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      }
    );
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
