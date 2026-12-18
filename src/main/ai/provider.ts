import { MAX_HISTORY_CHARS } from '@shared/constants/defaults';
import { classifyContextText } from '@shared/utils/contextClassifier';
import type {
  AIModel,
  AIProviderId,
  ChatSendRequest,
  ChatStreamEvent,
  ConnectionStatus,
  ContextItem
} from '@shared/types';

export interface ProviderContentPartText {
  type: 'text';
  text: string;
}

export interface ProviderContentPartImage {
  type: 'image_url';
  image_url: { url: string };
}

export type ProviderContentPart = ProviderContentPartText | ProviderContentPartImage;

export interface ProviderMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | ProviderContentPart[];
}

/**
 * Common interface for all AI providers so PopAI is never tightly coupled to OpenRouter.
 * Adding Gemini or Groq later only requires implementing this interface and registering it.
 */
export interface AIProvider {
  readonly id: AIProviderId;
  readonly displayName: string;
  listModels(apiKey: string | null): Promise<AIModel[]>;
  checkConnection(apiKey: string): Promise<ConnectionStatus>;
  streamChat(
    apiKey: string,
    request: ChatSendRequest,
    signal: AbortSignal,
    onEvent: (event: ChatStreamEvent) => void
  ): Promise<void>;
}

/**
 * Formats attached ContextItems (selected text, OCR text, screenshots) into structured
 * multimodal content parts and safely trims conversation history to control token costs.
 */
export function buildProviderMessages(request: ChatSendRequest): ProviderMessage[] {
  const result: ProviderMessage[] = [];

  if (request.systemPrompt.trim()) {
    result.push({
      role: 'system',
      content: request.systemPrompt.trim()
    });
  }

  // Keep only the most recent N non-system messages.
  const maxMsgs = Math.max(1, request.maxHistoryMessages);
  const recent = request.messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .slice(-maxMsgs);

  // Enforce a soft character budget walking backward from newest message.
  let charBudget = MAX_HISTORY_CHARS;
  const kept: typeof recent = [];

  for (let i = recent.length - 1; i >= 0; i--) {
    const msg = recent[i];
    const ctxTextLen = (msg.contexts ?? []).reduce(
      (sum, c) => sum + (c.text?.length ?? 0) + (c.ocrText?.length ?? 0),
      0
    );
    const estLen = msg.content.length + ctxTextLen;

    // Always include at least the latest user message even if large.
    if (kept.length > 0 && charBudget - estLen < 0) {
      break;
    }
    charBudget -= estLen;
    kept.unshift(msg);
  }

  for (const msg of kept) {
    if (msg.role === 'assistant') {
      result.push({ role: 'assistant', content: msg.content });
      continue;
    }

    const contexts = msg.contexts ?? [];
    if (contexts.length === 0) {
      result.push({ role: 'user', content: msg.content });
      continue;
    }

    const hasImage = contexts.some((c) => Boolean(c.imageDataUrl));
    const textBlock = formatTextContexts(contexts);
    const combinedPrompt = textBlock
      ? `${textBlock}\n\n--- User Question ---\n${msg.content}`
      : msg.content;

    if (!hasImage) {
      result.push({ role: 'user', content: combinedPrompt });
    } else {
      const parts: ProviderContentPart[] = [{ type: 'text', text: combinedPrompt }];
      for (const ctx of contexts) {
        if (ctx.imageDataUrl) {
          parts.push({
            type: 'image_url',
            image_url: { url: ctx.imageDataUrl }
          });
        }
      }
      result.push({ role: 'user', content: parts });
    }
  }

  return result;
}

export function formatTextContexts(contexts: ContextItem[]): string {
  const blocks: string[] = [];

  for (const ctx of contexts) {
    if (ctx.text && ctx.text.trim()) {
      const detected = classifyContextText(ctx.text);
      const kindTag =
        detected.kind === 'code'
          ? `${detected.languageHint ?? 'Code'} snippet`
          : detected.kind === 'error'
            ? 'Error / stack trace'
            : detected.kind === 'math'
              ? 'Math / equation'
              : 'Text';
      const header = ctx.sourceApp
        ? `[Context: ${ctx.label} (${kindTag}) from ${ctx.sourceApp}]`
        : `[Context: ${ctx.label} (${kindTag})]`;
      blocks.push(`${header}\n${ctx.text.trim()}`);
    }
    if (ctx.ocrText && ctx.ocrText.trim()) {
      blocks.push(`[OCR Extracted Text from ${ctx.label}]\n${ctx.ocrText.trim()}`);
    }
  }

  return blocks.join('\n\n');
}
