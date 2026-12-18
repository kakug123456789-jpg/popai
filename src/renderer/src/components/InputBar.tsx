import { useEffect, useRef } from 'react';
import { ChevronDown, Paperclip, Send, Square } from 'lucide-react';
import { RESPONSE_STYLE_INSTRUCTIONS } from '@shared/constants/defaults';
import type { ResponseStyle } from '@shared/types';

interface InputBarProps {
  value: string;
  modelLabel: string;
  responseStyle: ResponseStyle;
  isStreaming: boolean;
  lastUserPrompt?: string;
  focusTrigger?: number;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  onOpenCapture: () => void;
  onOpenModelPicker: () => void;
  onCycleResponseStyle: () => void;
}

export function InputBar({
  value,
  modelLabel,
  responseStyle,
  isStreaming,
  lastUserPrompt,
  focusTrigger,
  onChange,
  onSend,
  onStop,
  onOpenCapture,
  onOpenModelPicker,
  onCycleResponseStyle
}: InputBarProps): React.JSX.Element {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [value]);

  useEffect(() => {
    if (focusTrigger !== undefined && focusTrigger > 0) {
      // Wait one tick after window show so Windows finishes foreground focus handoff.
      const id = setTimeout(() => textareaRef.current?.focus(), 20);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [focusTrigger]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isStreaming && value.trim()) {
        onSend();
      }
    } else if (e.key === 'ArrowUp' && !value && lastUserPrompt) {
      e.preventDefault();
      onChange(lastUserPrompt);
    }
  };

  const shortModel = modelLabel.includes('/')
    ? modelLabel.split('/').slice(1).join('/').replace(':free', ' · free')
    : modelLabel;

  const styleInfo = RESPONSE_STYLE_INSTRUCTIONS[responseStyle];

  return (
    <div
      className="px-2.5 pt-2 pb-2.5 shrink-0"
      style={{
        background: 'var(--bg-surface)',
        borderTop: '1px solid var(--border-subtle)'
      }}
    >
      <div
        className="rounded-xl p-2 flex flex-col gap-1.5"
        style={{
          background: 'var(--bg-input)',
          border: '1px solid var(--border-strong)'
        }}
      >
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask PopAI anything… (Enter to send)"
          rows={1}
          className="w-full bg-transparent text-[12.5px] leading-snug resize-none outline-none max-h-[120px]"
          style={{ color: 'var(--text-primary)' }}
        />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={onOpenCapture}
              className="w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer hover:bg-white/5 shrink-0"
              style={{ color: 'var(--text-secondary)' }}
              title="Attach context or capture screen"
              aria-label="Attach context"
            >
              <Paperclip size={13.5} />
            </button>

            <button
              type="button"
              onClick={onCycleResponseStyle}
              className="px-1.5 py-0.5 rounded-md text-[10px] font-medium shrink-0 transition-colors cursor-pointer hover:bg-white/5"
              style={{
                background: 'var(--accent-soft)',
                color: 'var(--accent)'
              }}
              title={`Response style: ${styleInfo.label} — ${styleInfo.description}. Click to cycle.`}
            >
              {styleInfo.label}
            </button>

            <button
              type="button"
              onClick={onOpenModelPicker}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10.5px] max-w-[130px] truncate transition-colors cursor-pointer hover:bg-white/5"
              style={{ color: 'var(--text-secondary)' }}
              title={`${modelLabel} (Ctrl+K)`}
            >
              <span className="truncate">{shortModel}</span>
              <ChevronDown size={11} className="shrink-0" />
            </button>
          </div>

          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white cursor-pointer shrink-0"
              style={{ background: 'var(--danger)' }}
              title="Stop generating (Esc)"
              aria-label="Stop generating"
            >
              <Square size={11} fill="currentColor" />
            </button>
          ) : (
            <button
              type="button"
              disabled={!value.trim()}
              onClick={onSend}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white transition-opacity cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
              style={{ background: 'var(--accent)' }}
              title="Send message"
              aria-label="Send message"
            >
              <Send size={12.5} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
