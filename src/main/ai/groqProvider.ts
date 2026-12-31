import { GROQ_BASE_URL } from '@shared/constants/defaults';
import type { AIModel, ChatSendRequest, ChatStreamEvent, ConnectionStatus } from '@shared/types';
import { buildProviderMessages, type AIProvider } from './provider';

interface GroqModelRaw {
  id: string;
  owned_by?: string;
  context_window?: number;
  active?: boolean;
}

const EXCLUDED_MODEL_PATTERN = /(whisper|tts|playai|guard|prompt-guard|embed|rerank)/i;
const VISION_MODEL_PATTERN = /(vision|llama-4-scout|llama-4-maverick)/i;

/**
 * GroqProvider connects to Groq's OpenAI-compatible REST API for ultra-fast inference.
 */
export class GroqProvider implements AIProvider {
  readonly id = 'groq' as const;
  readonly displayName = 'Groq';

  private buildHeaders(apiKey: string): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    };
  }

  async listModels(apiKey: string | null): Promise<AIModel[]> {
    if (!apiKey || !apiKey.trim()) {
      throw new Error('Add your Groq API key in Settings to load available models.');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let response: Response;
    try {
      response = await fetch(`${GROQ_BASE_URL}/models`, {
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

    const payload = (await response.json()) as { data?: GroqModelRaw[] };
    const rawList = Array.isArray(payload.data) ? payload.data : [];

    return rawList
      .filter((m) => m.active !== false && !EXCLUDED_MODEL_PATTERN.test(m.id))
      .map((m) => ({
        id: m.id,
        name: m.id,
        provider: 'groq' as const,
        description: m.owned_by ? `Groq · ${m.owned_by}` : 'Groq cloud model',
        contextLength: m.context_window,
        isFree: true,
        supportsVision: VISION_MODEL_PATTERN.test(m.id),
        supportsStreaming: true
      }))
      .sort((a, b) => a.id.localeCompare(b.id));
  }

  async checkConnection(apiKey: string): Promise<ConnectionStatus> {
    const checkedAt = Date.now();
    if (!apiKey.trim()) {
      return {
        ok: false,
        provider: 'groq',
        message: 'No Groq API key configured.',
        checkedAt
      };
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      let response: Response;
      try {
        response = await fetch(`${GROQ_BASE_URL}/models`, {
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
          provider: 'groq',
          message: await formatHttpError(response),
          checkedAt
        };
      }

      return {
        ok: true,
        provider: 'groq',
        message: 'Connected to Groq',
        checkedAt
      };
    } catch (error) {
      return {
        ok: false,
        provider: 'groq',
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
      response = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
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
        error: 'Groq returned an empty response stream.',
        code: 'EMPTY_STREAM'
      });
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullContent = '';
    let usedModel = request.model;

    const processLine = (rawLine: string): boolean => {
      const line = rawLine.trim();
      if (!line || line.startsWith(':') || !line.startsWith('data:')) return true;
      const data = line.slice(5).trim();
      if (data === '[DONE]') return true;

      try {
        const parsed = JSON.parse(data) as {
          model?: string;
          error?: { message?: string };
          choices?: Array<{ delta?: { content?: string } }>;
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
          if (!processLine(rawLine)) return;
        }
      }

      if (buffer.trim() && !processLine(buffer)) return;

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

async function formatHttpError(response: Response): Promise<string> {
  let detail = '';
  try {
    const json = (await response.json()) as { error?: { message?: string } };
    detail = json.error?.message ?? '';
  } catch {
    detail = '';
  }

  switch (response.status) {
    case 401:
      return 'Invalid Groq API key. Check your key in Settings.';
    case 404:
      return detail || 'Selected Groq model is unavailable. Pick another model.';
    case 429:
      return detail || 'Groq rate limit reached. Wait a moment or switch providers.';
    case 502:
    case 503:
      return detail || 'Groq is temporarily unavailable. Please try again.';
    default:
      return detail || `Groq request failed with status ${response.status}.`;
  }
}

function formatNetworkError(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === 'AbortError') {
      return 'Request timed out: unable to reach Groq. Check your internet connection.';
    }
    if (/fetch failed|ENOTFOUND|ECONNREFUSED|network/i.test(error.message)) {
      return 'Network error: unable to reach Groq. Check your internet connection.';
    }
    return error.message;
  }
  return 'Unexpected network error while contacting Groq.';
}
