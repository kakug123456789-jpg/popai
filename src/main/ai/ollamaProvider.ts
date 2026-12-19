import { DEFAULT_OLLAMA_BASE_URL } from '@shared/constants/defaults';
import type {
  AIModel,
  ChatSendRequest,
  ChatStreamEvent,
  ConnectionStatus,
  OllamaStatus
} from '@shared/types';
import { buildProviderMessages, type AIProvider, type ProviderContentPart } from './provider';

interface OllamaTagModelRaw {
  name: string;
  size?: number;
  details?: {
    parameter_size?: string;
    family?: string;
  };
}

export interface OllamaMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
  images?: string[];
}

const VISION_MODEL_HINT =
  /(llava|vision|minicpm-v|qwen[\d.]*-?vl|gemma3|moondream|bakllava|llama3\.2-vision|pixtral)/i;

export function normalizeOllamaBaseUrl(url?: string): string {
  const trimmed = (url ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_OLLAMA_BASE_URL;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return DEFAULT_OLLAMA_BASE_URL;
}

/**
 * Converts PopAI's normalized provider messages (which use OpenAI-style data URLs)
 * into Ollama's /api/chat message format (raw base64 strings inside `images`).
 */
export function buildOllamaMessages(request: ChatSendRequest): OllamaMessage[] {
  const generic = buildProviderMessages(request);
  return generic.map((msg) => {
    if (typeof msg.content === 'string') {
      return { role: msg.role, content: msg.content };
    }

    const parts = msg.content as ProviderContentPart[];
    const texts: string[] = [];
    const images: string[] = [];

    for (const part of parts) {
      if (part.type === 'text') {
        texts.push(part.text);
      } else if (part.type === 'image_url' && part.image_url?.url) {
        const stripped = part.image_url.url.replace(/^data:image\/[^;]+;base64,/i, '');
        if (stripped) {
          images.push(stripped);
        }
      }
    }

    return {
      role: msg.role,
      content: texts.join('\n\n'),
      images: images.length > 0 ? images : undefined
    };
  });
}

function mapTagToModel(raw: OllamaTagModelRaw): AIModel {
  const paramSize = raw.details?.parameter_size;
  const sizeGb = raw.size ? `${(raw.size / (1024 * 1024 * 1024)).toFixed(1)} GB` : undefined;
  const detailsLabel = [paramSize, sizeGb].filter(Boolean).join(' · ');
  const supportsVision = VISION_MODEL_HINT.test(raw.name);

  return {
    id: raw.name,
    name: raw.name,
    provider: 'ollama',
    description: detailsLabel ? `Local Ollama model (${detailsLabel})` : 'Local Ollama model',
    isFree: true,
    supportsVision,
    supportsStreaming: true
  };
}

/**
 * OllamaProvider talks strictly to the user's local Ollama daemon (default 127.0.0.1:11434).
 * Zero API key required, zero data leaves the user's PC.
 */
export class OllamaProvider implements AIProvider {
  readonly id = 'ollama' as const;
  readonly displayName = 'Ollama (Local)';

  constructor(private readonly getBaseUrl: () => string = () => DEFAULT_OLLAMA_BASE_URL) {}

  private baseUrl(override?: string): string {
    return normalizeOllamaBaseUrl(override ?? this.getBaseUrl());
  }

  async getStatus(overrideBaseUrl?: string): Promise<OllamaStatus> {
    const baseUrl = this.baseUrl(overrideBaseUrl);
    const checkedAt = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);

    try {
      const response = await fetch(`${baseUrl}/api/tags`, {
        method: 'GET',
        signal: controller.signal
      });

      if (!response.ok) {
        return {
          running: false,
          baseUrl,
          models: [],
          error: `Ollama returned HTTP ${response.status}.`,
          checkedAt
        };
      }

      const payload = (await response.json()) as { models?: OllamaTagModelRaw[] };
      const rawModels = Array.isArray(payload.models) ? payload.models : [];
      const models = rawModels.map(mapTagToModel).sort((a, b) => a.name.localeCompare(b.name));

      return {
        running: true,
        baseUrl,
        models,
        error:
          models.length === 0
            ? 'Ollama is running, but no local models are installed yet. Run e.g. "ollama pull llama3.2".'
            : undefined,
        checkedAt
      };
    } catch {
      return {
        running: false,
        baseUrl,
        models: [],
        error: `Ollama is not reachable at ${baseUrl}. Start Ollama (or run "ollama serve") to use offline mode.`,
        checkedAt
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  async listModels(_apiKey: string | null): Promise<AIModel[]> {
    const status = await this.getStatus();
    if (!status.running) {
      throw new Error(status.error || 'Ollama is not running locally.');
    }
    return status.models;
  }

  async checkConnection(_apiKey: string): Promise<ConnectionStatus> {
    const status = await this.getStatus();
    if (!status.running) {
      return {
        ok: false,
        provider: 'ollama',
        message: status.error || 'Ollama is not reachable.',
        checkedAt: status.checkedAt
      };
    }
    if (status.models.length === 0) {
      return {
        ok: false,
        provider: 'ollama',
        message: status.error || 'No local Ollama models installed.',
        checkedAt: status.checkedAt
      };
    }
    return {
      ok: true,
      provider: 'ollama',
      message: `Ollama running (${status.models.length} local model${status.models.length === 1 ? '' : 's'})`,
      checkedAt: status.checkedAt
    };
  }

  async streamChat(
    _apiKey: string,
    request: ChatSendRequest,
    signal: AbortSignal,
    onEvent: (event: ChatStreamEvent) => void
  ): Promise<void> {
    const baseUrl = this.baseUrl();
    const messages = buildOllamaMessages(request);

    onEvent({
      type: 'start',
      requestId: request.requestId,
      model: request.model
    });

    let response: Response;
    try {
      response = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          model: request.model,
          messages,
          stream: true,
          options: {
            temperature: request.temperature,
            num_predict: request.maxTokens
          }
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
        error: `Could not reach local Ollama at ${baseUrl}. Make sure Ollama is running.`,
        code: 'OLLAMA_UNREACHABLE'
      });
      return;
    }

    if (!response.ok) {
      let detail = '';
      try {
        const json = (await response.json()) as { error?: string };
        detail = json.error ?? '';
      } catch {
        detail = '';
      }
      const message =
        response.status === 404
          ? detail || `Local model "${request.model}" is not installed. Run "ollama pull ${request.model}".`
          : detail || `Ollama request failed with status ${response.status}.`;
      onEvent({
        type: 'error',
        requestId: request.requestId,
        error: message,
        code: `HTTP_${response.status}`
      });
      return;
    }

    if (!response.body) {
      onEvent({
        type: 'error',
        requestId: request.requestId,
        error: 'Ollama returned an empty response stream.',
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
      if (!line) return true;

      try {
        const parsed = JSON.parse(line) as {
          model?: string;
          error?: string;
          message?: { content?: string };
          done?: boolean;
        };

        if (parsed.error) {
          onEvent({
            type: 'error',
            requestId: request.requestId,
            error: parsed.error,
            code: 'OLLAMA_STREAM_ERROR'
          });
          return false;
        }

        if (parsed.model) {
          usedModel = parsed.model;
        }

        const delta = parsed.message?.content;
        if (typeof delta === 'string' && delta.length > 0) {
          fullContent += delta;
          onEvent({
            type: 'delta',
            requestId: request.requestId,
            delta
          });
        }
      } catch {
        // Skip malformed NDJSON fragments gracefully.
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
          if (!processLine(rawLine)) {
            return;
          }
        }
      }

      // Flush final NDJSON line if the stream closed without a trailing newline.
      if (buffer.trim() && !processLine(buffer)) {
        return;
      }

      onEvent({
        type: 'done',
        requestId: request.requestId,
        fullContent,
        model: usedModel
      });
    } catch {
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
        error: 'Lost connection to local Ollama while streaming.',
        code: 'STREAM_READ_ERROR'
      });
    } finally {
      reader.releaseLock();
    }
  }
}
