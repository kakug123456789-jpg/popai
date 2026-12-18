import type { AIProviderId } from '@shared/types';
import { OpenRouterProvider } from './openRouterProvider';
import type { AIProvider } from './provider';

const providers = new Map<AIProviderId, AIProvider>([
  ['openrouter', new OpenRouterProvider()]
]);

export function getAIProvider(id: AIProviderId): AIProvider {
  const provider = providers.get(id);
  if (!provider) {
    throw new Error(
      `Provider "${id}" is not yet enabled in this build. Switch back to OpenRouter in Settings.`
    );
  }
  return provider;
}
