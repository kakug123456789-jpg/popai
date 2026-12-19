import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, HardDrive, KeyRound, ScanText, Sparkles } from 'lucide-react';
import {
  APP_NAME,
  APP_TAGLINE,
  DEFAULT_SETTINGS,
  RESPONSE_STYLE_INSTRUCTIONS
} from '@shared/constants/defaults';
import type {
  AIModel,
  AIProviderId,
  AppSettings,
  ChatMessage,
  ConnectionStatus,
  ContextItem,
  Conversation,
  CredentialStatus,
  OllamaStatus,
  QuickAction,
  ResponseStyle,
  ShortcutStatus
} from '@shared/types';
import {
  ACTIONS_BY_KIND,
  FOLLOW_UP_SUGGESTIONS,
  classifyContextText
} from '@shared/utils/contextClassifier';
import { isOfflineCrisisError } from '@shared/utils/offlineFallback';
import { CaptureMenu } from './components/CaptureMenu';
import { ChatMessageItem } from './components/ChatMessageItem';
import { ContextPreview } from './components/ContextPreview';
import { Header } from './components/Header';
import { HistoryDrawer } from './components/HistoryDrawer';
import { InputBar } from './components/InputBar';
import { ModelPicker } from './components/ModelPicker';
import { OfflineFallbackPrompt } from './components/OfflineFallbackPrompt';
import { QuickActions } from './components/QuickActions';
import { SettingsModal } from './components/SettingsModal';

const STYLE_ORDER: ResponseStyle[] = ['concise', 'balanced', 'detailed', 'tutor'];

function makeId(): string {
  return crypto.randomUUID();
}

export function App(): React.JSX.Element {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [pinned, setPinned] = useState(true);
  const [credentialStatus, setCredentialStatus] = useState<CredentialStatus | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus | null>(null);
  const [shortcutStatus, setShortcutStatus] = useState<ShortcutStatus | null>(null);

  const [models, setModels] = useState<AIModel[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const [contexts, setContexts] = useState<ContextItem[]>([]);
  const [contextNotice, setContextNotice] = useState<string | null>(null);
  const [ocrRunningId, setOcrRunningId] = useState<string | null>(null);

  const [input, setInput] = useState('');
  const [focusTrigger, setFocusTrigger] = useState(1);
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);

  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [incognito, setIncognito] = useState(false);
  const [showModelPicker, setShowModelPicker] = useState(false);
  const [modelPickerVisionOnly, setModelPickerVisionOnly] = useState(false);
  const [showCaptureMenu, setShowCaptureMenu] = useState(false);

  const [ollamaFallback, setOllamaFallback] = useState<{
    reason: string;
    status: OllamaStatus | null;
    checking: boolean;
  } | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const activeConvIdRef = useRef<string | null>(null);
  const activeRequestIdRef = useRef<string | null>(null);
  const streamingMsgIdRef = useRef<string | null>(null);
  const settingsRef = useRef<AppSettings>(DEFAULT_SETTINGS);
  const incognitoRef = useRef(false);
  const pendingRetryRef = useRef<{ prompt: string; contexts: ContextItem[] } | null>(null);
  const lastOnlineModelRef = useRef<string>(DEFAULT_SETTINGS.defaultModel);

  activeConvIdRef.current = activeConvId;
  activeRequestIdRef.current = activeRequestId;
  settingsRef.current = settings;
  incognitoRef.current = incognito;

  // Classify active context locally so quick actions and follow-up chips stay relevant.
  const activeContextKind = useMemo(() => {
    const primaryText = contexts.find((c) => c.text?.trim())?.text ??
      contexts.find((c) => c.ocrText?.trim())?.ocrText ??
      '';
    return classifyContextText(primaryText).kind;
  }, [contexts]);

  const smartActions = useMemo(
    () => (contexts.length > 0 ? ACTIONS_BY_KIND[activeContextKind] : ACTIONS_BY_KIND.prose),
    [contexts.length, activeContextKind]
  );

  const followUps = useMemo(
    () => FOLLOW_UP_SUGGESTIONS[activeContextKind],
    [activeContextKind]
  );

  const lastUserPrompt = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'user') return messages[i].content;
    }
    return undefined;
  }, [messages]);

  // Vision guardrail: warn if screenshot is attached while active model is text-only.
  const imageContextWithoutOcr = useMemo(
    () => contexts.find((c) => Boolean(c.imageDataUrl) && !c.ocrText),
    [contexts]
  );

  const hasImageContext = useMemo(
    () => contexts.some((c) => Boolean(c.imageDataUrl)),
    [contexts]
  );

  const activeModelMeta = useMemo(
    () => models.find((m) => m.id === settings.defaultModel),
    [models, settings.defaultModel]
  );

  const showVisionWarning =
    hasImageContext && activeModelMeta !== undefined && !activeModelMeta.supportsVision;

  const lastMessageFinishedAssistant =
    messages.length > 0 &&
    messages[messages.length - 1].role === 'assistant' &&
    !messages[messages.length - 1].isStreaming &&
    !messages[messages.length - 1].error &&
    Boolean(messages[messages.length - 1].content);

  // Apply theme to root element
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  // Auto-scroll on new messages / deltas
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  const refreshModels = useCallback(async (provider: AIProviderId) => {
    setModelsLoading(true);
    setModelsError(null);
    try {
      const res = await window.popai.listModels(provider);
      setModels(res.models);
      if (res.error) setModelsError(res.error);
    } finally {
      setModelsLoading(false);
    }
  }, []);

  const refreshConversations = useCallback(async () => {
    const list = await window.popai.listConversations();
    setConversations(list);
  }, []);

  const openModelPicker = useCallback(
    (visionOnly = false) => {
      setModelPickerVisionOnly(visionOnly);
      setShowModelPicker(true);
      if (models.length === 0) {
        void refreshModels(settingsRef.current.provider);
      }
    },
    [models.length, refreshModels]
  );

  const handleNewChat = useCallback((): void => {
    if (activeRequestIdRef.current) {
      void window.popai.abortChat(activeRequestIdRef.current);
      activeRequestIdRef.current = null;
      setActiveRequestId(null);
      streamingMsgIdRef.current = null;
    }
    pendingRetryRef.current = null;
    setOllamaFallback(null);
    setActiveConvId(null);
    setMessages([]);
    setContextNotice(null);
  }, []);

  const handleToggleIncognito = useCallback((): void => {
    // Isolate ephemeral sessions completely: stop any in-flight stream and wipe visible messages
    // when entering or leaving Incognito so nothing leaks between private and saved chats.
    if (activeRequestIdRef.current) {
      void window.popai.abortChat(activeRequestIdRef.current);
      activeRequestIdRef.current = null;
      setActiveRequestId(null);
      streamingMsgIdRef.current = null;
    }
    pendingRetryRef.current = null;
    setOllamaFallback(null);
    setIncognito((prev) => {
      const next = !prev;
      incognitoRef.current = next;
      return next;
    });
    setActiveConvId(null);
    setMessages([]);
    setContextNotice(null);
  }, []);

  // In-app keyboard shortcuts for zero-mouse workflow
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'i' && !e.shiftKey) {
        e.preventDefault();
        handleToggleIncognito();
        return;
      }
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openModelPicker(false);
        return;
      }
      if (mod && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleNewChat();
        return;
      }
      if (mod && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setShowHistory((v) => !v);
        return;
      }
      if (mod && e.key === ',') {
        e.preventDefault();
        setShowSettings((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        if (showModelPicker) {
          setShowModelPicker(false);
        } else if (showCaptureMenu) {
          setShowCaptureMenu(false);
        } else if (showSettings) {
          setShowSettings(false);
        } else if (showHistory) {
          setShowHistory(false);
        } else if (ollamaFallback) {
          setOllamaFallback(null);
        } else if (activeRequestId) {
          void window.popai.abortChat(activeRequestId);
        } else {
          void window.popai.hideWindow();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showModelPicker,
    showCaptureMenu,
    showSettings,
    showHistory,
    ollamaFallback,
    activeRequestId,
    handleNewChat,
    handleToggleIncognito,
    openModelPicker
  ]);

  const triggerOllamaFallbackPrompt = useCallback(async (reason: string) => {
    setOllamaFallback({ reason, status: null, checking: true });
    try {
      const status = await window.popai.getOllamaStatus(settingsRef.current.ollamaBaseUrl);
      setOllamaFallback({ reason, status, checking: false });
    } catch {
      setOllamaFallback({
        reason,
        status: {
          running: false,
          baseUrl: settingsRef.current.ollamaBaseUrl,
          models: [],
          error: 'Could not check local Ollama status.',
          checkedAt: Date.now()
        },
        checking: false
      });
    }
  }, []);

  // Boot sequence
  useEffect(() => {
    const init = async (): Promise<void> => {
      const loaded = await window.popai.getSettings();
      setSettings(loaded);
      if (loaded.provider === 'openrouter' && loaded.defaultModel) {
        lastOnlineModelRef.current = loaded.defaultModel;
      }
      const [isPinned, cred, sc] = await Promise.all([
        window.popai.getPinned(),
        window.popai.getCredentialStatus('openrouter'),
        window.popai.getShortcutStatus()
      ]);
      setPinned(isPinned);
      setCredentialStatus(cred);
      setShortcutStatus(sc);
      await refreshConversations();
      void refreshModels(loaded.provider);
      if (loaded.provider === 'ollama' || cred.hasKey) {
        const status = await window.popai.checkConnection(loaded.provider);
        setConnectionStatus(status);
      }
    };
    void init();

    const unsubPin = window.popai.onPinnedChanged((p) => setPinned(p));
    const unsubShown = window.popai.onWindowShown(() => setFocusTrigger((n) => n + 1));
    const unsubCtx = window.popai.onContextUpdated(({ items, notice }) => {
      if (items.length > 0) {
        setContexts((prev) => {
          const withoutPrevSelection = prev.filter((c) => c.type !== 'selection');
          return [...items, ...withoutPrevSelection];
        });
        setContextNotice(null);
      } else if (notice) {
        setContextNotice(notice);
      }
    });

    const unsubStream = window.popai.onChatStreamEvent((event) => {
      // Guard against stale events from aborted/previous requests corrupting a newer message.
      if (!activeRequestIdRef.current || event.requestId !== activeRequestIdRef.current) {
        return;
      }

      if (event.type === 'delta') {
        const msgId = streamingMsgIdRef.current;
        if (!msgId) return;
        setMessages((prev) =>
          prev.map((m) => (m.id === msgId ? { ...m, content: m.content + event.delta } : m))
        );
      } else if (event.type === 'done') {
        const msgId = streamingMsgIdRef.current;
        streamingMsgIdRef.current = null;
        activeRequestIdRef.current = null;
        setActiveRequestId(null);
        setMessages((prev) => {
          const next = prev.map((m) =>
            m.id === msgId
              ? { ...m, content: event.fullContent || m.content, model: event.model, isStreaming: false }
              : m
          );
          const finished = next.find((m) => m.id === msgId);
          if (finished && settingsRef.current.saveConversationHistory && !incognitoRef.current) {
            void window.popai.saveMessage(finished).then(() => refreshConversations());
          }
          return next;
        });
      } else if (event.type === 'error') {
        const msgId = streamingMsgIdRef.current;
        streamingMsgIdRef.current = null;
        activeRequestIdRef.current = null;
        setActiveRequestId(null);
        setMessages((prev) => {
          const next = prev.map((m) =>
            m.id === msgId ? { ...m, error: event.error, isStreaming: false } : m
          );
          const errored = next.find((m) => m.id === msgId);
          if (errored && settingsRef.current.saveConversationHistory && !incognitoRef.current) {
            void window.popai.saveMessage(errored);
          }
          return next;
        });

        // Never switch silently: ask explicit user permission to move to local Ollama during an online crisis.
        if (
          settingsRef.current.provider === 'openrouter' &&
          settingsRef.current.suggestOllamaFallback &&
          isOfflineCrisisError(event.error, event.code)
        ) {
          void triggerOllamaFallbackPrompt(event.error);
        }
      }
    });

    return () => {
      unsubPin();
      unsubShown();
      unsubCtx();
      unsubStream();
    };
  }, [refreshConversations, refreshModels, triggerOllamaFallbackPrompt]);

  const handleUpdateSettings = async (partial: Partial<AppSettings>): Promise<void> => {
    const prev = settingsRef.current;
    const adjusted: Partial<AppSettings> = { ...partial };

    // Remember the last OpenRouter model so switching back from Ollama never sends a local model ID online.
    if (prev.provider === 'openrouter' && prev.defaultModel) {
      lastOnlineModelRef.current = prev.defaultModel;
    }

    if (partial.provider && partial.provider !== prev.provider) {
      if (partial.provider === 'ollama' && !partial.defaultModel) {
        adjusted.defaultModel = prev.ollamaDefaultModel || '';
      } else if (partial.provider === 'openrouter' && !partial.defaultModel) {
        adjusted.defaultModel = lastOnlineModelRef.current || DEFAULT_SETTINGS.defaultModel;
      }
    }

    const next = await window.popai.updateSettings(adjusted);
    setSettings(next);
    if (next.provider === 'openrouter' && next.defaultModel) {
      lastOnlineModelRef.current = next.defaultModel;
    }

    if (partial.provider && partial.provider !== prev.provider) {
      setOllamaFallback(null);
      if (partial.provider === 'ollama') {
        const ollamaStatus = await window.popai.getOllamaStatus(next.ollamaBaseUrl);
        if (ollamaStatus.running && ollamaStatus.models.length > 0 && !partial.defaultModel) {
          const picked = prev.ollamaDefaultModel || ollamaStatus.models[0].id;
          const synced = await window.popai.updateSettings({
            ollamaDefaultModel: picked,
            defaultModel: picked
          });
          setSettings(synced);
        }
        setModels(ollamaStatus.models);
        setModelsError(ollamaStatus.error ?? null);
        setConnectionStatus({
          ok: ollamaStatus.running && ollamaStatus.models.length > 0,
          provider: 'ollama',
          message:
            ollamaStatus.running && ollamaStatus.models.length > 0
              ? `Ollama running (${ollamaStatus.models.length} local model${ollamaStatus.models.length === 1 ? '' : 's'})`
              : ollamaStatus.error || 'Ollama is not running locally.',
          checkedAt: ollamaStatus.checkedAt
        });
      } else {
        void refreshModels(partial.provider);
        if (credentialStatus?.hasKey) {
          const status = await window.popai.checkConnection(partial.provider);
          setConnectionStatus(status);
        } else {
          setConnectionStatus(null);
        }
      }
    }
  };

  const handleCycleResponseStyle = (): void => {
    const idx = STYLE_ORDER.indexOf(settings.responseStyle);
    const nextStyle = STYLE_ORDER[(idx + 1) % STYLE_ORDER.length];
    void handleUpdateSettings({ responseStyle: nextStyle });
  };

  const handleSelectConversation = async (id: string): Promise<void> => {
    const conv = await window.popai.getConversation(id);
    if (!conv) return;
    setIncognito(false);
    incognitoRef.current = false;
    setActiveConvId(conv.id);
    setMessages(conv.messages);
  };

  const handleDeleteConversation = async (id: string): Promise<void> => {
    await window.popai.deleteConversation(id);
    if (activeConvId === id) {
      setActiveConvId(null);
      setMessages([]);
    }
    await refreshConversations();
  };

  const sendMessageText = async (
    rawPrompt: string,
    attachedContexts: ContextItem[],
    baseMessages?: ChatMessage[],
    override?: { provider: AIProviderId; model: string }
  ): Promise<void> => {
    const prompt = rawPrompt.trim();
    if (!prompt || activeRequestId) return;

    const targetProvider = override?.provider ?? settingsRef.current.provider;
    const targetModel = override?.model ?? settingsRef.current.defaultModel;

    if (targetProvider !== 'ollama' && !credentialStatus?.hasKey) {
      if (settingsRef.current.suggestOllamaFallback) {
        pendingRetryRef.current = { prompt, contexts: attachedContexts };
        void triggerOllamaFallbackPrompt('No OpenRouter API key is configured.');
      } else {
        setShowSettings(true);
        setContextNotice('Add your OpenRouter API key in Settings to start chatting.');
      }
      return;
    }

    if (targetProvider === 'openrouter') {
      pendingRetryRef.current = { prompt, contexts: attachedContexts };
    } else {
      pendingRetryRef.current = null;
    }

    let convId = activeConvIdRef.current;
    const shouldPersist = settingsRef.current.saveConversationHistory && !incognitoRef.current;
    if (!convId) {
      convId = makeId();
      setActiveConvId(convId);
      const title = prompt.length > 42 ? `${prompt.slice(0, 42)}…` : prompt;
      if (shouldPersist) {
        await window.popai.createConversation({
          id: convId,
          title,
          model: targetModel,
          provider: targetProvider
        });
        await refreshConversations();
      }
    }

    const userMsg: ChatMessage = {
      id: makeId(),
      conversationId: convId,
      role: 'user',
      content: prompt,
      contexts: attachedContexts.length > 0 ? attachedContexts : undefined,
      createdAt: Date.now()
    };

    const assistantMsg: ChatMessage = {
      id: makeId(),
      conversationId: convId,
      role: 'assistant',
      content: '',
      model: targetModel,
      createdAt: Date.now() + 1,
      isStreaming: true
    };

    const prior = baseMessages ?? messages;
    const nextHistory = [...prior, userMsg];
    setMessages([...nextHistory, assistantMsg]);
    setInput('');

    if (shouldPersist) {
      await window.popai.saveMessage(userMsg);
    }

    const requestId = makeId();
    streamingMsgIdRef.current = assistantMsg.id;
    activeRequestIdRef.current = requestId;
    setActiveRequestId(requestId);

    const styleInstruction =
      RESPONSE_STYLE_INSTRUCTIONS[settings.responseStyle]?.prompt ?? '';
    const composedSystemPrompt = styleInstruction
      ? `${settings.systemPrompt.trim()}\n\nResponse style: ${styleInstruction}`
      : settings.systemPrompt;

    const result = await window.popai.sendChat({
      requestId,
      conversationId: convId,
      provider: targetProvider,
      model: targetModel,
      messages: nextHistory.map((m) => ({
        role: m.role,
        content: m.content,
        contexts: m.contexts
      })),
      temperature: settings.temperature,
      maxTokens: settings.maxTokens,
      systemPrompt: composedSystemPrompt,
      maxHistoryMessages: settings.maxConversationMessagesInPrompt
    });

    if (!result.started) {
      streamingMsgIdRef.current = null;
      activeRequestIdRef.current = null;
      setActiveRequestId(null);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsg.id
            ? { ...m, error: result.error || 'Failed to start generation.', isStreaming: false }
            : m
        )
      );
      if (
        targetProvider === 'openrouter' &&
        settingsRef.current.suggestOllamaFallback &&
        isOfflineCrisisError(result.error)
      ) {
        void triggerOllamaFallbackPrompt(result.error || 'Online AI is unavailable.');
      }
    }
  };

  const handleAllowOllamaSwitch = async (modelId: string, retryLast: boolean): Promise<void> => {
    const pending = pendingRetryRef.current;
    setOllamaFallback(null);
    await handleUpdateSettings({
      provider: 'ollama',
      ollamaDefaultModel: modelId,
      defaultModel: modelId
    });
    if (retryLast && pending) {
      pendingRetryRef.current = null;
      void sendMessageText(pending.prompt, pending.contexts, undefined, {
        provider: 'ollama',
        model: modelId
      });
    }
  };

  const handleSwitchBackToOpenRouter = async (): Promise<void> => {
    setOllamaFallback(null);
    await handleUpdateSettings({
      provider: 'openrouter',
      defaultModel: DEFAULT_SETTINGS.defaultModel
    });
  };

  const handleSend = (): void => {
    void sendMessageText(input, contexts);
  };

  const handleQuickAction = (action: QuickAction): void => {
    void sendMessageText(action.prompt, contexts);
  };

  const handleRegenerate = (): void => {
    if (activeRequestId || messages.length < 2) return;
    const lastUserIndex = [...messages].map((m) => m.role).lastIndexOf('user');
    if (lastUserIndex === -1) return;
    const lastUser = messages[lastUserIndex];
    const priorBeforeUser = messages.slice(0, lastUserIndex);
    void sendMessageText(lastUser.content, lastUser.contexts ?? contexts, priorBeforeUser);
  };

  const handleStop = (): void => {
    if (activeRequestId) {
      void window.popai.abortChat(activeRequestId);
    }
  };

  const handleCaptureSelection = async (): Promise<void> => {
    const res = await window.popai.captureSelection();
    if (!res.success && res.message) {
      setContextNotice(res.message);
    }
  };

  const handlePasteFromClipboard = async (): Promise<void> => {
    const text = await window.popai.readClipboardText();
    if (!text.trim()) {
      setContextNotice('Your clipboard is empty or does not contain text.');
      return;
    }
    const item: ContextItem = {
      id: makeId(),
      type: 'clipboard',
      label: 'Clipboard text',
      text: text.trim(),
      capturedAt: Date.now()
    };
    setContexts((prev) => [item, ...prev]);
    setContextNotice(null);
  };

  const handleCaptureScreen = async (): Promise<void> => {
    const item = await window.popai.captureScreen();
    if (item) {
      setContexts((prev) => [item, ...prev]);
      setContextNotice(null);
    }
  };

  const handleCaptureRegion = async (): Promise<void> => {
    const item = await window.popai.startRegionCapture();
    if (item) {
      setContexts((prev) => [item, ...prev]);
      setContextNotice(null);
    }
  };

  const handleCaptureWindow = async (sourceId: string, name: string): Promise<void> => {
    const item = await window.popai.captureWindowSource(sourceId, name);
    if (item) {
      setContexts((prev) => [item, ...prev]);
      setContextNotice(null);
    }
  };

  const handleRunOcr = async (item: ContextItem): Promise<void> => {
    if (!item.imageDataUrl) return;
    setOcrRunningId(item.id);
    try {
      const res = await window.popai.runOcr(item.imageDataUrl);
      if (res.text) {
        setContexts((prev) =>
          prev.map((c) => (c.id === item.id ? { ...c, ocrText: res.text } : c))
        );
      } else {
        setContextNotice('OCR completed, but no readable text was detected.');
      }
    } catch (error) {
      setContextNotice(error instanceof Error ? error.message : 'OCR failed.');
    } finally {
      setOcrRunningId(null);
    }
  };

  const handleAddManualContext = (text: string): void => {
    const item: ContextItem = {
      id: makeId(),
      type: 'manual',
      label: 'Manual context',
      text,
      capturedAt: Date.now()
    };
    setContexts((prev) => [item, ...prev]);
    setContextNotice(null);
  };

  const hasApiKey = Boolean(credentialStatus?.hasKey);

  return (
    <div
      className="popai-shell"
      style={incognito ? { borderColor: 'rgba(192, 132, 252, 0.45)' } : undefined}
    >
      <Header
        modelLabel={settings.defaultModel}
        provider={settings.provider}
        connectionStatus={connectionStatus}
        hasApiKey={hasApiKey}
        pinned={pinned}
        showHistory={showHistory}
        incognito={incognito}
        onToggleIncognito={handleToggleIncognito}
        onTogglePin={() => void window.popai.setPinned(!pinned)}
        onNewChat={handleNewChat}
        onToggleHistory={() => setShowHistory((v) => !v)}
        onOpenSettings={() => setShowSettings(true)}
        onMinimize={() => void window.popai.minimizeWindow()}
        onClose={() => void window.popai.closeWindow()}
      />

      {settings.provider === 'ollama' && (
        <div
          className="px-3 py-1 flex items-center justify-between gap-2 text-[10.5px] shrink-0 animate-fade-in"
          style={{
            background: 'rgba(52, 211, 153, 0.1)',
            borderBottom: '1px solid rgba(52, 211, 153, 0.25)',
            color: 'var(--success)'
          }}
        >
          <span className="inline-flex items-center gap-1.5 font-medium truncate">
            <HardDrive size={11} className="shrink-0" />
            Local Ollama — offline on your PC
          </span>
          <button
            type="button"
            onClick={() => void handleSwitchBackToOpenRouter()}
            className="shrink-0 underline cursor-pointer opacity-90 hover:opacity-100"
          >
            Back online
          </button>
        </div>
      )}

      {incognito && (
        <div
          className="px-3 py-1 flex items-center justify-between gap-2 text-[10.5px] shrink-0 animate-fade-in"
          style={{
            background: 'rgba(192, 132, 252, 0.12)',
            borderBottom: '1px solid rgba(192, 132, 252, 0.25)',
            color: '#d8b4fe'
          }}
        >
          <span className="inline-flex items-center gap-1.5 font-medium truncate">
            <EyeOff size={11} className="shrink-0" />
            Incognito active — nothing saved to disk
          </span>
          <button
            type="button"
            onClick={handleToggleIncognito}
            className="shrink-0 underline cursor-pointer opacity-90 hover:opacity-100"
          >
            Exit
          </button>
        </div>
      )}

      {settings.showContextPreview && (
        <ContextPreview
          items={contexts}
          notice={contextNotice}
          ocrRunningId={ocrRunningId}
          onRemove={(id) => setContexts((prev) => prev.filter((c) => c.id !== id))}
          onClearAll={() => setContexts([])}
          onRunOcr={(item) => void handleRunOcr(item)}
          onAddManualContext={handleAddManualContext}
          onPasteFromClipboard={() => void handlePasteFromClipboard()}
          onDismissNotice={() => setContextNotice(null)}
        />
      )}

      {/* Main Chat Area */}
      <main className="flex-1 overflow-y-auto px-3 py-3 flex flex-col gap-3">
        {messages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-3 gap-3 my-auto">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center"
              style={{
                background: 'var(--accent-soft)',
                border: '1px solid rgba(99, 102, 241, 0.3)',
                color: 'var(--accent)'
              }}
            >
              <Sparkles size={19} />
            </div>
            <div>
              <h1 className="text-[15px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                {APP_NAME}
              </h1>
              <p className="text-[11.5px] mt-1 m-0" style={{ color: 'var(--text-muted)' }}>
                {APP_TAGLINE}
              </p>
            </div>
            <p className="text-[11.5px] leading-relaxed m-0 max-w-[260px]" style={{ color: 'var(--text-secondary)' }}>
              Highlight text anywhere and press{' '}
              <kbd
                className="px-1.5 py-0.5 rounded text-[10px] font-mono"
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-strong)'
                }}
              >
                Ctrl+Shift+Space
              </kbd>{' '}
              or attach a screenshot below.
            </p>

            {!hasApiKey && settings.provider === 'openrouter' && (
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSettings(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-medium text-white cursor-pointer"
                  style={{ background: 'var(--accent)' }}
                >
                  <KeyRound size={12.5} />
                  Add OpenRouter API Key
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void triggerOllamaFallbackPrompt('Switch to offline local models on your PC?')
                  }
                  className="inline-flex items-center gap-1 text-[10.5px] hover:underline cursor-pointer"
                  style={{ color: 'var(--success)' }}
                >
                  <HardDrive size={11} />
                  Or use local Ollama offline
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {messages.map((msg, idx) => (
              <ChatMessageItem
                key={msg.id}
                message={msg}
                canRegenerate={msg.role === 'assistant' && idx === messages.length - 1}
                onCopy={(text) => void window.popai.writeClipboardText(text)}
                onRegenerate={handleRegenerate}
                onSwitchModel={() => openModelPicker(false)}
                onOpenSettings={() => setShowSettings(true)}
              />
            ))}

            {lastMessageFinishedAssistant && !activeRequestId && (
              <div className="flex flex-wrap gap-1.5 pt-0.5 animate-fade-in">
                {followUps.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessageText(prompt, contexts)}
                    className="px-2 py-0.5 rounded-full text-[10px] transition-colors cursor-pointer"
                    style={{
                      background: 'transparent',
                      color: 'var(--text-muted)',
                      border: '1px dashed var(--border-strong)'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.color = 'var(--accent)';
                      e.currentTarget.style.borderColor = 'var(--accent)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.color = 'var(--text-muted)';
                      e.currentTarget.style.borderColor = 'var(--border-strong)';
                    }}
                  >
                    ↳ {prompt}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        <div ref={chatEndRef} />
      </main>

      {/* Explicit Permission Offline Fallback Prompt */}
      {ollamaFallback && (
        <OfflineFallbackPrompt
          reason={ollamaFallback.reason}
          status={ollamaFallback.status}
          checking={ollamaFallback.checking}
          preferredModel={settings.ollamaDefaultModel}
          hasPendingPrompt={Boolean(pendingRetryRef.current)}
          onAllowSwitch={(modelId, retryLast) => void handleAllowOllamaSwitch(modelId, retryLast)}
          onRetryCheck={() => void triggerOllamaFallbackPrompt(ollamaFallback.reason)}
          onDismiss={() => setOllamaFallback(null)}
        />
      )}

      {/* Vision Model Guardrail */}
      {showVisionWarning && (
        <div
          className="mx-2.5 mb-1 px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-[10.5px] shrink-0 animate-fade-in"
          style={{
            background: 'rgba(251, 191, 36, 0.1)',
            border: '1px solid rgba(251, 191, 36, 0.25)',
            color: 'var(--warning)'
          }}
        >
          <span className="truncate">Active model is text-only.</span>
          <div className="flex items-center gap-1.5 shrink-0">
            {imageContextWithoutOcr && (
              <button
                type="button"
                onClick={() => void handleRunOcr(imageContextWithoutOcr)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/15 cursor-pointer"
              >
                <ScanText size={10} />
                OCR
              </button>
            )}
            <button
              type="button"
              onClick={() => openModelPicker(true)}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-white cursor-pointer"
              style={{ background: 'var(--accent)' }}
            >
              <Eye size={10} />
              Vision model
            </button>
          </div>
        </div>
      )}

      <QuickActions
        actions={smartActions}
        disabled={Boolean(activeRequestId)}
        onSelect={handleQuickAction}
      />

      <InputBar
        value={input}
        modelLabel={settings.defaultModel}
        responseStyle={settings.responseStyle}
        isStreaming={Boolean(activeRequestId)}
        lastUserPrompt={lastUserPrompt}
        focusTrigger={focusTrigger}
        onChange={setInput}
        onSend={handleSend}
        onStop={handleStop}
        onOpenCapture={() => setShowCaptureMenu(true)}
        onOpenModelPicker={() => openModelPicker(false)}
        onCycleResponseStyle={handleCycleResponseStyle}
      />

      {showModelPicker && (
        <ModelPicker
          models={models}
          selectedModel={settings.defaultModel}
          loading={modelsLoading}
          error={modelsError}
          initialVisionOnly={modelPickerVisionOnly}
          onRefresh={() => void refreshModels(settings.provider)}
          onSelect={(modelId) => void handleUpdateSettings({ defaultModel: modelId })}
          onClose={() => setShowModelPicker(false)}
        />
      )}

      {showCaptureMenu && (
        <CaptureMenu
          onCaptureSelection={() => void handleCaptureSelection()}
          onCaptureScreen={() => void handleCaptureScreen()}
          onCaptureRegion={() => void handleCaptureRegion()}
          onCaptureWindow={(id, name) => void handleCaptureWindow(id, name)}
          onClose={() => setShowCaptureMenu(false)}
        />
      )}

      {showHistory && (
        <HistoryDrawer
          conversations={conversations}
          activeId={activeConvId}
          onSelect={(id) => void handleSelectConversation(id)}
          onNewChat={handleNewChat}
          onDelete={(id) => void handleDeleteConversation(id)}
          onClearAll={async () => {
            await window.popai.clearAllConversations();
            setActiveConvId(null);
            setMessages([]);
            await refreshConversations();
          }}
          onClose={() => setShowHistory(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          credentialStatus={credentialStatus}
          connectionStatus={connectionStatus}
          shortcutStatus={shortcutStatus}
          onUpdateSettings={handleUpdateSettings}
          onSaveApiKey={async (provider, key) => {
            const status = await window.popai.setApiKey(provider, key);
            setCredentialStatus(status);
          }}
          onDeleteApiKey={async (provider) => {
            const status = await window.popai.deleteApiKey(provider);
            setCredentialStatus(status);
            setConnectionStatus(null);
          }}
          onTestConnection={async () => {
            const status = await window.popai.checkConnection(settings.provider);
            setConnectionStatus(status);
          }}
          onUpdateShortcut={async (accelerator) => {
            const res = await window.popai.updateShortcut(accelerator);
            setShortcutStatus(res);
            if (res.registered) {
              setSettings((prev) => ({ ...prev, shortcut: res.accelerator }));
            }
            return res;
          }}
          onClearAllConversations={async () => {
            await window.popai.clearAllConversations();
            setActiveConvId(null);
            setMessages([]);
            await refreshConversations();
          }}
          onClearAllData={async () => {
            await window.popai.clearAllData();
            const fresh = await window.popai.getSettings();
            setSettings(fresh);
            setCredentialStatus(await window.popai.getCredentialStatus(fresh.provider));
            setConnectionStatus(null);
            setActiveConvId(null);
            setMessages([]);
            setContexts([]);
            await refreshConversations();
          }}
          onResetBounds={() => window.popai.resetWindowBounds()}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
