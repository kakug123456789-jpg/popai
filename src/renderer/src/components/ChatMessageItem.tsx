import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { AlertCircle, Check, Copy, FileText, Image as ImageIcon, RefreshCw } from 'lucide-react';
import type { ChatMessage } from '@shared/types';

interface ChatMessageItemProps {
  message: ChatMessage;
  canRegenerate: boolean;
  onCopy: (text: string) => void;
  onRegenerate: () => void;
}

export function ChatMessageItem({
  message,
  canRegenerate,
  onCopy,
  onRegenerate
}: ChatMessageItemProps): React.JSX.Element {
  const [copied, setCopied] = useState(false);

  const handleCopy = (): void => {
    onCopy(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  if (message.role === 'user') {
    return (
      <div className="flex flex-col items-end gap-1 animate-fade-in">
        {message.contexts && message.contexts.length > 0 && (
          <div className="flex flex-wrap justify-end gap-1 max-w-[90%]">
            {message.contexts.map((ctx) => (
              <span
                key={ctx.id}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px]"
                style={{
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                {ctx.imageDataUrl || ctx.type.startsWith('screenshot') ? (
                  <ImageIcon size={9.5} />
                ) : (
                  <FileText size={9.5} />
                )}
                {ctx.label}
              </span>
            ))}
          </div>
        )}
        <div
          className="rounded-2xl rounded-br-sm px-3 py-2 text-[13px] leading-snug max-w-[90%] whitespace-pre-wrap break-words"
          style={{
            background: 'var(--bg-user)',
            color: 'var(--text-primary)'
          }}
        >
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1 animate-fade-in group">
      <div
        className="w-full rounded-xl px-3 py-2"
        style={{
          background: 'var(--bg-surface)',
          border: message.error
            ? '1px solid rgba(248, 113, 113, 0.35)'
            : '1px solid var(--border-subtle)'
        }}
      >
        {message.error && !message.content ? (
          <div
            className="flex items-start gap-2 text-[12px]"
            style={{ color: 'var(--danger)' }}
          >
            <AlertCircle size={14} className="shrink-0 mt-0.5" />
            <span className="leading-snug">{message.error}</span>
          </div>
        ) : (
          <div
            className={`popai-prose ${message.isStreaming ? 'streaming-cursor' : ''}`}
          >
            {message.content ? (
              <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
                {message.content}
              </ReactMarkdown>
            ) : message.isStreaming ? (
              <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                Thinking…
              </span>
            ) : null}
          </div>
        )}

        {message.error && message.content && (
          <div
            className="mt-2 pt-1.5 flex items-center gap-1.5 text-[11px]"
            style={{
              color: 'var(--danger)',
              borderTop: '1px solid var(--border-subtle)'
            }}
          >
            <AlertCircle size={12} className="shrink-0" />
            <span>{message.error}</span>
          </div>
        )}
      </div>

      {!message.isStreaming && (
        <div className="flex items-center gap-1 px-1 opacity-70 group-hover:opacity-100 transition-opacity">
          {message.content && (
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] cursor-pointer hover:bg-white/5"
              style={{ color: 'var(--text-muted)' }}
              title="Copy response"
            >
              {copied ? <Check size={11} style={{ color: 'var(--success)' }} /> : <Copy size={11} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          )}
          {canRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] cursor-pointer hover:bg-white/5"
              style={{ color: 'var(--text-muted)' }}
              title="Regenerate response"
            >
              <RefreshCw size={10.5} />
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );
}
