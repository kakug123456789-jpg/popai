import { useMemo, useState } from 'react';
import { Check, Eye, Loader2, RefreshCw, Search, X } from 'lucide-react';
import type { AIModel } from '@shared/types';

interface ModelPickerProps {
  models: AIModel[];
  selectedModel: string;
  loading: boolean;
  error: string | null;
  initialVisionOnly?: boolean;
  onRefresh: () => void;
  onSelect: (modelId: string) => void;
  onClose: () => void;
}

export function ModelPicker({
  models,
  selectedModel,
  loading,
  error,
  initialVisionOnly = false,
  onRefresh,
  onSelect,
  onClose
}: ModelPickerProps): React.JSX.Element {
  const [query, setQuery] = useState('');
  const [freeOnly, setFreeOnly] = useState(true);
  const [visionOnly, setVisionOnly] = useState(initialVisionOnly);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return models.filter((m) => {
      if (freeOnly && !m.isFree) return false;
      if (visionOnly && !m.supportsVision) return false;
      if (!q) return true;
      return m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q);
    });
  }, [models, query, freeOnly, visionOnly]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3"
      style={{ background: 'rgba(0,0,0,0.55)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[360px] max-h-[82%] flex flex-col rounded-xl overflow-hidden animate-fade-in"
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-shell)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-3 py-2"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <span className="text-[12.5px] font-semibold">Select AI Model</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onRefresh}
              className="p-1 rounded hover:bg-white/5 cursor-pointer"
              title="Refresh models from OpenRouter"
              style={{ color: 'var(--text-secondary)' }}
            >
              <RefreshCw size={12.5} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-white/5 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <X size={13.5} />
            </button>
          </div>
        </div>

        <div className="p-2 flex flex-col gap-2" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
          <div
            className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg"
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <Search size={12.5} style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search models…"
              className="bg-transparent text-[12px] outline-none w-full"
              style={{ color: 'var(--text-primary)' }}
              autoFocus
            />
          </div>

          <div className="flex items-center gap-1.5 text-[10.5px]">
            <FilterChip active={freeOnly} onClick={() => setFreeOnly((v) => !v)}>
              Free only
            </FilterChip>
            <FilterChip active={visionOnly} onClick={() => setVisionOnly((v) => !v)}>
              <Eye size={10} />
              Vision
            </FilterChip>
            <span className="ml-auto" style={{ color: 'var(--text-muted)' }}>
              {filtered.length} models
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-1.5 flex flex-col gap-1">
          {loading && models.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-8 text-[12px]" style={{ color: 'var(--text-muted)' }}>
              <Loader2 size={14} className="animate-spin" />
              Fetching models…
            </div>
          ) : error && models.length === 0 ? (
            <div className="p-3 text-[11.5px] leading-snug" style={{ color: 'var(--danger)' }}>
              {error}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-6 text-center text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
              No matching models. Try clearing filters.
            </div>
          ) : (
            filtered.slice(0, 120).map((model) => {
              const selected = model.id === selectedModel;
              return (
                <button
                  key={model.id}
                  type="button"
                  onClick={() => {
                    onSelect(model.id);
                    onClose();
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-start justify-between gap-2 cursor-pointer"
                  style={{
                    background: selected ? 'var(--accent-soft)' : 'transparent',
                    border: selected
                      ? '1px solid var(--accent)'
                      : '1px solid transparent'
                  }}
                  onMouseEnter={(e) => {
                    if (!selected) e.currentTarget.style.background = 'var(--bg-hover)';
                  }}
                  onMouseLeave={(e) => {
                    if (!selected) e.currentTarget.style.background = 'transparent';
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className="text-[11.5px] font-medium truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {model.name}
                      </span>
                      {model.isFree && (
                        <span
                          className="text-[9.5px] px-1.5 py-0.2 rounded font-medium"
                          style={{
                            background: 'rgba(52, 211, 153, 0.14)',
                            color: 'var(--success)'
                          }}
                        >
                          FREE
                        </span>
                      )}
                      {model.supportsVision && (
                        <span
                          className="text-[9.5px] px-1.5 py-0.2 rounded font-medium inline-flex items-center gap-0.5"
                          style={{
                            background: 'var(--accent-soft)',
                            color: 'var(--accent)'
                          }}
                        >
                          <Eye size={9} />
                          Vision
                        </span>
                      )}
                    </div>
                    <div
                      className="text-[10px] truncate mt-0.5"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {model.id}
                      {model.contextLength ? ` · ${Math.round(model.contextLength / 1000)}k ctx` : ''}
                    </div>
                  </div>
                  {selected && (
                    <Check size={13} style={{ color: 'var(--accent)' }} className="shrink-0 mt-0.5" />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full cursor-pointer transition-colors"
      style={{
        background: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
        color: active ? 'var(--accent)' : 'var(--text-secondary)',
        border: active ? '1px solid var(--accent)' : '1px solid var(--border-subtle)'
      }}
    >
      {children}
    </button>
  );
}
