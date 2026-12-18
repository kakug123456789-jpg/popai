import { MessageSquare, Plus, Trash2, X } from 'lucide-react';
import type { Conversation } from '@shared/types';

interface HistoryDrawerProps {
  conversations: Conversation[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

export function HistoryDrawer({
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onDelete,
  onClearAll,
  onClose
}: HistoryDrawerProps): React.JSX.Element {
  return (
    <div
      className="fixed inset-0 z-30 flex flex-col animate-fade-in"
      style={{ background: 'var(--bg-shell)' }}
    >
      <div
        className="app-drag flex items-center justify-between px-3 py-2 shrink-0"
        style={{
          background: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border-subtle)'
        }}
      >
        <span className="text-[12.5px] font-semibold">Conversations</span>
        <div className="app-no-drag flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onClose();
            }}
            className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-white cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            <Plus size={12} />
            New
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-white/5 cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
            aria-label="Close history"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1">
        {conversations.length === 0 ? (
          <div className="py-12 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
            No saved conversations yet.
          </div>
        ) : (
          conversations.map((conv) => {
            const active = conv.id === activeId;
            return (
              <div
                key={conv.id}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer group transition-colors"
                style={{
                  background: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  border: active
                    ? '1px solid var(--accent)'
                    : '1px solid var(--border-subtle)'
                }}
                onClick={() => {
                  onSelect(conv.id);
                  onClose();
                }}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <MessageSquare size={12.5} style={{ color: 'var(--accent)' }} className="shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                      {conv.title}
                    </div>
                    <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {conv.messageCount ?? 0} msgs · {new Date(conv.updatedAt).toLocaleDateString()}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(conv.id);
                  }}
                  className="p-1 rounded opacity-50 group-hover:opacity-100 hover:bg-red-500/15 cursor-pointer"
                  style={{ color: 'var(--danger)' }}
                  title="Delete conversation"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            );
          })
        )}
      </div>

      {conversations.length > 0 && (
        <div
          className="px-3 py-2 flex justify-end"
          style={{ borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-surface)' }}
        >
          <button
            type="button"
            onClick={onClearAll}
            className="text-[11px] hover:underline cursor-pointer"
            style={{ color: 'var(--danger)' }}
          >
            Clear all conversations
          </button>
        </div>
      )}
    </div>
  );
}
