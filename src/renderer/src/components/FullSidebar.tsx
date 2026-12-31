import { useMemo, useState } from 'react';
import {
  EyeOff,
  HardDrive,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PictureInPicture2,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  Trash2,
  Wifi
} from 'lucide-react';
import { APP_NAME, PROVIDER_META } from '@shared/constants/defaults';
import type { AIProviderId, Conversation } from '@shared/types';

interface FullSidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  provider: AIProviderId;
  incognito: boolean;
  theme: 'dark' | 'light';
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string) => void;
  onToggleIncognito: () => void;
  onSwitchToPopup: () => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onCollapse: () => void;
}

function groupConversations(items: Conversation[]): Array<{ label: string; items: Conversation[] }> {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const sevenDaysAgo = startOfToday - 7 * 24 * 60 * 60 * 1000;

  const today: Conversation[] = [];
  const week: Conversation[] = [];
  const older: Conversation[] = [];

  for (const conv of items) {
    if (conv.updatedAt >= startOfToday) {
      today.push(conv);
    } else if (conv.updatedAt >= sevenDaysAgo) {
      week.push(conv);
    } else {
      older.push(conv);
    }
  }

  return [
    { label: 'Today', items: today },
    { label: 'Previous 7 days', items: week },
    { label: 'Older', items: older }
  ].filter((g) => g.items.length > 0);
}

export function FullSidebar({
  conversations,
  activeId,
  provider,
  incognito,
  theme,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  onToggleIncognito,
  onSwitchToPopup,
  onToggleTheme,
  onOpenSettings,
  onCollapse
}: FullSidebarProps): React.JSX.Element {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.title.toLowerCase().includes(q));
  }, [conversations, query]);

  const groups = useMemo(() => groupConversations(filtered), [filtered]);

  return (
    <aside
      className="w-[260px] shrink-0 h-full flex flex-col select-none"
      style={{
        background: 'var(--bg-surface)',
        borderRight: '1px solid var(--border-subtle)'
      }}
    >
      {/* Top brand row */}
      <div className="app-drag flex items-center justify-between px-3 pt-3 pb-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
            style={{ background: 'var(--accent)' }}
          >
            <Sparkles size={14} className="text-white" />
          </div>
          <span
            className="text-[14px] font-semibold tracking-tight truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            {APP_NAME}
          </span>
        </div>

        <button
          type="button"
          onClick={onCollapse}
          title="Collapse sidebar"
          aria-label="Collapse sidebar"
          className="app-no-drag w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer hover:bg-white/5"
          style={{ color: 'var(--text-secondary)' }}
        >
          <PanelLeftClose size={15} />
        </button>
      </div>

      {/* New Chat & Search */}
      <div className="px-2.5 pb-2 flex flex-col gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onNewChat}
          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[12.5px] font-medium transition-colors cursor-pointer"
          style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-primary)'
          }}
        >
          <Plus size={14} style={{ color: 'var(--accent)' }} />
          <span>New chat</span>
          <span className="ml-auto text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
            Ctrl+N
          </span>
        </button>

        <div
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg"
          style={{
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)'
          }}
        >
          <Search size={12} style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chats…"
            className="w-full bg-transparent text-[11.5px] outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
        </div>
      </div>

      {/* Conversation list */}
      <div className="flex-1 overflow-y-auto px-2 py-1 flex flex-col gap-3">
        {groups.length === 0 ? (
          <div className="px-3 py-8 text-center text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            {query ? 'No matching chats.' : 'Your conversations appear here.'}
          </div>
        ) : (
          groups.map((group) => (
            <div key={group.label} className="flex flex-col gap-0.5">
              <div
                className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                {group.label}
              </div>
              {group.items.map((conv) => {
                const active = conv.id === activeId;
                return (
                  <div
                    key={conv.id}
                    onClick={() => onSelectConversation(conv.id)}
                    className="group flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer transition-colors"
                    style={{
                      background: active ? 'var(--accent-soft)' : 'transparent',
                      color: active ? 'var(--text-primary)' : 'var(--text-secondary)'
                    }}
                    onMouseEnter={(e) => {
                      if (!active) e.currentTarget.style.background = 'var(--bg-hover)';
                    }}
                    onMouseLeave={(e) => {
                      if (!active) e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    <MessageSquare
                      size={12.5}
                      className="shrink-0 opacity-75"
                      style={{ color: active ? 'var(--accent)' : undefined }}
                    />
                    <span className="flex-1 text-[12px] truncate">{conv.title}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteConversation(conv.id);
                      }}
                      title="Delete chat"
                      aria-label={`Delete ${conv.title}`}
                      className="p-0.5 rounded opacity-0 group-hover:opacity-80 hover:!opacity-100 hover:bg-red-500/15 cursor-pointer"
                      style={{ color: 'var(--danger)' }}
                    >
                      <Trash2 size={11.5} />
                    </button>
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* Bottom utility controls */}
      <div
        className="p-2 flex flex-col gap-1 shrink-0"
        style={{ borderTop: '1px solid var(--border-subtle)' }}
      >
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11.5px] transition-colors cursor-pointer hover:bg-white/5"
          style={{
            color: provider === 'ollama' ? 'var(--success)' : 'var(--text-secondary)'
          }}
        >
          {provider === 'ollama' ? <HardDrive size={13} /> : <Wifi size={13} />}
          <span className="truncate font-medium">
            {provider === 'ollama'
              ? 'Local Ollama (Offline)'
              : `${PROVIDER_META[provider].label} (Cloud)`}
          </span>
        </button>

        <div className="flex items-center justify-between gap-1 px-0.5">
          <button
            type="button"
            onClick={onToggleIncognito}
            title={incognito ? 'Exit Incognito mode' : 'Incognito mode (Ctrl+I)'}
            className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] cursor-pointer transition-colors"
            style={{
              background: incognito ? 'rgba(192, 132, 252, 0.16)' : 'transparent',
              color: incognito ? '#d8b4fe' : 'var(--text-secondary)'
            }}
          >
            <EyeOff size={13} />
            <span>Incognito</span>
          </button>

          <button
            type="button"
            onClick={onSwitchToPopup}
            title="Switch to compact Pop-Up mode"
            aria-label="Switch to Pop-Up mode"
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer hover:bg-white/5"
            style={{ color: 'var(--text-secondary)' }}
          >
            <PictureInPicture2 size={14} />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            aria-label="Toggle theme"
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer hover:bg-white/5"
            style={{ color: 'var(--text-secondary)' }}
          >
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title="Settings (Ctrl+,)"
            aria-label="Settings"
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer hover:bg-white/5"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Settings size={14} />
          </button>
        </div>
      </div>
    </aside>
  );
}
