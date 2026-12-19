import { app, ipcMain, shell } from 'electron';
import { IPC_CHANNELS } from '@shared/constants/ipc';
import type {
  AIProviderId,
  AppSettings,
  ChatMessage,
  ChatSendRequest,
  ViewMode
} from '@shared/types';
import { configureProviderSettings, getAIProvider, getOllamaProvider } from '../ai/registry';
import type { ContextManager } from '../context/contextManager';
import type { PopAIDatabase } from '../database/database';
import type { CredentialManager } from '../security/credentialManager';
import type { SettingsManager } from '../settings/settingsManager';
import type { GlobalShortcutManager } from '../shortcuts/globalShortcuts';
import type { AssistantWindowManager } from '../window/assistantWindow';

export interface IpcDependencies {
  windowManager: AssistantWindowManager;
  shortcutManager: GlobalShortcutManager;
  contextManager: ContextManager;
  credentialManager: CredentialManager;
  settingsManager: SettingsManager;
  database: PopAIDatabase;
  onShortcutTrigger: () => Promise<void>;
}

const VALID_PROVIDERS = new Set<AIProviderId>(['openrouter', 'ollama', 'gemini', 'groq']);

function assertProvider(value: unknown): AIProviderId {
  if (typeof value === 'string' && VALID_PROVIDERS.has(value as AIProviderId)) {
    return value as AIProviderId;
  }
  throw new Error('Invalid AI provider.');
}

function assertNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`Invalid ${label}.`);
  }
  return value;
}

export function registerIpcHandlers(deps: IpcDependencies): void {
  const {
    windowManager,
    shortcutManager,
    contextManager,
    credentialManager,
    settingsManager,
    database,
    onShortcutTrigger
  } = deps;

  const activeControllers = new Map<string, AbortController>();

  // Wire dynamic Ollama base URL into provider registry so Settings updates apply immediately.
  configureProviderSettings(() => settingsManager.get().ollamaBaseUrl);

  // --- Window Controls ---
  ipcMain.handle(IPC_CHANNELS.WINDOW_CLOSE, () => {
    windowManager.hide();
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_MINIMIZE, () => {
    windowManager.minimize();
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_HIDE, () => {
    windowManager.hide();
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_SET_PINNED, (_event, pinned: unknown) => {
    return windowManager.setPinned(Boolean(pinned));
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_GET_PINNED, () => {
    return windowManager.getPinned();
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_RESET_BOUNDS, () => {
    windowManager.resetBounds();
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_GET_MODE, () => {
    return windowManager.getMode();
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_SET_MODE, (_event, mode: unknown) => {
    const next: ViewMode = mode === 'popup' ? 'popup' : 'full';
    return windowManager.setMode(next, true);
  });

  // --- Global Shortcut ---
  ipcMain.handle(IPC_CHANNELS.SHORTCUT_STATUS, () => {
    return shortcutManager.getStatus();
  });

  ipcMain.handle(IPC_CHANNELS.SHORTCUT_UPDATE, (_event, accelerator: unknown) => {
    const accel = assertNonEmptyString(accelerator, 'shortcut');
    const status = shortcutManager.register(accel, onShortcutTrigger);
    if (status.registered) {
      settingsManager.update({ shortcut: status.accelerator });
    }
    return status;
  });

  // --- Context Acquisition ---
  ipcMain.handle(IPC_CHANNELS.CONTEXT_CAPTURE_SELECTION, async () => {
    const win = windowManager.getWindow();
    const restoreClipboard = settingsManager.get().restoreClipboard;
    if (win) win.hide();
    await new Promise((r) => setTimeout(r, 120));
    const { result, contextItem } = await contextManager.captureSelectionAsContext(restoreClipboard);
    windowManager.showNearCursor(false);
    if (contextItem && win && !win.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.CONTEXT_UPDATED, { items: [contextItem] });
    }
    return result;
  });

  ipcMain.handle(IPC_CHANNELS.CONTEXT_LIST_WINDOWS, async () => {
    return contextManager.listCaptureSources();
  });

  ipcMain.handle(IPC_CHANNELS.CONTEXT_CAPTURE_SCREEN, async () => {
    return contextManager.captureScreen(
      () => windowManager.hide(),
      () => windowManager.showNearCursor(false)
    );
  });

  ipcMain.handle(
    IPC_CHANNELS.CONTEXT_CAPTURE_WINDOW,
    async (_event, sourceId: unknown, name: unknown) => {
      const validId = assertNonEmptyString(sourceId, 'window source id');
      const label = typeof name === 'string' ? name : 'Application Window';
      return contextManager.captureWindow(
        validId,
        label,
        () => windowManager.hide(),
        () => windowManager.showNearCursor(false)
      );
    }
  );

  ipcMain.handle(IPC_CHANNELS.CONTEXT_CAPTURE_REGION_START, async () => {
    return contextManager.captureRegion(
      () => windowManager.hide(),
      () => windowManager.showNearCursor(false)
    );
  });

  ipcMain.handle(IPC_CHANNELS.CONTEXT_CAPTURE_REGION_COMPLETE, (_event, dataUrl: unknown) => {
    if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
      contextManager.completeRegion(dataUrl);
    } else {
      contextManager.cancelRegion();
    }
  });

  ipcMain.handle(IPC_CHANNELS.CONTEXT_CAPTURE_REGION_CANCEL, () => {
    contextManager.cancelRegion();
  });

  ipcMain.handle(IPC_CHANNELS.CONTEXT_RUN_OCR, async (_event, imageDataUrl: unknown) => {
    const valid = assertNonEmptyString(imageDataUrl, 'image data URL');
    if (!valid.startsWith('data:image/')) {
      throw new Error('OCR requires a valid image data URL.');
    }
    return contextManager.runOcr(valid);
  });

  // --- AI & Models ---
  ipcMain.handle(IPC_CHANNELS.AI_LIST_MODELS, async (_event, providerInput: unknown) => {
    try {
      const providerId = assertProvider(providerInput);
      const provider = getAIProvider(providerId);
      const apiKey =
        providerId === 'ollama' ? null : credentialManager.getApiKey(providerId);
      const models = await provider.listModels(apiKey);
      return { models };
    } catch (error) {
      return {
        models: [],
        error: error instanceof Error ? error.message : 'Failed to fetch models.'
      };
    }
  });

  ipcMain.handle(IPC_CHANNELS.AI_CHECK_CONNECTION, async (_event, providerInput: unknown) => {
    const providerId = assertProvider(providerInput);
    try {
      const provider = getAIProvider(providerId);
      const apiKey =
        providerId === 'ollama' ? '' : (credentialManager.getApiKey(providerId) ?? '');
      return await provider.checkConnection(apiKey);
    } catch (error) {
      return {
        ok: false,
        provider: providerId,
        message: error instanceof Error ? error.message : 'Connection check failed.',
        checkedAt: Date.now()
      };
    }
  });

  ipcMain.handle(IPC_CHANNELS.OLLAMA_STATUS, async (_event, overrideUrl: unknown) => {
    const url = typeof overrideUrl === 'string' && overrideUrl.trim() ? overrideUrl.trim() : undefined;
    return getOllamaProvider().getStatus(url);
  });

  ipcMain.handle(IPC_CHANNELS.AI_CHAT_SEND, async (event, rawReq: unknown) => {
    const req = rawReq as ChatSendRequest;
    if (!req || typeof req !== 'object' || !req.requestId || !req.model) {
      return { started: false, error: 'Invalid chat request.' };
    }

    const providerId = assertProvider(req.provider);
    // Ollama runs locally on the user's PC and requires no API key.
    const apiKey =
      providerId === 'ollama' ? '' : (credentialManager.getApiKey(providerId) ?? '');
    if (providerId !== 'ollama' && !apiKey) {
      return {
        started: false,
        error: `No ${providerId} API key configured. Open Settings to add your key securely, or switch to local Ollama.`
      };
    }

    let provider;
    try {
      provider = getAIProvider(providerId);
    } catch (error) {
      return {
        started: false,
        error: error instanceof Error ? error.message : 'Unsupported provider.'
      };
    }

    const controller = new AbortController();
    activeControllers.set(req.requestId, controller);
    const sender = event.sender;

    void provider
      .streamChat(apiKey, req, controller.signal, (streamEvent) => {
        if (!sender.isDestroyed()) {
          sender.send(IPC_CHANNELS.AI_CHAT_STREAM_EVENT, streamEvent);
        }
      })
      .finally(() => {
        activeControllers.delete(req.requestId);
      });

    return { started: true };
  });

  ipcMain.handle(IPC_CHANNELS.AI_CHAT_ABORT, (_event, requestId: unknown) => {
    if (typeof requestId === 'string') {
      const controller = activeControllers.get(requestId);
      if (controller) {
        controller.abort();
        activeControllers.delete(requestId);
      }
    }
  });

  // --- Credentials (safeStorage) ---
  ipcMain.handle(IPC_CHANNELS.CREDENTIALS_GET_STATUS, (_event, providerInput: unknown) => {
    return credentialManager.getStatus(assertProvider(providerInput));
  });

  ipcMain.handle(
    IPC_CHANNELS.CREDENTIALS_SET_KEY,
    (_event, providerInput: unknown, apiKey: unknown) => {
      const providerId = assertProvider(providerInput);
      const validKey = assertNonEmptyString(apiKey, 'API key');
      return credentialManager.setApiKey(providerId, validKey);
    }
  );

  ipcMain.handle(IPC_CHANNELS.CREDENTIALS_DELETE_KEY, (_event, providerInput: unknown) => {
    return credentialManager.deleteApiKey(assertProvider(providerInput));
  });

  // --- SQLite Database ---
  ipcMain.handle(IPC_CHANNELS.DB_LIST_CONVERSATIONS, () => {
    return database.listConversations();
  });

  ipcMain.handle(IPC_CHANNELS.DB_GET_CONVERSATION, (_event, id: unknown) => {
    return database.getConversation(assertNonEmptyString(id, 'conversation id'));
  });

  ipcMain.handle(IPC_CHANNELS.DB_CREATE_CONVERSATION, (_event, input: unknown) => {
    const data = input as { id: string; title: string; model: string; provider: AIProviderId };
    return database.createConversation({
      id: assertNonEmptyString(data?.id, 'conversation id'),
      title: typeof data?.title === 'string' ? data.title : 'New Chat',
      model: assertNonEmptyString(data?.model, 'model'),
      provider: assertProvider(data?.provider)
    });
  });

  ipcMain.handle(
    IPC_CHANNELS.DB_UPDATE_CONVERSATION_TITLE,
    (_event, id: unknown, title: unknown) => {
      database.updateConversationTitle(
        assertNonEmptyString(id, 'conversation id'),
        typeof title === 'string' ? title : 'New Chat'
      );
    }
  );

  ipcMain.handle(IPC_CHANNELS.DB_DELETE_CONVERSATION, (_event, id: unknown) => {
    database.deleteConversation(assertNonEmptyString(id, 'conversation id'));
  });

  ipcMain.handle(IPC_CHANNELS.DB_CLEAR_ALL_CONVERSATIONS, () => {
    database.clearAllConversations();
  });

  ipcMain.handle(IPC_CHANNELS.DB_SAVE_MESSAGE, (_event, message: unknown) => {
    const msg = message as ChatMessage;
    if (!msg || typeof msg !== 'object' || !msg.id || !msg.conversationId || !msg.role) {
      throw new Error('Invalid message payload.');
    }
    database.saveMessage(msg);
  });

  ipcMain.handle(IPC_CHANNELS.DB_DELETE_MESSAGE, (_event, id: unknown) => {
    database.deleteMessage(assertNonEmptyString(id, 'message id'));
  });

  // --- Settings & System ---
  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, () => {
    return settingsManager.get();
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE, (_event, partial: unknown) => {
    if (!partial || typeof partial !== 'object') {
      return settingsManager.get();
    }
    const next = settingsManager.update(partial as Partial<AppSettings>);
    if (typeof (partial as Partial<AppSettings>).openAtLogin === 'boolean' && app.isPackaged) {
      try {
        app.setLoginItemSettings({ openAtLogin: next.openAtLogin });
      } catch {
        // Ignore on unsupported environments.
      }
    }
    return next;
  });

  ipcMain.handle(IPC_CHANNELS.CLIPBOARD_WRITE_TEXT, async (_event, text: unknown) => {
    if (typeof text === 'string') {
      await contextManager.clipboard.writeText(text);
    }
  });

  ipcMain.handle(IPC_CHANNELS.CLIPBOARD_READ_TEXT, async () => {
    return contextManager.clipboard.readText();
  });

  ipcMain.handle(IPC_CHANNELS.SHELL_OPEN_EXTERNAL, async (_event, url: unknown) => {
    if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'))) {
      await shell.openExternal(url);
    }
  });

  ipcMain.handle(IPC_CHANNELS.APP_GET_INFO, () => {
    return {
      name: app.getName(),
      version: app.getVersion(),
      electronVersion: process.versions.electron,
      nodeVersion: process.versions.node,
      platform: process.platform,
      userDataPath: app.getPath('userData')
    };
  });

  ipcMain.handle(IPC_CHANNELS.APP_CLEAR_ALL_DATA, () => {
    database.clearAllConversations();
    credentialManager.clearAll();
    settingsManager.reset();
  });
}
