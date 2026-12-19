import { DEFAULT_OLLAMA_BASE_URL } from '@shared/constants/defaults';
import type { AIProviderId } from '@shared/types';
import { OllamaProvider } from './ollamaProvider';
import { OpenRouterProvider } from './openRouterProvider';
import type { AIProvider } from './provider';

let ollamaBaseUrlGetter: () => string = () => DEFAULT_OLLAMA_BASE_URL;

const openRouterProvider = new OpenRouterProvider();
const ollamaProvider = new OllamaProvider(() => ollamaBaseUrlGetter());

const providers = new Map<AIProviderId, AIProvider>([
  ['openrouter', openRouterProvider],
  ['ollama', ollamaProvider]
]);

export function configureProviderSettings(getOllamaBaseUrl: () => string): void {
  ollamaBaseUrlGetter = getOllamaBaseUrl;
}

export function getAIProvider(id: AIProviderId): AIProvider {
  const provider = providers.get(id);
  if (!provider) {
    throw new Error(
      `Provider "${id}" is not yet enabled in this build. Switch to OpenRouter or Ollama in Settings.`
    );
  }
  return provider;
}

export function getOllamaProvider(): OllamaProvider {
  return ollamaProvider;
}
