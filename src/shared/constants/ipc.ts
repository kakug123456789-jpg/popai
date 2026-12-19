/**
 * Single source of truth for all Electron IPC channel names.
 * Using a const object prevents typos across main, preload, and renderer processes.
 */
export const IPC_CHANNELS = {
  // Window control
  WINDOW_CLOSE: 'window:close',
  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_HIDE: 'window:hide',
  WINDOW_SET_PINNED: 'window:set-pinned',
  WINDOW_GET_PINNED: 'window:get-pinned',
  WINDOW_PINNED_CHANGED: 'window:pinned-changed',
  WINDOW_RESET_BOUNDS: 'window:reset-bounds',
  WINDOW_RESIZE: 'window:resize',
  WINDOW_SHOWN: 'window:shown',
  WINDOW_GET_MODE: 'window:get-mode',
  WINDOW_SET_MODE: 'window:set-mode',
  WINDOW_MODE_CHANGED: 'window:mode-changed',

  // Shortcuts
  SHORTCUT_STATUS: 'shortcut:status',
  SHORTCUT_UPDATE: 'shortcut:update',

  // Context (selection, clipboard, screenshots, OCR)
  CONTEXT_UPDATED: 'context:updated',
  CONTEXT_CAPTURE_SELECTION: 'context:capture-selection',
  CONTEXT_LIST_WINDOWS: 'context:list-windows',
  CONTEXT_CAPTURE_SCREEN: 'context:capture-screen',
  CONTEXT_CAPTURE_WINDOW: 'context:capture-window',
  CONTEXT_CAPTURE_REGION_START: 'context:capture-region-start',
  CONTEXT_CAPTURE_REGION_COMPLETE: 'context:capture-region-complete',
  CONTEXT_CAPTURE_REGION_CANCEL: 'context:capture-region-cancel',
  CONTEXT_RUN_OCR: 'context:run-ocr',

  // AI & Models
  AI_LIST_MODELS: 'ai:list-models',
  AI_CHAT_SEND: 'ai:chat-send',
  AI_CHAT_ABORT: 'ai:chat-abort',
  AI_CHAT_STREAM_EVENT: 'ai:chat-stream-event',
  AI_CHECK_CONNECTION: 'ai:check-connection',
  OLLAMA_STATUS: 'ollama:status',

  // Credentials (never returns raw key to renderer!)
  CREDENTIALS_GET_STATUS: 'credentials:get-status',
  CREDENTIALS_SET_KEY: 'credentials:set-key',
  CREDENTIALS_DELETE_KEY: 'credentials:delete-key',

  // Database / Conversations
  DB_LIST_CONVERSATIONS: 'db:list-conversations',
  DB_GET_CONVERSATION: 'db:get-conversation',
  DB_CREATE_CONVERSATION: 'db:create-conversation',
  DB_UPDATE_CONVERSATION_TITLE: 'db:update-conversation-title',
  DB_DELETE_CONVERSATION: 'db:delete-conversation',
  DB_CLEAR_ALL_CONVERSATIONS: 'db:clear-all-conversations',
  DB_SAVE_MESSAGE: 'db:save-message',
  DB_DELETE_MESSAGE: 'db:delete-message',

  // Settings & System
  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',
  CLIPBOARD_WRITE_TEXT: 'clipboard:write-text',
  CLIPBOARD_READ_TEXT: 'clipboard:read-text',
  SHELL_OPEN_EXTERNAL: 'shell:open-external',
  APP_GET_INFO: 'app:get-info',
  APP_CLEAR_ALL_DATA: 'app:clear-all-data'
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];
