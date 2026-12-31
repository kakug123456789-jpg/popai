import { useState, useEffect } from 'react';
import { HardDrive, Loader2, RefreshCw, ShieldQuestion, X } from 'lucide-react';
import type { OllamaStatus } from '@shared/types';

interface OfflineFallbackPromptProps {
  reason: string;
  onlineProviderLabel?: string;
  status: OllamaStatus | null;
  checking: boolean;
  preferredModel: string;
  hasPendingPrompt: boolean;
  onAllowSwitch: (modelId: string, retryLast: boolean) => void;
  onRetryCheck: () => void;
  onDismiss: () => void;
}

/**
 * Explicit user-permission prompt displayed when online AI fails.
 * PopAI NEVER silently reroutes prompts to local Ollama without asking first.
 */
export function OfflineFallbackPrompt({
  reason,
  onlineProviderLabel = 'OpenRouter',
  status,
  checking,
  preferredModel,
  hasPendingPrompt,
  onAllowSwitch,
  onRetryCheck,
  onDismiss
}: OfflineFallbackPromptProps): React.JSX.Element {
  const models = status?.models ?? [];
  const [selectedModel, setSelectedModel] = useState(preferredModel || models[0]?.id || '');

  useEffect(() => {
    if (models.length === 0) return;
    if (preferredModel && models.some((m) => m.id === preferredModel)) {
      setSelectedModel(preferredModel);
    } else if (!selectedModel || !models.some((m) => m.id === selectedModel)) {
      setSelectedModel(models[0].id);
    }
  }, [models, preferredModel, selectedModel]);

  const canSwitch = Boolean(status?.running && models.length > 0 && selectedModel);

  return (
    <div
      className="mx-2.5 mb-1.5 rounded-xl p-2.5 flex flex-col gap-2 shrink-0 animate-fade-in"
      style={{
        background: 'rgba(16, 185, 129, 0.08)',
        border: '1px solid rgba(52, 211, 153, 0.3)'
      }}
      role="dialog"
      aria-label="Switch to local Ollama permission prompt"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <ShieldQuestion size={14} style={{ color: 'var(--success)' }} className="shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="text-[11.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              Switch to local Ollama (Offline)?
            </div>
            <div className="text-[10.5px] leading-snug mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {reason} PopAI needs your permission before switching to local models on your PC.
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="p-0.5 rounded opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          style={{ color: 'var(--text-secondary)' }}
          aria-label="Dismiss offline prompt"
        >
          <X size={13} />
        </button>
      </div>

      {checking ? (
        <div className="flex items-center gap-1.5 text-[10.5px] pl-5" style={{ color: 'var(--text-muted)' }}>
          <Loader2 size={11} className="animate-spin" />
          Checking local Ollama status…
        </div>
      ) : canSwitch ? (
        <div className="flex flex-col gap-1.5 pl-5">
          <div className="flex items-center gap-1.5">
            <HardDrive size={11.5} style={{ color: 'var(--success)' }} className="shrink-0" />
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              aria-label="Local Ollama model"
              className="flex-1 min-w-0 rounded-md px-2 py-1 text-[11px] outline-none"
              style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-strong)',
                color: 'var(--text-primary)'
              }}
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => onAllowSwitch(selectedModel, hasPendingPrompt)}
              className="px-2.5 py-1 rounded-md text-[10.5px] font-medium text-white cursor-pointer"
              style={{ background: '#059669' }}
            >
              {hasPendingPrompt ? 'Allow & Retry Locally' : 'Allow & Switch to Ollama'}
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="px-2 py-1 rounded-md text-[10.5px] cursor-pointer"
              style={{
                background: 'var(--bg-elevated)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              Stay on {onlineProviderLabel}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5 pl-5">
          <div className="text-[10.5px] leading-snug" style={{ color: 'var(--warning)' }}>
            {status?.error || 'Ollama is not running locally.'}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRetryCheck}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] cursor-pointer"
              style={{
                background: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <RefreshCw size={10.5} />
              Retry check
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="px-2 py-1 rounded-md text-[10.5px] cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
