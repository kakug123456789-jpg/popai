import { globalShortcut } from 'electron';
import type { ShortcutStatus } from '@shared/types';

export class GlobalShortcutManager {
  private currentAccelerator: string | null = null;
  private lastTriggeredAt = 0;
  private isHandling = false;
  private lastStatus: ShortcutStatus = {
    accelerator: '',
    registered: false
  };

  constructor(private readonly debounceMs = 350) {}

  register(accelerator: string, onTrigger: () => Promise<void> | void): ShortcutStatus {
    const trimmed = accelerator.trim();
    if (!trimmed) {
      return {
        accelerator: '',
        registered: false,
        error: 'Shortcut cannot be empty.'
      };
    }

    // Unregister previous shortcut cleanly before registering the new one.
    if (this.currentAccelerator) {
      try {
        globalShortcut.unregister(this.currentAccelerator);
      } catch {
        // Ignore if already unregistered.
      }
      this.currentAccelerator = null;
    }

    try {
      const ok = globalShortcut.register(trimmed, () => {
        const now = Date.now();
        if (this.isHandling || now - this.lastTriggeredAt < this.debounceMs) {
          return;
        }
        this.lastTriggeredAt = now;
        this.isHandling = true;
        Promise.resolve(onTrigger())
          .catch((error) => {
            console.error('[PopAI][Shortcut] Handler error:', error);
          })
          .finally(() => {
            this.isHandling = false;
          });
      });

      if (!ok) {
        this.lastStatus = {
          accelerator: trimmed,
          registered: false,
          error: `Could not register "${trimmed}". Another app may already be using this shortcut.`
        };
        return this.lastStatus;
      }

      this.currentAccelerator = trimmed;
      this.lastStatus = {
        accelerator: trimmed,
        registered: true
      };
      return this.lastStatus;
    } catch (error) {
      this.lastStatus = {
        accelerator: trimmed,
        registered: false,
        error: error instanceof Error ? error.message : 'Invalid keyboard shortcut.'
      };
      return this.lastStatus;
    }
  }

  getStatus(): ShortcutStatus {
    return { ...this.lastStatus };
  }

  unregisterAll(): void {
    try {
      globalShortcut.unregisterAll();
    } catch {
      // Ignore cleanup errors on exit.
    }
    this.currentAccelerator = null;
  }
}
