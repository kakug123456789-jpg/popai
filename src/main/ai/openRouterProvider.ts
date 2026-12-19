import {
  OPENROUTER_BASE_URL,
  OPENROUTER_REFERER,
  OPENROUTER_TITLE
} from '@shared/constants/defaults';
import type { AIModel, ChatSendRequest, ChatStreamEvent, ConnectionStatus } from '@shared/types';
import { buildProviderMessages, type AIProvider } from './provider';

interface OpenRouterModelRaw {
  id: string;
  name?: string;
  description?: string;
  context_length?: number;
  pricing?: {
    prompt?: string;
    completion?: string;
  };
  architecture?: {
    input_modalities?: string[];
    modality?: string;
  };
}

export class OpenRouterProvider implements AIProvider {
  readonly id = 'openrouter' as const;
  readonly displayName = 'OpenRouter';

  private buildHeaders(apiKey?: string | null): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'HTTP-Referer': OPENROUTER_REFERER,
      'X-Title': OPENROUTER_TITLE
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }
    return headers;
  }

  async listModels(apiKey: string | null): Promise<AIModel[]> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let response: Response;
    try {
      response = await fetch(`${OPENROUTER_BASE_URL}/models`, {
        method: 'GET',
        headers: this.buildHeaders(apiKey),
        signal: controller.signal
      });
    } catch (error) {
      throw new Error(formatNetworkError(error));
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      throw new Error(await formatHttpError(response));
    }

    const payload = (await response.json()) as { data?: OpenRouterModelRaw[] };
    const rawList = Array.isArray(payload.data) ? payload.data : [];

    const models: AIModel[] = rawList.map((raw) => {
      const promptPrice = parsePrice(raw.pricing?.prompt);
      const completionPrice = parsePrice(raw.pricing?.completion);
      const isFree =
        raw.id.endsWith(':free') || (promptPrice === 0 && completionPrice === 0);

      const inputModalities = raw.architecture?.input_modalities ?? [];
      const modalityStr = raw.architecture?.modality ?? '';
      const supportsVision =
        inputModalities.includes('image') ||
        modalityStr.toLowerCase().includes('image->') ||
        modalityStr.toLowerCase().includes('image+text');

      return {
        id: raw.id,
        name: raw.name || raw.id,
        provider: 'openrouter',
        description: raw.description,
        contextLength: raw.context_length,
        promptPrice,
        completionPrice,
        isFree,
        supportsVision,
        supportsStreaming: true
      };
    });

    // Sort free models first, then alphabetically by name for easy browsing.
    return models.sort((a, b) => {
      if (a.isFree !== b.isFree) return a.isFree ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }

  async checkConnection(apiKey: string): Promise<ConnectionStatus> {
    const checkedAt = Date.now();
    if (!apiKey.trim()) {
      return {
        ok: false,
        provider: 'openrouter',
        message: 'No OpenRouter API key configured.',
        checkedAt
      };
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      let response: Response;
      try {
        response = await fetch(`${OPENROUTER_BASE_URL}/auth/key`, {
          method: 'GET',
          headers: this.buildHeaders(apiKey),
          signal: controller.signal
        });
      } finally {
        clearTimeout(timeout);
      }

      if (!response.ok) {
        return {
          ok: false,
          provider: 'openrouter',
          message: await formatHttpError(response),
          checkedAt
        };
      }

      return {
        ok: true,
        provider: 'openrouter',
        message: 'Connected to OpenRouter',
        checkedAt
      };
    } catch (error) {
      return {
        ok: false,
        provider: 'openrouter',
        message: formatNetworkError(error),
        checkedAt
      };
    }
  }

  async streamChat(
    apiKey: string,
    request: ChatSendRequest,
    signal: AbortSignal,
    onEvent: (event: ChatStreamEvent) => void
  ): Promise<void> {
    const messages = buildProviderMessages(request);

    onEvent({
      type: 'start',
      requestId: request.requestId,
      model: request.model
    });

    let response: Response;
    try {
      response = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: this.buildHeaders(apiKey),
        signal,
        body: JSON.stringify({
          model: request.model,
          messages,
          stream: true,
          temperature: request.temperature,
          max_tokens: request.maxTokens
        })
      });
    } catch (error) {
      if (signal.aborted) {
        onEvent({
          type: 'error',
          requestId: request.requestId,
          error: 'Generation stopped.',
          code: 'ABORTED'
        });
        return;
      }
      onEvent({
        type: 'error',
        requestId: request.requestId,
        error: formatNetworkError(error),
        code: 'NETWORK_ERROR'
      });
      return;
    }

    if (!response.ok) {
      const msg = await formatHttpError(response);
      onEvent({
        type: 'error',
        requestId: request.requestId,
        error: msg,
        code: `HTTP_${response.status}`
      });
      return;
    }

    if (!response.body) {
      onEvent({
        type: 'error',
        requestId: request.requestId,
        error: 'OpenRouter returned an empty response stream.',
        code: 'EMPTY_STREAM'
      });
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullContent = '';
    let usedModel = request.model;

    const processSseLine = (rawLine: string): boolean => {
      const line = rawLine.trim();
      if (!line || line.startsWith(':') || !line.startsWith('data:')) {
        return true;
      }

      const data = line.slice(5).trim();
      if (data === '[DONE]') {
        return true;
      }

      try {
        const parsed = JSON.parse(data) as {
          model?: string;
          error?: { message?: string };
          choices?: Array<{
            delta?: { content?: string };
            finish_reason?: string | null;
          }>;
        };

        if (parsed.error?.message) {
          onEvent({
            type: 'error',
            requestId: request.requestId,
            error: parsed.error.message,
            code: 'STREAM_ERROR'
          });
          return false;
        }

        if (parsed.model) {
          usedModel = parsed.model;
        }

        const delta = parsed.choices?.[0]?.delta?.content;
        if (typeof delta === 'string' && delta.length > 0) {
          fullContent += delta;
          onEvent({
            type: 'delta',
            requestId: request.requestId,
            delta
          });
        }
      } catch {
        // Ignore malformed SSE chunks gracefully.
      }
      return true;
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          if (!processSseLine(rawLine)) {
            return;
          }
        }
      }

      // Flush any trailing SSE event not terminated by a newline at EOF.
      if (buffer.trim() && !processSseLine(buffer)) {
        return;
      }

      onEvent({
        type: 'done',
        requestId: request.requestId,
        fullContent,
        model: usedModel
      });
    } catch (error) {
      if (signal.aborted) {
        onEvent({
          type: 'error',
          requestId: request.requestId,
          error: 'Generation stopped.',
          code: 'ABORTED'
        });
        return;
      }
      onEvent({
        type: 'error',
        requestId: request.requestId,
        error: formatNetworkError(error),
        code: 'STREAM_READ_ERROR'
      });
    } finally {
      reader.releaseLock();
    }
  }
}

function parsePrice(value?: string): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const num = Number(value);
  return Number.isFinite(num) ? num : undefined;
}

async function formatHttpError(response: Response): Promise<string> {
  let detail = '';
  try {
    const json = (await response.json()) as { error?: { message?: string } };
    detail = json.error?.message ?? '';
  } catch {
    try {
      detail = (await response.text()).slice(0, 220);
    } catch {
      detail = '';
    }
  }

  switch (response.status) {
    case 401:
      return 'Invalid OpenRouter API key. Check your key in Settings.';
    case 402:
      return detail || 'Insufficient OpenRouter credits. Try selecting a free model.';
    case 404:
      return detail || 'Selected model is unavailable on OpenRouter. Please pick another model.';
    case 429:
      return detail || 'Rate limit reached. Wait a moment or switch to another model.';
    case 502:
    case 503:
      return detail || 'The AI model provider is temporarily unavailable. Please try again.';
    default:
      return detail || `Request failed with status ${response.status}.`;
  }
}

function formatNetworkError(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === 'AbortError') {
      return 'Request timed out: unable to reach OpenRouter. Check your internet connection.';
    }
    if (/fetch failed|ENOTFOUND|ECONNREFUSED|network/i.test(error.message)) {
      return 'Network error: unable to reach OpenRouter. Check your internet connection.';
    }
    return error.message;
  }
  return 'Unexpected network error while contacting OpenRouter.';
}
