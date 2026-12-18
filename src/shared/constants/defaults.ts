import type { AppSettings, QuickAction } from '@shared/types';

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

export const DEFAULT_MODEL_ID = 'meta-llama/llama-3.3-70b-instruct:free';

export const MAX_CONTEXT_TEXT_LENGTH = 16000;
export const MAX_HISTORY_MESSAGES = 20;
export const MAX_HISTORY_CHARS = 24000;

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  provider: 'openrouter',
  defaultModel: DEFAULT_MODEL_ID,
  shortcut: DEFAULT_SHORTCUT,
  temperature: 0.4,
  maxTokens: 1536,
  systemPrompt:
    'You are PopAI, a concise, accurate, context-aware desktop AI assistant. Explain concepts clearly using well-structured Markdown and code blocks when helpful. Ground your answer in any provided context (selected text, OCR text, or screenshot).',
  autoCaptureSelection: true,
  restoreClipboard: true,
  showContextPreview: true,
  openAtLogin: false,
  pinned: true,
  windowWidthRatio: WINDOW_LIMITS.DEFAULT_WIDTH_RATIO,
  windowHeightRatio: WINDOW_LIMITS.DEFAULT_HEIGHT_RATIO,
  saveConversationHistory: true,
  maxConversationMessagesInPrompt: MAX_HISTORY_MESSAGES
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
