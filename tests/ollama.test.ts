import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  OllamaProvider,
  buildOllamaMessages,
  normalizeOllamaBaseUrl
} from '../src/main/ai/ollamaProvider';
import { isOfflineCrisisError } from '../src/shared/utils/offlineFallback';

describe('isOfflineCrisisError', () => {
  it('recognizes network, rate limit, credit, and 5xx outages', () => {
    expect(isOfflineCrisisError('Network error: unable to reach OpenRouter.', 'NETWORK_ERROR')).toBe(true);
    expect(isOfflineCrisisError('Rate limit reached.', 'HTTP_429')).toBe(true);
    expect(isOfflineCrisisError('Insufficient credits', 'HTTP_402')).toBe(true);
    expect(isOfflineCrisisError('Service unavailable', 'HTTP_503')).toBe(true);
    expect(isOfflineCrisisError('No OpenRouter API key configured.')).toBe(true);
  });

  it('does not trigger on user aborts or unrelated errors', () => {
    expect(isOfflineCrisisError('Generation stopped.', 'ABORTED')).toBe(false);
    expect(isOfflineCrisisError('Invalid JSON format', 'HTTP_400')).toBe(false);
  });
});

describe('buildOllamaMessages & URL normalization', () => {
  it('normalizes Ollama base URL safely', () => {
    expect(normalizeOllamaBaseUrl('http://127.0.0.1:11434/')).toBe('http://127.0.0.1:11434');
    expect(normalizeOllamaBaseUrl('')).toBe('http://127.0.0.1:11434');
    expect(normalizeOllamaBaseUrl('ftp://bad')).toBe('http://127.0.0.1:11434');
  });

  it('strips data URL prefix for Ollama multimodal images', () => {
    const msgs = buildOllamaMessages({
      requestId: 'r1',
      conversationId: 'c1',
      provider: 'ollama',
      model: 'llava',
      temperature: 0.3,
      maxTokens: 256,
      systemPrompt: 'Be brief.',
      maxHistoryMessages: 5,
      messages: [
        {
          role: 'user',
          content: 'Describe this image',
          contexts: [
            {
              id: 'i1',
              type: 'screenshot-region',
              label: 'Region',
              imageDataUrl: 'data:image/png;base64,ABCDEF123',
              capturedAt: Date.now()
            }
          ]
        }
      ]
    });

    expect(msgs[1].role).toBe('user');
    expect(msgs[1].images).toEqual(['ABCDEF123']);
  });
});

describe('OllamaProvider', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses /api/tags models and flags vision models', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          models: [
            { name: 'llama3.2:latest', size: 2 * 1024 ** 3, details: { parameter_size: '3B' } },
            { name: 'llava:7b', size: 4 * 1024 ** 3, details: { parameter_size: '7B' } }
          ]
        })
      })
    );

    const provider = new OllamaProvider();
    const status = await provider.getStatus();
    expect(status.running).toBe(true);
    expect(status.models).toHaveLength(2);
    expect(status.models.find((m) => m.id === 'llava:7b')?.supportsVision).toBe(true);
    expect(status.models.find((m) => m.id === 'llama3.2:latest')?.isFree).toBe(true);
  });

  it('streams NDJSON chunks from /api/chat into start, delta, and done events', async () => {
    const encoder = new TextEncoder();
    const chunks = [
      encoder.encode('{"model":"llama3.2","message":{"content":"Hello "},"done":false}\n'),
      encoder.encode('{"model":"llama3.2","message":{"content":"offline!"},"done":true}\n')
    ];
    let index = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        body: {
          getReader: () => ({
            read: async () =>
              index < chunks.length
                ? { value: chunks[index++], done: false }
                : { value: undefined, done: true },
            releaseLock: () => undefined
          })
        }
      })
    );

    const events: Array<{ type: string; delta?: string; fullContent?: string }> = [];
    const provider = new OllamaProvider();
    await provider.streamChat(
      '',
      {
        requestId: 'req-1',
        conversationId: 'c1',
        provider: 'ollama',
        model: 'llama3.2',
        temperature: 0.4,
        maxTokens: 256,
        systemPrompt: '',
        maxHistoryMessages: 5,
        messages: [{ role: 'user', content: 'Hi' }]
      },
      new AbortController().signal,
      (event) => events.push(event)
    );

    expect(events.map((e) => e.type)).toEqual(['start', 'delta', 'delta', 'done']);
    expect(events[3].fullContent).toBe('Hello offline!');
  });

  it('flushes final NDJSON chunk even when stream ends without trailing newline', async () => {
    const encoder = new TextEncoder();
    const chunks = [
      encoder.encode('{"model":"llama3.2","message":{"content":"Hi "},"done":false}\n'),
      encoder.encode('{"model":"llama3.2","message":{"content":"EOF"},"done":true}')
    ];
    let index = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        body: {
          getReader: () => ({
            read: async () =>
              index < chunks.length
                ? { value: chunks[index++], done: false }
                : { value: undefined, done: true },
            releaseLock: () => undefined
          })
        }
      })
    );

    const events: Array<{ type: string; fullContent?: string }> = [];
    const provider = new OllamaProvider();
    await provider.streamChat(
      '',
      {
        requestId: 'req-eof',
        conversationId: 'c1',
        provider: 'ollama',
        model: 'llama3.2',
        temperature: 0.4,
        maxTokens: 256,
        systemPrompt: '',
        maxHistoryMessages: 5,
        messages: [{ role: 'user', content: 'Hi' }]
      },
      new AbortController().signal,
      (event) => events.push(event)
    );

    expect(events[events.length - 1].type).toBe('done');
    expect(events[events.length - 1].fullContent).toBe('Hi EOF');
  });
});
