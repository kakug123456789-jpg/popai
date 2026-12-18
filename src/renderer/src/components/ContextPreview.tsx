import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clipboard,
  ClipboardPaste,
  FileText,
  Image as ImageIcon,
  Loader2,
  ScanText,
  X
} from 'lucide-react';
import type { ContextItem } from '@shared/types';
import { classifyContextText } from '@shared/utils/contextClassifier';

interface ContextPreviewProps {
  items: ContextItem[];
  notice: string | null;
  ocrRunningId: string | null;
  onRemove: (id: string) => void;
  onClearAll: () => void;
  onRunOcr: (item: ContextItem) => void;
  onAddManualContext: (text: string) => void;
  onPasteFromClipboard?: () => void;
  onDismissNotice: () => void;
}

export function ContextPreview({
  items,
  notice,
  ocrRunningId,
  onRemove,
  onClearAll,
  onRunOcr,
  onAddManualContext,
  onPasteFromClipboard,
  onDismissNotice
}: ContextPreviewProps): React.JSX.Element {
  const [expanded, setExpanded] = useState(true);
  const [addingManual, setAddingManual] = useState(false);
  const [manualText, setManualText] = useState('');

  const handleSaveManual = (): void => {
    const trimmed = manualText.trim();
    if (!trimmed) return;
    onAddManualContext(trimmed);
    setManualText('');
    setAddingManual(false);
  };

  if (items.length === 0 && !notice && !addingManual) {
    return (
      <div
        className="flex items-center justify-between px-3 py-1.5 text-[11px] shrink-0"
        style={{
          background: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border-subtle)',
          color: 'var(--text-muted)'
        }}
      >
        <span>No context attached</span>
        <div className="flex items-center gap-2.5">
          {onPasteFromClipboard && (
            <button
              type="button"
              onClick={onPasteFromClipboard}
              className="flex items-center gap-1 hover:underline cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
              title="Attach current clipboard text as context"
            >
              <Clipboard size={11} />
              Clipboard
            </button>
          )}
          <button
            type="button"
            onClick={() => setAddingManual(true)}
            className="flex items-center gap-1 hover:underline cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ClipboardPaste size={11} />
            Add
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="px-3 py-2 shrink-0 flex flex-col gap-1.5 animate-fade-in"
      style={{
        background: 'var(--bg-surface)',
        borderBottom: '1px solid var(--border-subtle)'
      }}
    >
      {notice && (
        <div
          className="flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded-md"
          style={{
            background: 'rgba(251, 191, 36, 0.1)',
            color: 'var(--warning)',
            border: '1px solid rgba(251, 191, 36, 0.2)'
          }}
        >
          <span className="leading-snug">{notice}</span>
          <button
            type="button"
            onClick={onDismissNotice}
            className="shrink-0 opacity-80 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {items.length > 0 && (
        <>
          <div className="flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="flex items-center gap-1 font-medium cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              <span>Context ({items.length})</span>
            </button>
            <div className="flex items-center gap-2">
              {onPasteFromClipboard && (
                <button
                  type="button"
                  onClick={onPasteFromClipboard}
                  className="hover:underline cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Clipboard
                </button>
              )}
              <button
                type="button"
                onClick={() => setAddingManual((v) => !v)}
                className="hover:underline cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                + Add
              </button>
              <button
                type="button"
                onClick={onClearAll}
                className="hover:underline cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                Clear
              </button>
            </div>
          </div>

          {expanded && (
            <div className="flex flex-col gap-1.5 max-h-36 overflow-y-auto pr-0.5">
              {items.map((item) => {
                const isImage = Boolean(item.imageDataUrl);
                const isOcrBusy = ocrRunningId === item.id;
                const detected = item.text ? classifyContextText(item.text) : null;
                const badgeColor =
                  detected?.kind === 'error'
                    ? 'var(--danger)'
                    : detected?.kind === 'code'
                      ? 'var(--accent)'
                      : detected?.kind === 'math'
                        ? 'var(--success)'
                        : 'var(--text-muted)';

                return (
                  <div
                    key={item.id}
                    className="rounded-lg p-2 flex flex-col gap-1"
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isImage ? (
                          <ImageIcon
                            size={12}
                            style={{ color: 'var(--accent)' }}
                            className="shrink-0"
                          />
                        ) : (
                          <FileText
                            size={12}
                            style={{ color: badgeColor }}
                            className="shrink-0"
                          />
                        )}
                        <span
                          className="text-[11px] font-medium truncate"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {item.label}
                        </span>
                        {detected && detected.kind !== 'prose' && (
                          <span
                            className="text-[9.5px] px-1.5 py-0.2 rounded font-medium shrink-0"
                            style={{
                              background: 'var(--bg-surface)',
                              border: '1px solid var(--border-subtle)',
                              color: badgeColor
                            }}
                          >
                            {detected.label}
                          </span>
                        )}
                        {item.note && (
                          <span
                            className="text-[10px] truncate"
                            style={{ color: 'var(--warning)' }}
                          >
                            ({item.note})
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isImage && !item.ocrText && (
                          <button
                            type="button"
                            onClick={() => onRunOcr(item)}
                            disabled={isOcrBusy}
                            className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] cursor-pointer disabled:opacity-50"
                            style={{
                              background: 'var(--accent-soft)',
                              color: 'var(--accent)'
                            }}
                            title="Extract text with local Tesseract OCR"
                          >
                            {isOcrBusy ? (
                              <Loader2 size={10} className="animate-spin" />
                            ) : (
                              <ScanText size={10} />
                            )}
                            OCR
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemove(item.id)}
                          className="p-0.5 rounded opacity-70 hover:opacity-100 cursor-pointer"
                          style={{ color: 'var(--text-secondary)' }}
                          aria-label={`Remove ${item.label}`}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    </div>

                    {item.imageDataUrl && (
                      <img
                        src={item.imageDataUrl}
                        alt={item.label}
                        className="w-full max-h-20 object-contain rounded bg-black/30"
                      />
                    )}

                    {item.text && (
                      <p
                        className="text-[11px] leading-snug line-clamp-3 whitespace-pre-wrap break-words m-0"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {item.text}
                      </p>
                    )}

                    {item.ocrText && (
                      <div
                        className="text-[10.5px] leading-snug pt-1 line-clamp-2"
                        style={{
                          color: 'var(--text-secondary)',
                          borderTop: '1px solid var(--border-subtle)'
                        }}
                      >
                        <span className="font-medium" style={{ color: 'var(--accent)' }}>
                          OCR:{' '}
                        </span>
                        {item.ocrText}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {addingManual && (
        <div className="flex flex-col gap-1.5">
          <textarea
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            placeholder="Paste or type text context..."
            rows={3}
            className="w-full rounded-lg p-2 text-[11.5px] resize-none outline-none"
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-strong)',
              color: 'var(--text-primary)'
            }}
            autoFocus
          />
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                setAddingManual(false);
                setManualText('');
              }}
              className="px-2 py-1 rounded text-[11px] cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveManual}
              className="px-2.5 py-1 rounded text-[11px] font-medium text-white cursor-pointer"
              style={{ background: 'var(--accent)' }}
            >
              Attach
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
