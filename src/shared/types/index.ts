export type AIProviderId = 'openrouter' | 'gemini' | 'groq' | 'ollama';
export type CloudProviderId = Exclude<AIProviderId, 'ollama'>;
export type ViewMode = 'popup' | 'full';

export type ContextSourceType =
  | 'selection'
  | 'clipboard'
  | 'screenshot-full'
  | 'screenshot-window'
  | 'screenshot-region'
  | 'ocr'
  | 'manual';

export interface ContextItem {
  id: string;
  type: ContextSourceType;
  label: string;
  text?: string;
  imageDataUrl?: string;
  ocrText?: string;
  sourceApp?: string;
  capturedAt: number;
  note?: string;
}

export interface SelectionCaptureResult {
  success: boolean;
  text: string;
  source: 'selection' | 'none';
  clipboardRestored: boolean;
  message?: string;
}

export interface CaptureSourceInfo {
  id: string;
  name: string;
  thumbnailDataUrl: string;
  type: 'screen' | 'window';
}

export interface OcrResult {
  text: string;
  confidence: number;
}

export type MessageRole = 'user' | 'assistant' | 'system';

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  contexts?: ContextItem[];
  model?: string;
  error?: string;
  createdAt: number;
  isStreaming?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  model: string;
  provider: AIProviderId;
  createdAt: number;
  updatedAt: number;
  messageCount?: number;
}

export interface ConversationWithMessages extends Conversation {
  messages: ChatMessage[];
}

export interface AIModel {
  id: string;
  name: string;
  provider: AIProviderId;
  description?: string;
  contextLength?: number;
  promptPrice?: number;
  completionPrice?: number;
  isFree: boolean;
  supportsVision: boolean;
  supportsStreaming: boolean;
}

export interface CredentialStatus {
  provider: AIProviderId;
  hasKey: boolean;
  maskedKey?: string;
  encryptionAvailable: boolean;
}

export interface ConnectionStatus {
  ok: boolean;
  provider: AIProviderId;
  message: string;
  checkedAt: number;
}

export interface ShortcutStatus {
  accelerator: string;
  registered: boolean;
  error?: string;
}

export type ResponseStyle = 'concise' | 'balanced' | 'detailed' | 'tutor';

export interface OllamaStatus {
  running: boolean;
  baseUrl: string;
  models: AIModel[];
  error?: string;
  checkedAt: number;
}

export interface AppSettings {
  theme: 'dark' | 'light';
  provider: AIProviderId;
  defaultModel: string;
  providerModels?: Partial<Record<AIProviderId, string>>;
  ollamaBaseUrl: string;
  ollamaDefaultModel: string;
  suggestOllamaFallback: boolean;
  shortcut: string;
  temperature: number;
  maxTokens: number;
  systemPrompt: string;
  responseStyle: ResponseStyle;
  autoCaptureSelection: boolean;
  restoreClipboard: boolean;
  showContextPreview: boolean;
  openAtLogin: boolean;
  pinned: boolean;
  windowWidthRatio: number;
  windowHeightRatio: number;
  saveConversationHistory: boolean;
  maxConversationMessagesInPrompt: number;
}

export interface QuickAction {
  id: string;
  label: string;
  prompt: string;
}

export interface ChatSendRequest {
  requestId: string;
  conversationId: string;
  provider: AIProviderId;
  model: string;
  messages: Array<{
    role: MessageRole;
    content: string;
    contexts?: ContextItem[];
  }>;
  temperature: number;
  maxTokens: number;
  systemPrompt: string;
  maxHistoryMessages: number;
}

export type ChatStreamEvent =
  | { type: 'start'; requestId: string; model: string }
  | { type: 'delta'; requestId: string; delta: string }
  | { type: 'done'; requestId: string; fullContent: string; model: string }
  | { type: 'error'; requestId: string; error: string; code?: string };

export interface AppInfo {
  name: string;
  version: string;
  electronVersion: string;
  nodeVersion: string;
  platform: string;
  userDataPath: string;
}

export interface PopAIAPI {
  // Window
  closeWindow: () => Promise<void>;
  minimizeWindow: () => Promise<void>;
  hideWindow: () => Promise<void>;
  setPinned: (pinned: boolean) => Promise<boolean>;
  getPinned: () => Promise<boolean>;
  onPinnedChanged: (cb: (pinned: boolean) => void) => () => void;
  onWindowShown: (cb: () => void) => () => void;
  getViewMode: () => Promise<ViewMode>;
  setViewMode: (mode: ViewMode) => Promise<ViewMode>;
  onViewModeChanged: (cb: (mode: ViewMode) => void) => () => void;
  resetWindowBounds: () => Promise<void>;

  // Shortcut
  getShortcutStatus: () => Promise<ShortcutStatus>;
  updateShortcut: (accelerator: string) => Promise<ShortcutStatus>;

  // Context
  onContextUpdated: (cb: (payload: { items: ContextItem[]; notice?: string }) => void) => () => void;
  captureSelection: () => Promise<SelectionCaptureResult>;
  listCaptureSources: () => Promise<CaptureSourceInfo[]>;
  captureScreen: () => Promise<ContextItem | null>;
  captureWindowSource: (sourceId: string, name: string) => Promise<ContextItem | null>;
  startRegionCapture: () => Promise<ContextItem | null>;
  completeRegionCapture: (dataUrl: string) => Promise<void>;
  cancelRegionCapture: () => Promise<void>;
  runOcr: (imageDataUrl: string) => Promise<OcrResult>;

  // AI
  listModels: (provider: AIProviderId) => Promise<{ models: AIModel[]; error?: string }>;
  sendChat: (request: ChatSendRequest) => Promise<{ started: boolean; error?: string }>;
  abortChat: (requestId: string) => Promise<void>;
  onChatStreamEvent: (cb: (event: ChatStreamEvent) => void) => () => void;
  checkConnection: (provider: AIProviderId) => Promise<ConnectionStatus>;
  getOllamaStatus: (baseUrl?: string) => Promise<OllamaStatus>;

  // Credentials
  getCredentialStatus: (provider: AIProviderId) => Promise<CredentialStatus>;
  setApiKey: (provider: AIProviderId, apiKey: string) => Promise<CredentialStatus>;
  deleteApiKey: (provider: AIProviderId) => Promise<CredentialStatus>;

  // Database
  listConversations: () => Promise<Conversation[]>;
  getConversation: (id: string) => Promise<ConversationWithMessages | null>;
  createConversation: (input: {
    id: string;
    title: string;
    model: string;
    provider: AIProviderId;
  }) => Promise<Conversation>;
  updateConversationTitle: (id: string, title: string) => Promise<void>;
  deleteConversation: (id: string) => Promise<void>;
  clearAllConversations: () => Promise<void>;
  saveMessage: (message: ChatMessage) => Promise<void>;
  deleteMessage: (id: string) => Promise<void>;

  // Settings & System
  getSettings: () => Promise<AppSettings>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  writeClipboardText: (text: string) => Promise<void>;
  readClipboardText: () => Promise<string>;
  openExternal: (url: string) => Promise<void>;
  getAppInfo: () => Promise<AppInfo>;
  clearAllData: () => Promise<void>;
}
