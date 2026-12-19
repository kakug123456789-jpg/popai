import { randomUUID } from 'crypto';
import { MAX_CONTEXT_TEXT_LENGTH } from '@shared/constants/defaults';
import type { CaptureSourceInfo, ContextItem, OcrResult, SelectionCaptureResult } from '@shared/types';
import { ClipboardManager } from './clipboardManager';
import { ScreenshotManager } from './screenshotManager';
import { OcrManager } from './ocrManager';

export function truncateContextText(text: string, maxLength = MAX_CONTEXT_TEXT_LENGTH): {
  text: string;
  truncated: boolean;
} {
  if (text.length <= maxLength) {
    return { text, truncated: false };
  }
  return {
    text: `${text.slice(0, maxLength)}\n\n[Truncated to ${maxLength} characters to stay within token limits]`,
    truncated: true
  };
}

/**
 * ContextManager coordinates all context acquisition sources behind one modular interface.
 * Each extractor (selection, clipboard, screenshots, OCR) can be replaced independently.
 */
export class ContextManager {
  constructor(
    public readonly clipboard = new ClipboardManager(),
    public readonly screenshots = new ScreenshotManager(),
    public readonly ocr = new OcrManager()
  ) {}

  async captureSelectionAsContext(
    restoreClipboard = true,
    isCancelled?: () => boolean
  ): Promise<{
    result: SelectionCaptureResult;
    contextItem: ContextItem | null;
  }> {
    const result = await this.clipboard.captureSelectedText(restoreClipboard, isCancelled);
    if (!result.success || !result.text.trim()) {
      return { result, contextItem: null };
    }

    const { text, truncated } = truncateContextText(result.text.trim());
    const contextItem: ContextItem = {
      id: randomUUID(),
      type: 'selection',
      label: 'Selected text',
      text,
      capturedAt: Date.now(),
      note: truncated ? 'Truncated for token efficiency' : undefined
    };

    return { result, contextItem };
  }

  async listCaptureSources(): Promise<CaptureSourceInfo[]> {
    return this.screenshots.listSources();
  }

  async captureScreen(hide?: () => void, restore?: () => void): Promise<ContextItem | null> {
    return this.screenshots.captureScreen(hide, restore);
  }

  async captureWindow(
    sourceId: string,
    name: string,
    hide?: () => void,
    restore?: () => void
  ): Promise<ContextItem | null> {
    return this.screenshots.captureWindow(sourceId, name, hide, restore);
  }

  async captureRegion(hide?: () => void, restore?: () => void): Promise<ContextItem | null> {
    return this.screenshots.captureRegion(hide, restore);
  }

  completeRegion(dataUrl: string): void {
    this.screenshots.completeRegion(dataUrl);
  }

  cancelRegion(): void {
    this.screenshots.cancelRegion();
  }

  async runOcr(imageDataUrl: string): Promise<OcrResult> {
    const res = await this.ocr.extractText(imageDataUrl);
    const { text } = truncateContextText(res.text);
    return { text, confidence: res.confidence };
  }
}
