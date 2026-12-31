import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Code2,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Lightbulb,
  Minus,
  PanelLeftOpen,
  PictureInPicture2,
  ScanText,
  Sparkles,
  X
} from 'lucide-react';
import {
  APP_NAME,
  APP_TAGLINE,
  DEFAULT_SETTINGS,
  PROVIDER_META,
  RESPONSE_STYLE_INSTRUCTIONS
} from '@shared/constants/defaults';
import type {
  AIModel,
  AIProviderId,
  AppSettings,
  ChatMessage,
  CloudProviderId,
  ConnectionStatus,
  ContextItem,
  Conversation,
  CredentialStatus,
  OllamaStatus,
  QuickAction,
  ResponseStyle,
  ShortcutStatus,
  ViewMode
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
import { FullSidebar } from './components/FullSidebar';
import { Header } from './components/Header';
import { HistoryDrawer } from './components/HistoryDrawer';
import { InputBar } from './components/InputBar';
import { ModelPicker } from './components/ModelPicker';
import { OfflineFallbackPrompt } from './components/OfflineFallbackPrompt';
import { QuickActions } from './components/QuickActions';
import { SettingsModal } from './components/SettingsModal';

const STYLE_ORDER: ResponseStyle[] = ['concise', 'balanced', 'detailed', 'tutor'];

function emptyCredMap(): Record<CloudProviderId, CredentialStatus | null> {
  return { openrouter: null, gemini: null, groq: null };
}

function makeId(): string {
  return crypto.randomUUID();
}

export function App(): React.JSX.Element {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [pinned, setPinned] = useState(true);
  const [credentialStatuses, setCredentialStatuses] = useState<
    Record<CloudProviderId, CredentialStatus | null>
  >(emptyCredMap);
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
  const [viewMode, setViewMode] = useState<ViewMode>('full');
  const [sidebarOpen, setSidebarOpen] = useState(true);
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

  const credentialStatusesRef = useRef<Record<CloudProviderId, CredentialStatus | null>>(
    emptyCredMap()
  );
  const lastOnlineProviderRef = useRef<CloudProviderId>('openrouter');

  activeConvIdRef.current = activeConvId;
  activeRequestIdRef.current = activeRequestId;
  settingsRef.current = settings;
  credentialStatusesRef.current = credentialStatuses;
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
      if (loaded.provider !== 'ollama') {
        lastOnlineProviderRef.current = loaded.provider;
        if (loaded.defaultModel) {
          lastOnlineModelRef.current = loaded.defaultModel;
        }
      }
      const [isPinned, mode, sc, orCred, gemCred, groqCred] = await Promise.all([
        window.popai.getPinned(),
        window.popai.getViewMode(),
        window.popai.getShortcutStatus(),
        window.popai.getCredentialStatus('openrouter'),
        window.popai.getCredentialStatus('gemini'),
        window.popai.getCredentialStatus('groq')
      ]);
      const nextCreds: Record<CloudProviderId, CredentialStatus | null> = {
        openrouter: orCred,
        gemini: gemCred,
        groq: groqCred
      };
      setPinned(isPinned);
      setViewMode(mode);
      setCredentialStatuses(nextCreds);
      credentialStatusesRef.current = nextCreds;
      setShortcutStatus(sc);
      await refreshConversations();
      void refreshModels(loaded.provider);
      if (loaded.provider === 'ollama' || nextCreds[loaded.provider]?.hasKey) {
        const status = await window.popai.checkConnection(loaded.provider);
        setConnectionStatus(status);
      }
    };
    void init();

    const unsubPin = window.popai.onPinnedChanged((p) => setPinned(p));
    const unsubMode = window.popai.onViewModeChanged((m) => setViewMode(m));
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
          settingsRef.current.provider !== 'ollama' &&
          settingsRef.current.suggestOllamaFallback &&
          isOfflineCrisisError(event.error, event.code)
        ) {
          void triggerOllamaFallbackPrompt(event.error);
        }
      }
    });

    return () => {
      unsubPin();
      unsubMode();
      unsubShown();
      unsubCtx();
      unsubStream();
    };
  }, [refreshConversations, refreshModels, triggerOllamaFallbackPrompt]);

  const handleUpdateSettings = async (partial: Partial<AppSettings>): Promise<void> => {
    const prev = settingsRef.current;
    const providerModels: Partial<Record<AIProviderId, string>> = {
      ...(prev.providerModels ?? {}),
      ...(partial.providerModels ?? {})
    };

    // Remember current model per provider so switching OpenRouter/Gemini/Groq/Ollama always restores cleanly.
    if (prev.defaultModel) {
      providerModels[prev.provider] = prev.defaultModel;
    }

    const adjusted: Partial<AppSettings> = { ...partial, providerModels };

    if (partial.provider && partial.provider !== prev.provider) {
      if (partial.provider === 'ollama') {
        if (!partial.defaultModel) {
          adjusted.defaultModel = prev.ollamaDefaultModel || '';
        }
      } else {
        lastOnlineProviderRef.current = partial.provider;
        if (!partial.defaultModel) {
          adjusted.defaultModel =
            providerModels[partial.provider] || PROVIDER_META[partial.provider].defaultModel;
        }
      }
    } else if (partial.defaultModel) {
      providerModels[prev.provider] = partial.defaultModel;
      adjusted.providerModels = providerModels;
    }

    const next = await window.popai.updateSettings(adjusted);
    setSettings(next);
    if (next.provider !== 'ollama') {
      lastOnlineProviderRef.current = next.provider;
      if (next.defaultModel) {
        lastOnlineModelRef.current = next.defaultModel;
      }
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
        if (credentialStatusesRef.current[partial.provider]?.hasKey) {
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

    if (targetProvider !== 'ollama' && !credentialStatusesRef.current[targetProvider]?.hasKey) {
      const label = PROVIDER_META[targetProvider].label;
      if (settingsRef.current.suggestOllamaFallback) {
        pendingRetryRef.current = { prompt, contexts: attachedContexts };
        void triggerOllamaFallbackPrompt(`No ${label} API key is configured.`);
      } else {
        setShowSettings(true);
        setContextNotice(`Add your ${label} API key in Settings to start chatting.`);
      }
      return;
    }

    if (targetProvider !== 'ollama') {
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
        targetProvider !== 'ollama' &&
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

  const handleSwitchBackOnline = async (): Promise<void> => {
    setOllamaFallback(null);
    const target = lastOnlineProviderRef.current || 'openrouter';
    const savedModel =
      settingsRef.current.providerModels?.[target] || PROVIDER_META[target].defaultModel;
    await handleUpdateSettings({
      provider: target,
      defaultModel: savedModel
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

  const hasApiKey =
    settings.provider === 'ollama' || Boolean(credentialStatuses[settings.provider]?.hasKey);
  const activeCloudLabel =
    settings.provider === 'ollama'
      ? PROVIDER_META[lastOnlineProviderRef.current].label
      : PROVIDER_META[settings.provider].label;
  const isFull = viewMode === 'full';
  const shortModel = settings.defaultModel.includes('/')
    ? settings.defaultModel.split('/').slice(1).join('/').replace(':free', ' · free')
    : settings.defaultModel;

  const handleSetViewMode = (mode: ViewMode): void => {
    setViewMode(mode);
    void window.popai.setViewMode(mode);
  };

  return (
    <div
      className={`popai-shell ${isFull ? '!flex-row' : ''}`}
      style={incognito ? { borderColor: 'rgba(192, 132, 252, 0.45)' } : undefined}
    >
      {isFull && sidebarOpen && (
        <FullSidebar
          conversations={conversations}
          activeId={activeConvId}
          provider={settings.provider}
          incognito={incognito}
          theme={settings.theme}
          onSelectConversation={(id) => void handleSelectConversation(id)}
          onNewChat={handleNewChat}
          onDeleteConversation={(id) => void handleDeleteConversation(id)}
          onToggleIncognito={handleToggleIncognito}
          onSwitchToPopup={() => handleSetViewMode('popup')}
          onToggleTheme={() =>
            void handleUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
          }
          onOpenSettings={() => setShowSettings(true)}
          onCollapse={() => setSidebarOpen(false)}
        />
      )}

      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        {isFull ? (
          <header
            className="app-drag flex items-center justify-between px-4 py-2.5 shrink-0 select-none"
            style={{
              background: 'var(--bg-shell)',
              borderBottom: '1px solid var(--border-subtle)'
            }}
          >
            <div className="app-no-drag flex items-center gap-2 min-w-0">
              {!sidebarOpen && (
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  title="Open sidebar"
                  aria-label="Open sidebar"
                  className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:bg-white/5"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <PanelLeftOpen size={15} />
                </button>
              )}

              <button
                type="button"
                onClick={() => openModelPicker(false)}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer hover:bg-white/5 max-w-[300px]"
                style={{ color: 'var(--text-primary)' }}
                title="Switch model (Ctrl+K)"
              >
                <span className="truncate">{shortModel || 'Select model'}</span>
                <ChevronDown size={14} style={{ color: 'var(--text-muted)' }} className="shrink-0" />
              </button>

              {settings.provider === 'ollama' && (
                <span
                  className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold shrink-0"
                  style={{
                    background: 'rgba(52, 211, 153, 0.14)',
                    color: 'var(--success)'
                  }}
                >
                  LOCAL
                </span>
              )}
            </div>

            <div className="app-no-drag flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleSetViewMode('popup')}
                title="Switch to compact Pop-Up (Ctrl+Shift+Space)"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] cursor-pointer hover:bg-white/5"
                style={{ color: 'var(--text-secondary)' }}
              >
                <PictureInPicture2 size={13} />
                <span>Pop-Up</span>
              </button>
              <button
                type="button"
                onClick={() => void window.popai.minimizeWindow()}
                title="Minimize"
                aria-label="Minimize"
                className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:bg-white/5"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Minus size={14} />
              </button>
              <button
                type="button"
                onClick={() => void window.popai.closeWindow()}
                title="Hide PopAI (keeps running in tray)"
                aria-label="Hide PopAI"
                className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:bg-red-500/15"
                style={{ color: 'var(--text-secondary)' }}
              >
                <X size={15} />
              </button>
            </div>
          </header>
        ) : (
          <Header
            modelLabel={settings.defaultModel}
            provider={settings.provider}
            connectionStatus={connectionStatus}
            hasApiKey={hasApiKey}
            pinned={pinned}
            showHistory={showHistory}
            incognito={incognito}
            onToggleIncognito={handleToggleIncognito}
            onExpandFull={() => handleSetViewMode('full')}
            onTogglePin={() => void window.popai.setPinned(!pinned)}
            onNewChat={handleNewChat}
            onToggleHistory={() => setShowHistory((v) => !v)}
            onOpenSettings={() => setShowSettings(true)}
            onMinimize={() => void window.popai.minimizeWindow()}
            onClose={() => void window.popai.closeWindow()}
          />
        )}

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
            onClick={() => void handleSwitchBackOnline()}
            className="shrink-0 underline cursor-pointer opacity-90 hover:opacity-100"
          >
            Back online ({PROVIDER_META[lastOnlineProviderRef.current].shortLabel})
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
        <div className={isFull ? 'w-full max-w-[780px] mx-auto px-4 pt-2' : ''}>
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
        </div>
      )}

      {/* Main Chat Area */}
      <main className="flex-1 overflow-y-auto px-3 py-3 flex flex-col">
        <div className={`flex flex-col gap-3 flex-1 ${isFull ? 'w-full max-w-[780px] mx-auto px-2 py-4' : ''}`}>
        {messages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-3 gap-4 my-auto">
            <div
              className={`${isFull ? 'w-12 h-12 rounded-2xl' : 'w-10 h-10 rounded-2xl'} flex items-center justify-center`}
              style={{
                background: 'var(--accent-soft)',
                border: '1px solid rgba(99, 102, 241, 0.3)',
                color: 'var(--accent)'
              }}
            >
              <Sparkles size={isFull ? 23 : 19} />
            </div>
            <div>
              <h1
                className={`${isFull ? 'text-[22px]' : 'text-[15px]'} font-semibold m-0`}
                style={{ color: 'var(--text-primary)' }}
              >
                {isFull ? 'How can I help you today?' : APP_NAME}
              </h1>
              <p className={`${isFull ? 'text-[13px]' : 'text-[11.5px]'} mt-1 m-0`} style={{ color: 'var(--text-muted)' }}>
                {APP_TAGLINE}
              </p>
            </div>

            {isFull ? (
              <div className="grid grid-cols-2 gap-2.5 w-full max-w-[560px] text-left mt-1">
                <StarterCard
                  icon={<Code2 size={15} style={{ color: 'var(--accent)' }} />}
                  title="Debug code or error"
                  subtitle="Paste a snippet or stack trace"
                  onClick={() => setInput('Help me debug this code and explain the root cause:\n\n')}
                />
                <StarterCard
                  icon={<Lightbulb size={15} style={{ color: 'var(--warning)' }} />}
                  title="Explain simply (Tutor)"
                  subtitle="Intuition first, then technical depth"
                  onClick={() => {
                    void handleUpdateSettings({ responseStyle: 'tutor' });
                    setInput('Explain this concept simply first, then technically: ');
                  }}
                />
                <StarterCard
                  icon={<ScanText size={15} style={{ color: '#38bdf8' }} />}
                  title="Capture screen region"
                  subtitle="Analyze diagrams, slides, or UI"
                  onClick={() => void handleCaptureRegion()}
                />
                <StarterCard
                  icon={<HardDrive size={15} style={{ color: 'var(--success)' }} />}
                  title="Run offline with Ollama"
                  subtitle="100% local on your PC"
                  onClick={() =>
                    void triggerOllamaFallbackPrompt('Switch to offline local models on your PC?')
                  }
                />
              </div>
            ) : (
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
            )}

            {!hasApiKey && settings.provider !== 'ollama' && (
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSettings(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-medium text-white cursor-pointer"
                  style={{ background: 'var(--accent)' }}
                >
                  <KeyRound size={12.5} />
                  Add {PROVIDER_META[settings.provider].shortLabel} API Key
                </button>
                {!isFull && (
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
                )}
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
        </div>
      </main>

      <div className={isFull ? 'w-full max-w-[780px] mx-auto px-2 pb-1' : ''}>
      {/* Explicit Permission Offline Fallback Prompt */}
      {ollamaFallback && (
        <OfflineFallbackPrompt
          reason={ollamaFallback.reason}
          onlineProviderLabel={activeCloudLabel}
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
      </div>
      </div>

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
          credentialStatuses={credentialStatuses}
          connectionStatus={connectionStatus}
          shortcutStatus={shortcutStatus}
          onUpdateSettings={handleUpdateSettings}
          onSaveApiKey={async (provider, key) => {
            const status = await window.popai.setApiKey(provider, key);
            if (provider !== 'ollama') {
              setCredentialStatuses((prev) => {
                const next = { ...prev, [provider]: status };
                credentialStatusesRef.current = next;
                return next;
              });
              void refreshModels(provider);
            }
          }}
          onDeleteApiKey={async (provider) => {
            const status = await window.popai.deleteApiKey(provider);
            if (provider !== 'ollama') {
              setCredentialStatuses((prev) => {
                const next = { ...prev, [provider]: status };
                credentialStatusesRef.current = next;
                return next;
              });
            }
            if (settings.provider === provider) {
              setConnectionStatus(null);
            }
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
            const [orCred, gemCred, groqCred] = await Promise.all([
              window.popai.getCredentialStatus('openrouter'),
              window.popai.getCredentialStatus('gemini'),
              window.popai.getCredentialStatus('groq')
            ]);
            const clearedCreds = { openrouter: orCred, gemini: gemCred, groq: groqCred };
            setCredentialStatuses(clearedCreds);
            credentialStatusesRef.current = clearedCreds;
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

function StarterCard({
  icon,
  title,
  subtitle,
  onClick
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
}): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col gap-1 p-3 rounded-xl text-left transition-colors cursor-pointer"
      style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)'
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = 'var(--accent)';
        e.currentTarget.style.background = 'var(--bg-elevated)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = 'var(--border-subtle)';
        e.currentTarget.style.background = 'var(--bg-surface)';
      }}
    >
      <div className="flex items-center gap-2">
        {icon}
        <span className="text-[12.5px] font-medium" style={{ color: 'var(--text-primary)' }}>
          {title}
        </span>
      </div>
      <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
        {subtitle}
      </span>
    </button>
  );
}
