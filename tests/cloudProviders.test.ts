import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeminiProvider, buildGeminiPayload } from '../src/main/ai/geminiProvider';
import { GroqProvider } from '../src/main/ai/groqProvider';
import { getAIProvider } from '../src/main/ai/registry';

describe('Provider Registry', () => {
  it('registers OpenRouter, Gemini, Groq, and Ollama providers', () => {
    expect(getAIProvider('openrouter').id).toBe('openrouter');
    expect(getAIProvider('gemini').id).toBe('gemini');
    expect(getAIProvider('groq').id).toBe('groq');
    expect(getAIProvider('ollama').id).toBe('ollama');
  });
});

describe('GeminiProvider', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('converts system prompt, assistant role, and base64 images cleanly', () => {
    const payload = buildGeminiPayload({
      requestId: 'g1',
      conversationId: 'c1',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      temperature: 0.4,
      maxTokens: 512,
      systemPrompt: 'Be a clear tutor.',
      maxHistoryMessages: 10,
      messages: [
        { role: 'assistant', content: 'Previous reply' },
        {
          role: 'user',
          content: 'Explain this diagram',
          contexts: [
            {
              id: 'img1',
              type: 'screenshot-region',
              label: 'Region',
              imageDataUrl: 'data:image/png;base64,QUJD',
              capturedAt: Date.now()
            }
          ]
        }
      ]
    });

    expect(payload.systemInstruction?.parts[0].text).toBe('Be a clear tutor.');
    expect(payload.contents[0].role).toBe('model');
    expect(payload.contents[1].role).toBe('user');
    expect(payload.contents[1].parts[1]).toEqual({
      inlineData: { mimeType: 'image/png', data: 'QUJD' }
    });
  });

  it('lists generateContent models via x-goog-api-key header', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        models: [
          {
            name: 'models/gemini-2.5-flash',
            displayName: 'Gemini 2.5 Flash',
            supportedGenerationMethods: ['generateContent'],
            inputTokenLimit: 1048576
          },
          {
            name: 'models/text-embedding-004',
            supportedGenerationMethods: ['embedContent']
          }
        ]
      })
    });
    vi.stubGlobal('fetch', mockFetch);

    const provider = new GeminiProvider();
    const models = await provider.listModels('AIzaTESTKEY');

    expect(models).toHaveLength(1);
    expect(models[0].id).toBe('gemini-2.5-flash');
    expect(models[0].supportsVision).toBe(true);
    expect(mockFetch.mock.calls[0][0]).not.toContain('AIzaTESTKEY');
    expect(mockFetch.mock.calls[0][1].headers['x-goog-api-key']).toBe('AIzaTESTKEY');
  });

  it('streams SSE chunks and flushes trailing buffer', async () => {
    const encoder = new TextEncoder();
    const chunks = [
      encoder.encode('data: {"candidates":[{"content":{"parts":[{"text":"Hello "}]}}]}\n'),
      encoder.encode('data: {"candidates":[{"content":{"parts":[{"text":"Gemini!"}]}}]}')
    ];
    let idx = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        body: {
          getReader: () => ({
            read: async () =>
              idx < chunks.length ? { value: chunks[idx++], done: false } : { value: undefined, done: true },
            releaseLock: () => undefined
          })
        }
      })
    );

    const events: Array<{ type: string; fullContent?: string }> = [];
    await new GeminiProvider().streamChat(
      'AIzaTESTKEY',
      {
        requestId: 'g-stream',
        conversationId: 'c1',
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        temperature: 0.4,
        maxTokens: 256,
        systemPrompt: '',
        maxHistoryMessages: 5,
        messages: [{ role: 'user', content: 'Hi' }]
      },
      new AbortController().signal,
      (e) => events.push(e)
    );

    expect(events.map((e) => e.type)).toEqual(['start', 'delta', 'delta', 'done']);
    expect(events[3].fullContent).toBe('Hello Gemini!');
  });
});

describe('GroqProvider', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('filters non-chat models and flags vision models', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          data: [
            { id: 'llama-3.3-70b-versatile', owned_by: 'Meta', active: true },
            { id: 'whisper-large-v3', owned_by: 'OpenAI', active: true },
            { id: 'meta-llama/llama-4-scout-17b-16e-instruct', owned_by: 'Meta', active: true }
          ]
        })
      })
    );

    const models = await new GroqProvider().listModels('gsk_test');
    expect(models.map((m) => m.id)).toEqual([
      'llama-3.3-70b-versatile',
      'meta-llama/llama-4-scout-17b-16e-instruct'
    ]);
    expect(models[1].supportsVision).toBe(true);
  });

  it('streams OpenAI-compatible SSE chunks cleanly', async () => {
    const encoder = new TextEncoder();
    const chunks = [
      encoder.encode('data: {"model":"llama-3.3-70b-versatile","choices":[{"delta":{"content":"Fast "}}]}\n'),
      encoder.encode('data: {"model":"llama-3.3-70b-versatile","choices":[{"delta":{"content":"Groq!"}}]}\n'),
      encoder.encode('data: [DONE]\n')
    ];
    let idx = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        body: {
          getReader: () => ({
            read: async () =>
              idx < chunks.length ? { value: chunks[idx++], done: false } : { value: undefined, done: true },
            releaseLock: () => undefined
          })
        }
      })
    );

    const events: Array<{ type: string; fullContent?: string }> = [];
    await new GroqProvider().streamChat(
      'gsk_test',
      {
        requestId: 'q-stream',
        conversationId: 'c1',
        provider: 'groq',
        model: 'llama-3.3-70b-versatile',
        temperature: 0.4,
        maxTokens: 256,
        systemPrompt: '',
        maxHistoryMessages: 5,
        messages: [{ role: 'user', content: 'Hi' }]
      },
      new AbortController().signal,
      (e) => events.push(e)
    );

    expect(events.map((e) => e.type)).toEqual(['start', 'delta', 'delta', 'done']);
    expect(events[3].fullContent).toBe('Fast Groq!');
  });
});
