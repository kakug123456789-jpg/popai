import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Shield,
  Sliders,
  Trash2,
  X,
  XCircle
} from 'lucide-react';
import { PROVIDER_META, RESPONSE_STYLE_INSTRUCTIONS } from '@shared/constants/defaults';
import type {
  AIProviderId,
  AppSettings,
  CloudProviderId,
  ConnectionStatus,
  CredentialStatus,
  OllamaStatus,
  ResponseStyle,
  ShortcutStatus
} from '@shared/types';

type TabId = 'ai' | 'general' | 'context' | 'privacy';

interface SettingsModalProps {
  settings: AppSettings;
  credentialStatuses: Record<CloudProviderId, CredentialStatus | null>;
  connectionStatus: ConnectionStatus | null;
  shortcutStatus: ShortcutStatus | null;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  onSaveApiKey: (provider: AIProviderId, key: string) => Promise<void>;
  onDeleteApiKey: (provider: AIProviderId) => Promise<void>;
  onTestConnection: () => Promise<void>;
  onUpdateShortcut: (accelerator: string) => Promise<ShortcutStatus>;
  onClearAllConversations: () => Promise<void>;
  onClearAllData: () => Promise<void>;
  onResetBounds: () => Promise<void>;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  credentialStatuses,
  connectionStatus,
  shortcutStatus,
  onUpdateSettings,
  onSaveApiKey,
  onDeleteApiKey,
  onTestConnection,
  onUpdateShortcut,
  onClearAllConversations,
  onClearAllData,
  onResetBounds,
  onClose
}: SettingsModalProps): React.JSX.Element {
  const [tab, setTab] = useState<TabId>('ai');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [ollamaUrlInput, setOllamaUrlInput] = useState(settings.ollamaBaseUrl);
  const [ollamaStatus, setOllamaStatus] = useState<OllamaStatus | null>(null);
  const [checkingOllama, setCheckingOllama] = useState(false);
  const [shortcutInput, setShortcutInput] = useState(settings.shortcut);
  const [shortcutMsg, setShortcutMsg] = useState<string | null>(null);

  useEffect(() => {
    setOllamaUrlInput(settings.ollamaBaseUrl);
  }, [settings.ollamaBaseUrl]);

  useEffect(() => {
    setShortcutInput(settings.shortcut);
  }, [settings.shortcut]);

  const handleCheckOllama = async (): Promise<void> => {
    setCheckingOllama(true);
    try {
      const normalized = ollamaUrlInput.trim() || settings.ollamaBaseUrl;
      await onUpdateSettings({ ollamaBaseUrl: normalized });
      const res = await window.popai.getOllamaStatus(normalized);
      setOllamaStatus(res);
      if (res.running && res.models.length > 0 && !settings.ollamaDefaultModel) {
        await onUpdateSettings({ ollamaDefaultModel: res.models[0].id });
      }
    } finally {
      setCheckingOllama(false);
    }
  };

  const activeCloudProvider: CloudProviderId | null =
    settings.provider === 'ollama' ? null : settings.provider;
  const activeCloudMeta = activeCloudProvider ? PROVIDER_META[activeCloudProvider] : null;
  const credentialStatus = activeCloudProvider ? credentialStatuses[activeCloudProvider] : null;

  const handleSaveKey = async (): Promise<void> => {
    setKeyError(null);
    if (!activeCloudProvider) return;
    if (!apiKeyInput.trim()) {
      setKeyError('Enter your API key first.');
      return;
    }
    setSavingKey(true);
    try {
      await onSaveApiKey(activeCloudProvider, apiKeyInput.trim());
      setApiKeyInput('');
      await onTestConnection();
    } catch (error) {
      setKeyError(error instanceof Error ? error.message : 'Failed to save API key.');
    } finally {
      setSavingKey(false);
    }
  };

  const handleTest = async (): Promise<void> => {
    setTesting(true);
    try {
      await onTestConnection();
    } finally {
      setTesting(false);
    }
  };

  const handleSaveShortcut = async (): Promise<void> => {
    const res = await onUpdateShortcut(shortcutInput);
    if (res.registered) {
      setShortcutMsg(`Shortcut active: ${res.accelerator}`);
    } else {
      setShortcutMsg(res.error || 'Could not register shortcut.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col animate-fade-in"
      style={{ background: 'var(--bg-shell)' }}
    >
      <div
        className="app-drag flex items-center justify-between px-3 py-2 shrink-0"
        style={{
          background: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border-subtle)'
        }}
      >
        <span className="text-[12.5px] font-semibold">PopAI Settings</span>
        <button
          type="button"
          onClick={onClose}
          className="app-no-drag p-1 rounded hover:bg-white/5 cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
          aria-label="Close settings"
        >
          <X size={14} />
        </button>
      </div>

      {/* Tabs */}
      <div
        className="flex items-center gap-1 px-2.5 py-1.5 shrink-0"
        style={{
          background: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border-subtle)'
        }}
      >
        <TabButton active={tab === 'ai'} onClick={() => setTab('ai')} icon={<KeyRound size={11.5} />}>
          AI & Keys
        </TabButton>
        <TabButton
          active={tab === 'general'}
          onClick={() => setTab('general')}
          icon={<Sliders size={11.5} />}
        >
          General
        </TabButton>
        <TabButton
          active={tab === 'context'}
          onClick={() => setTab('context')}
          icon={<Eye size={11.5} />}
        >
          Context
        </TabButton>
        <TabButton
          active={tab === 'privacy'}
          onClick={() => setTab('privacy')}
          icon={<Shield size={11.5} />}
        >
          Privacy
        </TabButton>
      </div>

      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3 text-[12px]">
        {tab === 'ai' && (
          <>
            <Section title="AI Provider">
              <select
                value={settings.provider}
                onChange={(e) =>
                  void onUpdateSettings({ provider: e.target.value as AIProviderId })
                }
                className="w-full rounded-lg px-2.5 py-1.5 text-[12px] outline-none"
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-strong)',
                  color: 'var(--text-primary)'
                }}
              >
                <option value="openrouter">OpenRouter (Cloud Gateway)</option>
                <option value="gemini">Google Gemini (Cloud API)</option>
                <option value="groq">Groq (Fast Cloud API)</option>
                <option value="ollama">Ollama (Local Offline)</option>
              </select>

              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                {(['openrouter', 'gemini', 'groq'] as CloudProviderId[]).map((pid) => {
                  const configured = Boolean(credentialStatuses[pid]?.hasKey);
                  const active = settings.provider === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => void onUpdateSettings({ provider: pid })}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] cursor-pointer transition-colors"
                      style={{
                        background: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                        color: active ? 'var(--accent)' : 'var(--text-secondary)',
                        border: active
                          ? '1px solid var(--accent)'
                          : '1px solid var(--border-subtle)'
                      }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ background: configured ? 'var(--success)' : 'var(--text-muted)' }}
                      />
                      {PROVIDER_META[pid].shortLabel}
                    </button>
                  );
                })}
              </div>
              {activeCloudMeta && (
                <p className="text-[10.5px] m-0" style={{ color: 'var(--text-muted)' }}>
                  {activeCloudMeta.description}
                </p>
              )}
            </Section>

            {activeCloudProvider && activeCloudMeta && (
            <Section title={`${activeCloudMeta.label} API Key (Encrypted via safeStorage)`}>
              {credentialStatus?.hasKey ? (
                <div
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg"
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono truncate" style={{ color: 'var(--text-primary)' }}>
                      {credentialStatus.maskedKey}
                    </div>
                    <div className="text-[10px]" style={{ color: 'var(--success)' }}>
                      Stored securely in OS vault
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDeleteApiKey(activeCloudProvider)}
                    className="p-1.5 rounded hover:bg-red-500/15 cursor-pointer"
                    style={{ color: 'var(--danger)' }}
                    title="Delete stored key"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ) : (
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  No {activeCloudMeta.label} key configured yet. Keys are encrypted by Windows DPAPI and never exposed to the UI.
                </div>
              )}

              <div className="flex items-center gap-1.5 mt-1">
                <div
                  className="flex-1 flex items-center gap-1.5 px-2 py-1.5 rounded-lg"
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-strong)'
                  }}
                >
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder={
                      credentialStatus?.hasKey
                        ? 'Replace API key…'
                        : activeCloudMeta.keyPlaceholder
                    }
                    className="w-full bg-transparent text-[11.5px] outline-none"
                    style={{ color: 'var(--text-primary)' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    className="opacity-70 hover:opacity-100 cursor-pointer"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={savingKey}
                  onClick={() => void handleSaveKey()}
                  className="px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium text-white cursor-pointer disabled:opacity-50"
                  style={{ background: 'var(--accent)' }}
                >
                  {savingKey ? 'Saving…' : 'Save'}
                </button>
              </div>

              {keyError && (
                <div className="text-[11px]" style={{ color: 'var(--danger)' }}>
                  {keyError}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void window.popai.openExternal(activeCloudMeta.keyUrl)}
                  className="inline-flex items-center gap-1 text-[11px] hover:underline cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  Get {activeCloudMeta.shortLabel} key
                  <ExternalLink size={10.5} />
                </button>
                <button
                  type="button"
                  disabled={testing || !credentialStatus?.hasKey}
                  onClick={() => void handleTest()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] cursor-pointer disabled:opacity-40"
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                >
                  {testing && <Loader2 size={11} className="animate-spin" />}
                  Test connection
                </button>
              </div>

              {connectionStatus && (
                <div
                  className="flex items-center gap-1.5 text-[11px] mt-1"
                  style={{
                    color: connectionStatus.ok ? 'var(--success)' : 'var(--danger)'
                  }}
                >
                  {connectionStatus.ok ? <CheckCircle2 size={12.5} /> : <XCircle size={12.5} />}
                  <span>{connectionStatus.message}</span>
                </div>
              )}
            </Section>
            )}

            <Section title="Offline Backup (Local Ollama)">
              <p className="text-[10.5px] m-0 leading-snug" style={{ color: 'var(--text-muted)' }}>
                Runs 100% locally on your PC with no API key or internet required. PopAI always asks your permission before switching.
              </p>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={ollamaUrlInput}
                  onChange={(e) => setOllamaUrlInput(e.target.value)}
                  placeholder="http://127.0.0.1:11434"
                  className="flex-1 rounded-lg px-2 py-1.5 text-[11px] outline-none"
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-strong)',
                    color: 'var(--text-primary)'
                  }}
                />
                <button
                  type="button"
                  disabled={checkingOllama}
                  onClick={() => void handleCheckOllama()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] cursor-pointer disabled:opacity-50"
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                >
                  {checkingOllama && <Loader2 size={11} className="animate-spin" />}
                  Check
                </button>
              </div>

              {ollamaStatus && (
                <div
                  className="text-[10.5px] leading-snug flex flex-col gap-1"
                  style={{
                    color:
                      ollamaStatus.running && ollamaStatus.models.length > 0
                        ? 'var(--success)'
                        : 'var(--warning)'
                  }}
                >
                  <span>
                    {ollamaStatus.running && ollamaStatus.models.length > 0
                      ? `Ollama running — ${ollamaStatus.models.length} local model${ollamaStatus.models.length === 1 ? '' : 's'} detected.`
                      : ollamaStatus.error}
                  </span>
                  {ollamaStatus.models.length > 0 && (
                    <select
                      value={settings.ollamaDefaultModel || ollamaStatus.models[0].id}
                      onChange={(e) =>
                        void onUpdateSettings({
                          ollamaDefaultModel: e.target.value,
                          ...(settings.provider === 'ollama'
                            ? { defaultModel: e.target.value }
                            : {})
                        })
                      }
                      className="rounded-md px-2 py-1 text-[11px] outline-none"
                      style={{
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)'
                      }}
                    >
                      {ollamaStatus.models.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <ToggleRow
                label="Ask permission to switch to Ollama if online AI fails"
                checked={settings.suggestOllamaFallback}
                onChange={(v) => void onUpdateSettings({ suggestOllamaFallback: v })}
              />
            </Section>

            <Section title="Response Style">
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(RESPONSE_STYLE_INSTRUCTIONS) as ResponseStyle[]).map((styleKey) => {
                  const info = RESPONSE_STYLE_INSTRUCTIONS[styleKey];
                  const active = settings.responseStyle === styleKey;
                  return (
                    <button
                      key={styleKey}
                      type="button"
                      onClick={() => void onUpdateSettings({ responseStyle: styleKey })}
                      className="text-left px-2 py-1.5 rounded-lg cursor-pointer transition-colors"
                      style={{
                        background: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                        border: active
                          ? '1px solid var(--accent)'
                          : '1px solid var(--border-subtle)'
                      }}
                    >
                      <div
                        className="text-[11px] font-medium"
                        style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
                      >
                        {info.label}
                      </div>
                      <div className="text-[9.5px]" style={{ color: 'var(--text-muted)' }}>
                        {info.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </Section>

            <Section title="Generation Parameters">
              <div className="flex flex-col gap-2">
                <label className="flex items-center justify-between text-[11.5px]">
                  <span style={{ color: 'var(--text-secondary)' }}>
                    Temperature: {settings.temperature.toFixed(1)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.1}
                    value={settings.temperature}
                    onChange={(e) =>
                      void onUpdateSettings({ temperature: parseFloat(e.target.value) })
                    }
                    className="w-32"
                  />
                </label>

                <label className="flex items-center justify-between text-[11.5px]">
                  <span style={{ color: 'var(--text-secondary)' }}>Max tokens</span>
                  <input
                    type="number"
                    min={256}
                    max={8192}
                    step={128}
                    value={settings.maxTokens}
                    onChange={(e) =>
                      void onUpdateSettings({ maxTokens: Number(e.target.value) || 1536 })
                    }
                    className="w-24 rounded px-2 py-1 text-right outline-none"
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)'
                    }}
                  />
                </label>
              </div>
            </Section>
          </>
        )}

        {tab === 'general' && (
          <>
            <Section title="Appearance">
              <div className="flex gap-2">
                {(['dark', 'light'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => void onUpdateSettings({ theme: t })}
                    className="flex-1 py-1.5 rounded-lg capitalize text-[11.5px] cursor-pointer"
                    style={{
                      background: settings.theme === t ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                      color: settings.theme === t ? 'var(--accent)' : 'var(--text-secondary)',
                      border:
                        settings.theme === t
                          ? '1px solid var(--accent)'
                          : '1px solid var(--border-subtle)'
                    }}
                  >
                    {t} theme
                  </button>
                ))}
              </div>
            </Section>

            <Section title="Global Keyboard Shortcut">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={shortcutInput}
                  onChange={(e) => setShortcutInput(e.target.value)}
                  className="flex-1 rounded-lg px-2 py-1.5 text-[11.5px] outline-none"
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-strong)',
                    color: 'var(--text-primary)'
                  }}
                />
                <button
                  type="button"
                  onClick={() => void handleSaveShortcut()}
                  className="px-2.5 py-1.5 rounded-lg text-[11.5px] text-white cursor-pointer"
                  style={{ background: 'var(--accent)' }}
                >
                  Apply
                </button>
              </div>
              <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                {shortcutMsg ||
                  (shortcutStatus?.registered
                    ? `Active: ${shortcutStatus.accelerator}`
                    : shortcutStatus?.error || 'Use Electron format, e.g. CommandOrControl+Shift+Space')}
              </div>
            </Section>

            <Section title="Floating Window">
              <button
                type="button"
                onClick={() => void onResetBounds()}
                className="px-2.5 py-1.5 rounded-lg text-[11.5px] cursor-pointer w-fit"
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)'
                }}
              >
                Reset window size & position
              </button>
              <ToggleRow
                label="Launch PopAI at Windows login"
                checked={settings.openAtLogin}
                onChange={(v) => void onUpdateSettings({ openAtLogin: v })}
              />
            </Section>

            <Section title="In-App Shortcuts">
              <div className="grid grid-cols-2 gap-y-1 text-[10.5px]" style={{ color: 'var(--text-secondary)' }}>
                <span><kbd className="font-mono">Ctrl+K</kbd> Model picker</span>
                <span><kbd className="font-mono">Ctrl+N</kbd> New chat</span>
                <span><kbd className="font-mono">Ctrl+H</kbd> Chat history</span>
                <span><kbd className="font-mono">Ctrl+I</kbd> Incognito mode</span>
                <span><kbd className="font-mono">Ctrl+,</kbd> Settings</span>
                <span><kbd className="font-mono">↑</kbd> Recall last prompt</span>
                <span><kbd className="font-mono">Esc</kbd> Close / Stop / Hide</span>
              </div>
            </Section>
          </>
        )}

        {tab === 'context' && (
          <Section title="Context Acquisition">
            <ToggleRow
              label="Auto-capture selected text on shortcut"
              checked={settings.autoCaptureSelection}
              onChange={(v) => void onUpdateSettings({ autoCaptureSelection: v })}
            />
            <ToggleRow
              label="Restore clipboard after capturing selection"
              checked={settings.restoreClipboard}
              onChange={(v) => void onUpdateSettings({ restoreClipboard: v })}
            />
            <ToggleRow
              label="Always show context preview before sending"
              checked={settings.showContextPreview}
              onChange={(v) => void onUpdateSettings({ showContextPreview: v })}
            />
            <label className="flex items-center justify-between text-[11.5px] pt-1">
              <span style={{ color: 'var(--text-secondary)' }}>Max history msgs per prompt</span>
              <input
                type="number"
                min={2}
                max={40}
                value={settings.maxConversationMessagesInPrompt}
                onChange={(e) =>
                  void onUpdateSettings({
                    maxConversationMessagesInPrompt: Number(e.target.value) || 20
                  })
                }
                className="w-16 rounded px-2 py-1 text-right outline-none"
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)'
                }}
              />
            </label>
          </Section>
        )}

        {tab === 'privacy' && (
          <>
            <Section title="Data Retention">
              <ToggleRow
                label="Save conversations locally in SQLite"
                checked={settings.saveConversationHistory}
                onChange={(v) => void onUpdateSettings({ saveConversationHistory: v })}
              />
              <p className="text-[10.5px] m-0 leading-snug" style={{ color: 'var(--text-muted)' }}>
                Tip: click the <strong style={{ color: '#d8b4fe' }}>Incognito (eye-off)</strong> button in the header or press <kbd className="font-mono">Ctrl+I</kbd> for a temporary zero-history session that is cleared the moment you exit it.
              </p>
              <p className="text-[10.5px] m-0 leading-snug" style={{ color: 'var(--text-muted)' }}>
                PopAI never monitors your screen in the background, never stores raw screenshots in SQLite, and sends zero telemetry.
              </p>
            </Section>

            <Section title="Clear Local Data">
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => void onClearAllConversations()}
                  className="px-3 py-1.5 rounded-lg text-[11.5px] text-left cursor-pointer"
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--danger)'
                  }}
                >
                  Clear all chat history
                </button>
                <button
                  type="button"
                  onClick={() => void onClearAllData()}
                  className="px-3 py-1.5 rounded-lg text-[11.5px] text-left cursor-pointer"
                  style={{
                    background: 'rgba(248, 113, 113, 0.1)',
                    border: '1px solid rgba(248, 113, 113, 0.3)',
                    color: 'var(--danger)'
                  }}
                >
                  Reset PopAI (delete keys, history & settings)
                </button>
              </div>
            </Section>
          </>
        )}
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  children
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors"
      style={{
        background: active ? 'var(--accent-soft)' : 'transparent',
        color: active ? 'var(--accent)' : 'var(--text-secondary)'
      }}
    >
      {icon}
      {children}
    </button>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <div
      className="rounded-xl p-3 flex flex-col gap-2"
      style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)'
      }}
    >
      <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
        {title}
      </div>
      {children}
    </div>
  );
}

function ToggleRow({
  label,
  checked,
  onChange
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}): React.JSX.Element {
  return (
    <label className="flex items-center justify-between gap-2 text-[11.5px] cursor-pointer">
      <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-indigo-500 w-3.5 h-3.5"
      />
    </label>
  );
}
