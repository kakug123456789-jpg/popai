import { DEFAULT_OLLAMA_BASE_URL } from '@shared/constants/defaults';
import type { AIProviderId } from '@shared/types';
import { GeminiProvider } from './geminiProvider';
import { GroqProvider } from './groqProvider';
import { OllamaProvider } from './ollamaProvider';
import { OpenRouterProvider } from './openRouterProvider';
import type { AIProvider } from './provider';

let ollamaBaseUrlGetter: () => string = () => DEFAULT_OLLAMA_BASE_URL;

const openRouterProvider = new OpenRouterProvider();
const geminiProvider = new GeminiProvider();
const groqProvider = new GroqProvider();
const ollamaProvider = new OllamaProvider(() => ollamaBaseUrlGetter());

const providers = new Map<AIProviderId, AIProvider>([
  ['openrouter', openRouterProvider],
  ['gemini', geminiProvider],
  ['groq', groqProvider],
  ['ollama', ollamaProvider]
]);

export function configureProviderSettings(getOllamaBaseUrl: () => string): void {
  ollamaBaseUrlGetter = getOllamaBaseUrl;
}

export function getAIProvider(id: AIProviderId): AIProvider {
  const provider = providers.get(id);
  if (!provider) {
    throw new Error(`Unsupported AI provider: "${id}".`);
  }
  return provider;
}

export function getOllamaProvider(): OllamaProvider {
  return ollamaProvider;
}
