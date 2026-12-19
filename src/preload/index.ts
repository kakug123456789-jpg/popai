import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '@shared/constants/ipc';
import type { ChatStreamEvent, ContextItem, PopAIAPI, ViewMode } from '@shared/types';

/**
 * Secure Preload Bridge.
 * With contextIsolation=true and nodeIntegration=false, the Renderer ONLY receives
 * these explicitly whitelisted methods — never raw ipcRenderer or Node.js modules.
 */
const api: PopAIAPI = {
  // Window
  closeWindow: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_CLOSE),
  minimizeWindow: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_MINIMIZE),
  hideWindow: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_HIDE),
  setPinned: (pinned) => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_SET_PINNED, pinned),
  getPinned: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_GET_PINNED),
  onPinnedChanged: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, pinned: boolean) => cb(pinned);
    ipcRenderer.on(IPC_CHANNELS.WINDOW_PINNED_CHANGED, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.WINDOW_PINNED_CHANGED, listener);
  },
  onWindowShown: (cb) => {
    const listener = () => cb();
    ipcRenderer.on(IPC_CHANNELS.WINDOW_SHOWN, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.WINDOW_SHOWN, listener);
  },
  getViewMode: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_GET_MODE),
  setViewMode: (mode: ViewMode) => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_SET_MODE, mode),
  onViewModeChanged: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, mode: ViewMode) => cb(mode);
    ipcRenderer.on(IPC_CHANNELS.WINDOW_MODE_CHANGED, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.WINDOW_MODE_CHANGED, listener);
  },
  resetWindowBounds: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_RESET_BOUNDS),

  // Shortcut
  getShortcutStatus: () => ipcRenderer.invoke(IPC_CHANNELS.SHORTCUT_STATUS),
  updateShortcut: (accelerator) => ipcRenderer.invoke(IPC_CHANNELS.SHORTCUT_UPDATE, accelerator),

  // Context
  onContextUpdated: (cb) => {
    const listener = (
      _e: Electron.IpcRendererEvent,
      payload: { items: ContextItem[]; notice?: string }
    ) => cb(payload);
    ipcRenderer.on(IPC_CHANNELS.CONTEXT_UPDATED, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.CONTEXT_UPDATED, listener);
  },
  captureSelection: () => ipcRenderer.invoke(IPC_CHANNELS.CONTEXT_CAPTURE_SELECTION),
  listCaptureSources: () => ipcRenderer.invoke(IPC_CHANNELS.CONTEXT_LIST_WINDOWS),
  captureScreen: () => ipcRenderer.invoke(IPC_CHANNELS.CONTEXT_CAPTURE_SCREEN),
  captureWindowSource: (sourceId, name) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONTEXT_CAPTURE_WINDOW, sourceId, name),
  startRegionCapture: () => ipcRenderer.invoke(IPC_CHANNELS.CONTEXT_CAPTURE_REGION_START),
  completeRegionCapture: (dataUrl) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONTEXT_CAPTURE_REGION_COMPLETE, dataUrl),
  cancelRegionCapture: () => ipcRenderer.invoke(IPC_CHANNELS.CONTEXT_CAPTURE_REGION_CANCEL),
  runOcr: (imageDataUrl) => ipcRenderer.invoke(IPC_CHANNELS.CONTEXT_RUN_OCR, imageDataUrl),

  // AI
  listModels: (provider) => ipcRenderer.invoke(IPC_CHANNELS.AI_LIST_MODELS, provider),
  sendChat: (request) => ipcRenderer.invoke(IPC_CHANNELS.AI_CHAT_SEND, request),
  abortChat: (requestId) => ipcRenderer.invoke(IPC_CHANNELS.AI_CHAT_ABORT, requestId),
  onChatStreamEvent: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, event: ChatStreamEvent) => cb(event);
    ipcRenderer.on(IPC_CHANNELS.AI_CHAT_STREAM_EVENT, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.AI_CHAT_STREAM_EVENT, listener);
  },
  checkConnection: (provider) => ipcRenderer.invoke(IPC_CHANNELS.AI_CHECK_CONNECTION, provider),
  getOllamaStatus: (baseUrl) => ipcRenderer.invoke(IPC_CHANNELS.OLLAMA_STATUS, baseUrl),

  // Credentials
  getCredentialStatus: (provider) =>
    ipcRenderer.invoke(IPC_CHANNELS.CREDENTIALS_GET_STATUS, provider),
  setApiKey: (provider, apiKey) =>
    ipcRenderer.invoke(IPC_CHANNELS.CREDENTIALS_SET_KEY, provider, apiKey),
  deleteApiKey: (provider) => ipcRenderer.invoke(IPC_CHANNELS.CREDENTIALS_DELETE_KEY, provider),

  // Database
  listConversations: () => ipcRenderer.invoke(IPC_CHANNELS.DB_LIST_CONVERSATIONS),
  getConversation: (id) => ipcRenderer.invoke(IPC_CHANNELS.DB_GET_CONVERSATION, id),
  createConversation: (input) => ipcRenderer.invoke(IPC_CHANNELS.DB_CREATE_CONVERSATION, input),
  updateConversationTitle: (id, title) =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_UPDATE_CONVERSATION_TITLE, id, title),
  deleteConversation: (id) => ipcRenderer.invoke(IPC_CHANNELS.DB_DELETE_CONVERSATION, id),
  clearAllConversations: () => ipcRenderer.invoke(IPC_CHANNELS.DB_CLEAR_ALL_CONVERSATIONS),
  saveMessage: (message) => ipcRenderer.invoke(IPC_CHANNELS.DB_SAVE_MESSAGE, message),
  deleteMessage: (id) => ipcRenderer.invoke(IPC_CHANNELS.DB_DELETE_MESSAGE, id),

  // Settings & System
  getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET),
  updateSettings: (partial) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, partial),
  writeClipboardText: (text) => ipcRenderer.invoke(IPC_CHANNELS.CLIPBOARD_WRITE_TEXT, text),
  readClipboardText: () => ipcRenderer.invoke(IPC_CHANNELS.CLIPBOARD_READ_TEXT),
  openExternal: (url) => ipcRenderer.invoke(IPC_CHANNELS.SHELL_OPEN_EXTERNAL, url),
  getAppInfo: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_INFO),
  clearAllData: () => ipcRenderer.invoke(IPC_CHANNELS.APP_CLEAR_ALL_DATA)
};

contextBridge.exposeInMainWorld('popai', api);
