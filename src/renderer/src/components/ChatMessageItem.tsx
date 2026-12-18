import { useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import {
  AlertCircle,
  Check,
  Copy,
  FileText,
  Image as ImageIcon,
  RefreshCw,
  Settings,
  Sparkles
} from 'lucide-react';
import type { ChatMessage } from '@shared/types';

interface ChatMessageItemProps {
  message: ChatMessage;
  canRegenerate: boolean;
  onCopy: (text: string) => void;
  onRegenerate: () => void;
  onSwitchModel?: () => void;
  onOpenSettings?: () => void;
}

function extractNodeText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractNodeText).join('');
  }
  if (node && typeof node === 'object' && 'props' in node) {
    const props = (node as { props?: { children?: ReactNode } }).props;
    return extractNodeText(props?.children);
  }
  return '';
}

function CodeBlockPre({
  children,
  onCopy
}: {
  children?: ReactNode;
  onCopy: (text: string) => void;
}): React.JSX.Element {
  const [copied, setCopied] = useState(false);

  const handleCopy = (): void => {
    const raw = extractNodeText(children).replace(/\n$/, '');
    if (!raw) return;
    onCopy(raw);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="relative group/code my-1.5">
      <button
        type="button"
        onClick={handleCopy}
        className="absolute top-1.5 right-1.5 z-10 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] opacity-80 hover:opacity-100 transition-opacity cursor-pointer"
        style={{
          background: 'rgba(15, 23, 42, 0.88)',
          border: '1px solid rgba(148, 163, 184, 0.28)',
          color: copied ? 'var(--success)' : '#cbd5e1'
        }}
        title="Copy code"
        aria-label="Copy code block"
      >
        {copied ? <Check size={10} /> : <Copy size={10} />}
        {copied ? 'Copied' : 'Copy'}
      </button>
      <pre>{children}</pre>
    </div>
  );
}

export function ChatMessageItem({
  message,
  canRegenerate,
  onCopy,
  onRegenerate,
  onSwitchModel,
  onOpenSettings
}: ChatMessageItemProps): React.JSX.Element {
  const [copied, setCopied] = useState(false);

  const handleCopy = (): void => {
    onCopy(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const errorText = message.error ?? '';
  const isKeyError = /api key|unauthorized|401|not configured/i.test(errorText);
  const isModelError = /model|unavailable|rate limit|credits|402|404|429/i.test(errorText);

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
          <div className="flex flex-col gap-2">
            <div
              className="flex items-start gap-2 text-[12px]"
              style={{ color: 'var(--danger)' }}
            >
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              <span className="leading-snug">{message.error}</span>
            </div>
            {(isKeyError || isModelError) && (
              <div className="flex items-center gap-1.5 pl-5">
                {isKeyError && onOpenSettings && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-medium cursor-pointer"
                    style={{
                      background: 'var(--accent-soft)',
                      color: 'var(--accent)'
                    }}
                  >
                    <Settings size={10.5} />
                    Open Settings
                  </button>
                )}
                {isModelError && onSwitchModel && (
                  <button
                    type="button"
                    onClick={onSwitchModel}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-medium cursor-pointer"
                    style={{
                      background: 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    <Sparkles size={10.5} />
                    Switch model
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div
            className={`popai-prose ${message.isStreaming ? 'streaming-cursor' : ''}`}
          >
            {message.content ? (
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                rehypePlugins={[rehypeHighlight]}
                components={{
                  pre: ({ children }) => <CodeBlockPre onCopy={onCopy}>{children}</CodeBlockPre>
                }}
              >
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
            className="mt-2 pt-1.5 flex items-center justify-between gap-2 text-[11px]"
            style={{
              color: 'var(--danger)',
              borderTop: '1px solid var(--border-subtle)'
            }}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <AlertCircle size={12} className="shrink-0" />
              <span className="truncate">{message.error}</span>
            </div>
            {isModelError && onSwitchModel && (
              <button
                type="button"
                onClick={onSwitchModel}
                className="shrink-0 underline cursor-pointer"
              >
                Switch model
              </button>
            )}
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
