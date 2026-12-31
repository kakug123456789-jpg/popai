import type { AppSettings, CloudProviderId, QuickAction, ResponseStyle } from '@shared/types';

export const APP_NAME = 'PopAI';
export const APP_TAGLINE = 'Your AI. Everywhere. Instantly.';

export const DEFAULT_SHORTCUT = 'CommandOrControl+Shift+Space';

export const WINDOW_LIMITS = {
  MIN_WIDTH: 340,
  MIN_HEIGHT: 420,
  MAX_WIDTH: 920,
  MAX_HEIGHT: 1000,
  DEFAULT_WIDTH_RATIO: 0.23,
  DEFAULT_HEIGHT_RATIO: 0.56,
  SCREEN_EDGE_MARGIN: 12
} as const;

export const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
export const OPENROUTER_REFERER = 'https://github.com/kakug123456789-jpg/popai';
export const OPENROUTER_TITLE = 'PopAI Desktop Assistant';

export const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
export const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';

export const DEFAULT_OLLAMA_BASE_URL = 'http://127.0.0.1:11434';
export const DEFAULT_MODEL_ID = 'meta-llama/llama-3.3-70b-instruct:free';

export const PROVIDER_META: Record<
  CloudProviderId,
  {
    label: string;
    shortLabel: string;
    keyUrl: string;
    keyPlaceholder: string;
    defaultModel: string;
    description: string;
  }
> = {
  openrouter: {
    label: 'OpenRouter',
    shortLabel: 'OpenRouter',
    keyUrl: 'https://openrouter.ai/keys',
    keyPlaceholder: 'sk-or-v1-...',
    defaultModel: DEFAULT_MODEL_ID,
    description: 'Unified gateway for free & paid models across many labs.'
  },
  gemini: {
    label: 'Google Gemini',
    shortLabel: 'Gemini',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyPlaceholder: 'AIza...',
    defaultModel: 'gemini-2.5-flash',
    description: 'Direct Google AI Studio API with strong reasoning & vision.'
  },
  groq: {
    label: 'Groq',
    shortLabel: 'Groq',
    keyUrl: 'https://console.groq.com/keys',
    keyPlaceholder: 'gsk_...',
    defaultModel: 'llama-3.3-70b-versatile',
    description: 'Ultra-fast cloud inference for open-weight models.'
  }
};

export const MAX_CONTEXT_TEXT_LENGTH = 16000;
export const MAX_HISTORY_MESSAGES = 20;
export const MAX_HISTORY_CHARS = 24000;

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  provider: 'openrouter',
  defaultModel: DEFAULT_MODEL_ID,
  providerModels: {
    openrouter: DEFAULT_MODEL_ID,
    gemini: 'gemini-2.5-flash',
    groq: 'llama-3.3-70b-versatile'
  },
  ollamaBaseUrl: DEFAULT_OLLAMA_BASE_URL,
  ollamaDefaultModel: '',
  suggestOllamaFallback: true,
  shortcut: DEFAULT_SHORTCUT,
  temperature: 0.4,
  maxTokens: 1536,
  systemPrompt:
    'You are PopAI, a concise, accurate, context-aware desktop AI assistant. Explain concepts clearly using well-structured Markdown and code blocks when helpful. Ground your answer in any provided context (selected text, OCR text, or screenshot).',
  responseStyle: 'tutor',
  autoCaptureSelection: true,
  restoreClipboard: true,
  showContextPreview: true,
  openAtLogin: true,
  pinned: true,
  windowWidthRatio: WINDOW_LIMITS.DEFAULT_WIDTH_RATIO,
  windowHeightRatio: WINDOW_LIMITS.DEFAULT_HEIGHT_RATIO,
  saveConversationHistory: true,
  maxConversationMessagesInPrompt: MAX_HISTORY_MESSAGES
};

export const RESPONSE_STYLE_INSTRUCTIONS: Record<
  ResponseStyle,
  { label: string; description: string; prompt: string }
> = {
  concise: {
    label: 'Concise',
    description: 'Short, direct answers',
    prompt: 'Keep answers tight, scannable, and direct. Skip unnecessary filler.'
  },
  balanced: {
    label: 'Balanced',
    description: 'Clear with key context',
    prompt: 'Give clear, well-structured answers balancing brevity with helpful detail.'
  },
  detailed: {
    label: 'Detailed',
    description: 'Deep technical breakdown',
    prompt: 'Provide thorough, technical explanations including trade-offs, edge cases, and examples.'
  },
  tutor: {
    label: 'Tutor',
    description: 'Simple first, then technical',
    prompt:
      'Act as a supportive technical mentor: explain intuition in beginner-friendly language first, then give the precise technical explanation, key takeaway, and concrete code or example.'
  }
};

export const QUICK_ACTIONS: QuickAction[] = [
  {
    id: 'explain-simply',
    label: 'Explain simply',
    prompt: 'Explain the provided content in simple, beginner-friendly language.'
  },
  {
    id: 'explain-technically',
    label: 'Explain technically',
    prompt: 'Provide a clear, precise technical explanation of the provided content.'
  },
  {
    id: 'summarize',
    label: 'Summarize',
    prompt: 'Summarize the key points clearly as concise bullet points.'
  },
  {
    id: 'debug',
    label: 'Debug',
    prompt: 'Identify any bugs, root causes, or edge cases in this content and provide the fix.'
  },
  {
    id: 'translate',
    label: 'Translate',
    prompt: 'Translate the provided content into clear, natural English (or explain the terminology if already English).'
  },
  {
    id: 'examples',
    label: 'Give examples',
    prompt: 'Give 2–3 concrete, practical examples illustrating this concept.'
  }
];
