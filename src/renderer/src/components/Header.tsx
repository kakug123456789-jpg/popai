import {
  EyeOff,
  History,
  Maximize2,
  Minus,
  Pin,
  PinOff,
  Settings,
  Sparkles,
  SquarePen,
  X
} from 'lucide-react';
import { APP_NAME } from '@shared/constants/defaults';
import type { AIProviderId, ConnectionStatus } from '@shared/types';

interface HeaderProps {
  modelLabel: string;
  provider?: AIProviderId;
  connectionStatus: ConnectionStatus | null;
  hasApiKey: boolean;
  pinned: boolean;
  showHistory: boolean;
  incognito: boolean;
  onToggleIncognito: () => void;
  onExpandFull?: () => void;
  onTogglePin: () => void;
  onNewChat: () => void;
  onToggleHistory: () => void;
  onOpenSettings: () => void;
  onMinimize: () => void;
  onClose: () => void;
}

export function Header({
  modelLabel,
  provider = 'openrouter',
  connectionStatus,
  hasApiKey,
  pinned,
  showHistory,
  incognito,
  onToggleIncognito,
  onExpandFull,
  onTogglePin,
  onNewChat,
  onToggleHistory,
  onOpenSettings,
  onMinimize,
  onClose
}: HeaderProps): React.JSX.Element {
  const isLocal = provider === 'ollama';
  const statusColor = isLocal
    ? connectionStatus?.ok !== false
      ? 'var(--success)'
      : 'var(--danger)'
    : !hasApiKey
      ? 'var(--warning)'
      : connectionStatus?.ok
        ? 'var(--success)'
        : connectionStatus === null
          ? 'var(--text-muted)'
          : 'var(--danger)';

  const statusTitle = isLocal
    ? connectionStatus?.message || 'Running locally via Ollama (offline)'
    : !hasApiKey
      ? 'No API key set — click Settings'
      : connectionStatus?.message || 'Ready';

  const shortModel = modelLabel.includes('/')
    ? modelLabel.split('/').slice(1).join('/')
    : modelLabel;

  return (
    <header
      className="app-drag flex items-center justify-between px-3 py-2 shrink-0 select-none"
      style={{
        background: 'var(--bg-surface)',
        borderBottom: '1px solid var(--border-subtle)'
      }}
    >
      <div className="flex items-center gap-2 min-w-0">
        <div
          className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: 'var(--accent)' }}
        >
          <Sparkles size={13} className="text-white" />
        </div>
        <div className="min-w-0 flex items-center gap-1.5">
          <span
            className="text-[13px] font-semibold tracking-tight shrink-0"
            style={{ color: 'var(--text-primary)' }}
          >
            {APP_NAME}
          </span>
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ background: statusColor }}
            title={statusTitle}
          />
          {isLocal && (
            <span
              className="text-[9px] px-1 py-0.2 rounded font-semibold shrink-0"
              style={{
                background: 'rgba(52, 211, 153, 0.14)',
                color: 'var(--success)'
              }}
              title="Running 100% locally via Ollama"
            >
              LOCAL
            </span>
          )}
          <span
            className="text-[10.5px] truncate max-w-[100px]"
            style={{ color: 'var(--text-muted)' }}
            title={modelLabel}
          >
            {shortModel}
          </span>
        </div>
      </div>

      <div className="app-no-drag flex items-center gap-0.5 shrink-0">
        <IconButton
          title={
            incognito
              ? 'Exit Incognito mode (currently not saving history)'
              : 'Enable Incognito mode (no history saved) · Ctrl+I'
          }
          onClick={onToggleIncognito}
          active={incognito}
          accentColor={incognito ? '#c084fc' : undefined}
          accentBg={incognito ? 'rgba(192, 132, 252, 0.16)' : undefined}
        >
          <EyeOff size={13.5} />
        </IconButton>
        <IconButton title="New chat" onClick={onNewChat}>
          <SquarePen size={13.5} />
        </IconButton>
        <IconButton title="Chat history" onClick={onToggleHistory} active={showHistory}>
          <History size={13.5} />
        </IconButton>
        {onExpandFull && (
          <IconButton title="Open full ChatGPT-style workspace" onClick={onExpandFull}>
            <Maximize2 size={12.5} />
          </IconButton>
        )}
        <IconButton title="Settings" onClick={onOpenSettings}>
          <Settings size={13.5} />
        </IconButton>
        <IconButton
          title={pinned ? 'Unpin window' : 'Pin always on top'}
          onClick={onTogglePin}
          active={pinned}
        >
          {pinned ? <Pin size={13.5} /> : <PinOff size={13.5} />}
        </IconButton>
        <IconButton title="Minimize" onClick={onMinimize}>
          <Minus size={13.5} />
        </IconButton>
        <IconButton title="Hide PopAI (runs in tray)" onClick={onClose} danger>
          <X size={14} />
        </IconButton>
      </div>
    </header>
  );
}

function IconButton({
  title,
  onClick,
  active,
  danger,
  accentColor,
  accentBg,
  children
}: {
  title: string;
  onClick: () => void;
  active?: boolean;
  danger?: boolean;
  accentColor?: string;
  accentBg?: string;
  children: React.ReactNode;
}): React.JSX.Element {
  const restingColor = active
    ? (accentColor ?? 'var(--accent)')
    : 'var(--text-secondary)';
  const restingBg = active ? (accentBg ?? 'var(--accent-soft)') : 'transparent';

  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      onClick={onClick}
      className="w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer"
      style={{
        color: restingColor,
        background: restingBg
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = danger
          ? 'rgba(248, 113, 113, 0.16)'
          : 'var(--bg-hover)';
        if (danger) e.currentTarget.style.color = 'var(--danger)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = restingBg;
        e.currentTarget.style.color = restingColor;
      }}
    >
      {children}
    </button>
  );
}
