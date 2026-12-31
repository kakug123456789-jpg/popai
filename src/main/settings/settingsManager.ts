import { app } from 'electron';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { DEFAULT_OLLAMA_BASE_URL, DEFAULT_SETTINGS, WINDOW_LIMITS } from '@shared/constants/defaults';
import type { AppSettings } from '@shared/types';

export class SettingsManager {
  private filePath: string;
  private settings: AppSettings;

  constructor(customPath?: string) {
    this.filePath = customPath ?? join(app.getPath('userData'), 'settings.json');
    this.settings = this.load();
  }

  private sanitize(raw: Partial<AppSettings>): AppSettings {
    const merged: AppSettings = { ...DEFAULT_SETTINGS, ...raw };

    merged.theme = merged.theme === 'light' ? 'light' : 'dark';
    merged.responseStyle =
      merged.responseStyle === 'concise' ||
      merged.responseStyle === 'balanced' ||
      merged.responseStyle === 'detailed' ||
      merged.responseStyle === 'tutor'
        ? merged.responseStyle
        : DEFAULT_SETTINGS.responseStyle;
    merged.provider =
      merged.provider === 'ollama' || merged.provider === 'gemini' || merged.provider === 'groq'
        ? merged.provider
        : 'openrouter';
    merged.ollamaBaseUrl =
      typeof merged.ollamaBaseUrl === 'string' &&
      (merged.ollamaBaseUrl.trim().startsWith('http://') ||
        merged.ollamaBaseUrl.trim().startsWith('https://'))
        ? merged.ollamaBaseUrl.trim().replace(/\/+$/, '')
        : DEFAULT_OLLAMA_BASE_URL;
    merged.ollamaDefaultModel =
      typeof merged.ollamaDefaultModel === 'string' ? merged.ollamaDefaultModel.trim() : '';
    merged.suggestOllamaFallback = merged.suggestOllamaFallback !== false;
    merged.providerModels = {
      ...DEFAULT_SETTINGS.providerModels,
      ...(raw.providerModels && typeof raw.providerModels === 'object' ? raw.providerModels : {})
    };
    merged.temperature = clamp(Number(merged.temperature) || DEFAULT_SETTINGS.temperature, 0, 2);
    merged.maxTokens = Math.round(
      clamp(Number(merged.maxTokens) || DEFAULT_SETTINGS.maxTokens, 128, 16384)
    );
    merged.windowWidthRatio = clamp(
      Number(merged.windowWidthRatio) || WINDOW_LIMITS.DEFAULT_WIDTH_RATIO,
      0.16,
      0.6
    );
    merged.windowHeightRatio = clamp(
      Number(merged.windowHeightRatio) || WINDOW_LIMITS.DEFAULT_HEIGHT_RATIO,
      0.28,
      0.92
    );
    merged.maxConversationMessagesInPrompt = Math.round(
      clamp(
        Number(merged.maxConversationMessagesInPrompt) ||
          DEFAULT_SETTINGS.maxConversationMessagesInPrompt,
        2,
        50
      )
    );
    merged.defaultModel =
      typeof merged.defaultModel === 'string' && merged.defaultModel.trim().length > 0
        ? merged.defaultModel.trim()
        : DEFAULT_SETTINGS.defaultModel;
    merged.shortcut =
      typeof merged.shortcut === 'string' && merged.shortcut.trim().length > 0
        ? merged.shortcut.trim()
        : DEFAULT_SETTINGS.shortcut;

    return merged;
  }

  private load(): AppSettings {
    try {
      if (!existsSync(this.filePath)) {
        return { ...DEFAULT_SETTINGS };
      }
      const text = readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(text) as Partial<AppSettings>;
      return this.sanitize(parsed);
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  private persist(): void {
    try {
      const dir = dirname(this.filePath);
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
      }
      writeFileSync(this.filePath, JSON.stringify(this.settings, null, 2), 'utf-8');
    } catch (error) {
      console.error('[PopAI][Settings] Failed to persist settings:', error);
    }
  }

  get(): AppSettings {
    return { ...this.settings };
  }

  update(partial: Partial<AppSettings>): AppSettings {
    this.settings = this.sanitize({ ...this.settings, ...partial });
    this.persist();
    return this.get();
  }

  reset(): AppSettings {
    this.settings = { ...DEFAULT_SETTINGS };
    this.persist();
    return this.get();
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
