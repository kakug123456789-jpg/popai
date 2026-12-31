import { GEMINI_BASE_URL } from '@shared/constants/defaults';
import type { AIModel, ChatSendRequest, ChatStreamEvent, ConnectionStatus } from '@shared/types';
import { buildProviderMessages, type AIProvider, type ProviderContentPart } from './provider';

interface GeminiModelRaw {
  name: string; // e.g. "models/gemini-2.5-flash"
  displayName?: string;
  description?: string;
  inputTokenLimit?: number;
  supportedGenerationMethods?: string[];
}

interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

function parseDataUrl(url: string): { mimeType: string; data: string } | null {
  const match = /^data:(image\/[^;]+);base64,(.+)$/i.exec(url);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

export function buildGeminiPayload(request: ChatSendRequest): {
  systemInstruction?: { parts: GeminiPart[] };
  contents: GeminiContent[];
} {
  const messages = buildProviderMessages(request);
  let systemText = '';
  const contents: GeminiContent[] = [];

  for (const msg of messages) {
    if (msg.role === 'system') {
      systemText = typeof msg.content === 'string' ? msg.content : '';
      continue;
    }

    const role: 'user' | 'model' = msg.role === 'assistant' ? 'model' : 'user';
    if (typeof msg.content === 'string') {
      contents.push({ role, parts: [{ text: msg.content }] });
    } else {
      const parts: GeminiPart[] = [];
      for (const part of msg.content as ProviderContentPart[]) {
        if (part.type === 'text') {
          parts.push({ text: part.text });
        } else if (part.type === 'image_url' && part.image_url?.url) {
          const parsed = parseDataUrl(part.image_url.url);
          if (parsed) {
            parts.push({ inlineData: parsed });
          }
        }
      }
      contents.push({ role, parts });
    }
  }

  return {
    ...(systemText.trim() ? { systemInstruction: { parts: [{ text: systemText.trim() }] } } : {}),
    contents
  };
}

/**
 * GeminiProvider calls the Google Gemini Developer REST API directly via the
 * x-goog-api-key header (never exposing the API key in URL query strings).
 */
export class GeminiProvider implements AIProvider {
  readonly id = 'gemini' as const;
  readonly displayName = 'Google Gemini';

  private buildHeaders(apiKey: string): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    };
  }

  async listModels(apiKey: string | null): Promise<AIModel[]> {
    if (!apiKey || !apiKey.trim()) {
      throw new Error('Add your Google Gemini API key in Settings to load available models.');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let response: Response;
    try {
      response = await fetch(`${GEMINI_BASE_URL}/models?pageSize=100`, {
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

    const payload = (await response.json()) as { models?: GeminiModelRaw[] };
    const rawList = Array.isArray(payload.models) ? payload.models : [];

    const models: AIModel[] = rawList
      .filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
      .filter((m) => {
        const id = m.name.replace(/^models\//, '').toLowerCase();
        return id.startsWith('gemini-') && !/(embedding|tts|imagen|veo|live)/i.test(id);
      })
      .map((m) => {
        const id = m.name.replace(/^models\//, '');
        return {
          id,
          name: m.displayName || id,
          provider: 'gemini',
          description: m.description,
          contextLength: m.inputTokenLimit,
          isFree: /flash|lite/i.test(id),
          supportsVision: true,
          supportsStreaming: true
        };
      });

    return models.sort((a, b) => {
      if (a.isFree !== b.isFree) return a.isFree ? -1 : 1;
      return b.id.localeCompare(a.id);
    });
  }

  async checkConnection(apiKey: string): Promise<ConnectionStatus> {
    const checkedAt = Date.now();
    if (!apiKey.trim()) {
      return {
        ok: false,
        provider: 'gemini',
        message: 'No Google Gemini API key configured.',
        checkedAt
      };
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      let response: Response;
      try {
        response = await fetch(`${GEMINI_BASE_URL}/models?pageSize=5`, {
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
          provider: 'gemini',
          message: await formatHttpError(response),
          checkedAt
        };
      }

      return {
        ok: true,
        provider: 'gemini',
        message: 'Connected to Google Gemini',
        checkedAt
      };
    } catch (error) {
      return {
        ok: false,
        provider: 'gemini',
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
    const modelId = request.model.replace(/^models\//, '');
    const payload = buildGeminiPayload(request);

    onEvent({
      type: 'start',
      requestId: request.requestId,
      model: modelId
    });

    let response: Response;
    try {
      response = await fetch(
        `${GEMINI_BASE_URL}/models/${encodeURIComponent(modelId)}:streamGenerateContent?alt=sse`,
        {
          method: 'POST',
          headers: this.buildHeaders(apiKey),
          signal,
          body: JSON.stringify({
            ...payload,
            generationConfig: {
              temperature: request.temperature,
              maxOutputTokens: request.maxTokens
            }
          })
        }
      );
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
        error: 'Google Gemini returned an empty response stream.',
        code: 'EMPTY_STREAM'
      });
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullContent = '';

    const processLine = (rawLine: string): boolean => {
      const line = rawLine.trim();
      if (!line || !line.startsWith('data:')) return true;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') return true;

      try {
        const parsed = JSON.parse(data) as {
          error?: { message?: string };
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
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

        const parts = parsed.candidates?.[0]?.content?.parts ?? [];
        for (const part of parts) {
          if (typeof part.text === 'string' && part.text.length > 0) {
            fullContent += part.text;
            onEvent({
              type: 'delta',
              requestId: request.requestId,
              delta: part.text
            });
          }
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
        model: modelId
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
    case 400:
      if (/api key/i.test(detail)) {
        return 'Invalid Google Gemini API key. Check your key in Settings.';
      }
      return detail || 'Gemini rejected the request. Check the selected model and inputs.';
    case 401:
    case 403:
      return 'Invalid Google Gemini API key or missing permission. Check your key in Settings.';
    case 404:
      return detail || 'Selected Gemini model is unavailable. Pick another model.';
    case 429:
      return detail || 'Gemini rate limit / quota reached. Wait a moment or switch providers.';
    case 502:
    case 503:
      return detail || 'Google Gemini is temporarily unavailable. Please try again.';
    default:
      return detail || `Gemini request failed with status ${response.status}.`;
  }
}

function formatNetworkError(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === 'AbortError') {
      return 'Request timed out: unable to reach Google Gemini. Check your internet connection.';
    }
    if (/fetch failed|ENOTFOUND|ECONNREFUSED|network/i.test(error.message)) {
      return 'Network error: unable to reach Google Gemini. Check your internet connection.';
    }
    return error.message;
  }
  return 'Unexpected network error while contacting Google Gemini.';
}
