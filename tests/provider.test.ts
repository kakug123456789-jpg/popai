import { describe, expect, it } from 'vitest';
import { buildProviderMessages } from '../src/main/ai/provider';
import { truncateContextText } from '../src/main/context/contextManager';
import { maskApiKey } from '../src/main/security/credentialManager';

describe('buildProviderMessages', () => {
  it('prepends system prompt and formats text context', () => {
    const msgs = buildProviderMessages({
      requestId: 'r1',
      conversationId: 'c1',
      provider: 'openrouter',
      model: 'test-model',
      temperature: 0.3,
      maxTokens: 512,
      systemPrompt: 'You are PopAI.',
      maxHistoryMessages: 10,
      messages: [
        {
          role: 'user',
          content: 'Explain this line.',
          contexts: [
            {
              id: 'ctx1',
              type: 'selection',
              label: 'Selected text',
              text: 'const x = a ?? b;',
              capturedAt: Date.now()
            }
          ]
        }
      ]
    });

    expect(msgs[0]).toEqual({ role: 'system', content: 'You are PopAI.' });
    expect(msgs[1].role).toBe('user');
    expect(typeof msgs[1].content).toBe('string');
    expect(msgs[1].content as string).toContain('const x = a ?? b;');
    expect(msgs[1].content as string).toContain('Explain this line.');
  });

  it('builds multimodal payload when screenshot image is attached', () => {
    const msgs = buildProviderMessages({
      requestId: 'r2',
      conversationId: 'c1',
      provider: 'openrouter',
      model: 'vision-model',
      temperature: 0.2,
      maxTokens: 512,
      systemPrompt: 'Be concise.',
      maxHistoryMessages: 10,
      messages: [
        {
          role: 'user',
          content: 'What error is shown?',
          contexts: [
            {
              id: 'img1',
              type: 'screenshot-region',
              label: 'Selected screen region',
              imageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
              ocrText: 'TypeError: undefined is not a function',
              capturedAt: Date.now()
            }
          ]
        }
      ]
    });

    expect(Array.isArray(msgs[1].content)).toBe(true);
    const parts = msgs[1].content as Array<{ type: string; text?: string; image_url?: { url: string } }>;
    expect(parts[0].type).toBe('text');
    expect(parts[0].text).toContain('TypeError: undefined is not a function');
    expect(parts[1]).toEqual({
      type: 'image_url',
      image_url: { url: 'data:image/png;base64,iVBORw0KGgo=' }
    });
  });

  it('limits history to maxHistoryMessages', () => {
    const msgs = buildProviderMessages({
      requestId: 'r3',
      conversationId: 'c1',
      provider: 'openrouter',
      model: 'm',
      temperature: 0.2,
      maxTokens: 256,
      systemPrompt: '',
      maxHistoryMessages: 2,
      messages: [
        { role: 'user', content: 'old 1' },
        { role: 'assistant', content: 'old 2' },
        { role: 'user', content: 'new 3' },
        { role: 'assistant', content: 'new 4' }
      ]
    });

    expect(msgs).toHaveLength(2);
    expect(msgs[0].content).toBe('new 3');
    expect(msgs[1].content).toBe('new 4');
  });
});

describe('credential & context helpers', () => {
  it('masks API keys cleanly without exposing middle characters', () => {
    expect(maskApiKey('sk-or-v1-1234567890abcdef')).toBe('sk-or-••••••cdef');
    expect(maskApiKey('short')).toBe('•••••');
  });

  it('truncates oversized context text with notice', () => {
    const res = truncateContextText('a'.repeat(50), 20);
    expect(res.truncated).toBe(true);
    expect(res.text).toContain('Truncated to 20 characters');
  });
});
