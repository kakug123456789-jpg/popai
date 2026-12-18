import type { OcrResult } from '@shared/types';

/**
 * OcrManager wraps Tesseract.js lazily so PopAI incurs zero OCR memory/startup overhead
 * until the user explicitly requests text extraction from a screenshot.
 */
export class OcrManager {
  async extractText(imageDataUrl: string): Promise<OcrResult> {
    if (!imageDataUrl || !imageDataUrl.startsWith('data:image/')) {
      throw new Error('Invalid image provided for OCR.');
    }

    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng');
    try {
      const {
        data: { text, confidence }
      } = await worker.recognize(imageDataUrl);
      return {
        text: text.trim(),
        confidence: Math.round(confidence || 0)
      };
    } finally {
      await worker.terminate();
    }
  }
}
