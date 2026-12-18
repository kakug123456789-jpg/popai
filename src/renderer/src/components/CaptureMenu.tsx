import { useState } from 'react';
import { AppWindow, Crop, Loader2, Monitor, MousePointerClick, X } from 'lucide-react';
import type { CaptureSourceInfo } from '@shared/types';

interface CaptureMenuProps {
  onCaptureSelection: () => void;
  onCaptureScreen: () => void;
  onCaptureRegion: () => void;
  onCaptureWindow: (sourceId: string, name: string) => void;
  onClose: () => void;
}

export function CaptureMenu({
  onCaptureSelection,
  onCaptureScreen,
  onCaptureRegion,
  onCaptureWindow,
  onClose
}: CaptureMenuProps): React.JSX.Element {
  const [windows, setWindows] = useState<CaptureSourceInfo[] | null>(null);
  const [loadingWindows, setLoadingWindows] = useState(false);

  const loadWindows = async (): Promise<void> => {
    setLoadingWindows(true);
    try {
      const list = await window.popai.listCaptureSources();
      setWindows(list.filter((s) => s.type === 'window'));
    } finally {
      setLoadingWindows(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center p-3"
      style={{ background: 'rgba(0,0,0,0.45)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[340px] rounded-xl overflow-hidden animate-fade-in"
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
          <span className="text-[12px] font-semibold">Attach Context</span>
          <button
            type="button"
            onClick={onClose}
            className="p-0.5 rounded hover:bg-white/5 cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={13} />
          </button>
        </div>

        {windows === null ? (
          <div className="p-2 flex flex-col gap-1">
            <MenuButton
              icon={<MousePointerClick size={14} />}
              title="Selected text"
              description="Read highlighted text from active app"
              onClick={() => {
                onClose();
                onCaptureSelection();
              }}
            />
            <MenuButton
              icon={<Crop size={14} />}
              title="Capture screen region"
              description="Drag to select an area (user-initiated)"
              onClick={() => {
                onClose();
                onCaptureRegion();
              }}
            />
            <MenuButton
              icon={<Monitor size={14} />}
              title="Capture entire screen"
              description="Snapshot current display"
              onClick={() => {
                onClose();
                onCaptureScreen();
              }}
            />
            <MenuButton
              icon={<AppWindow size={14} />}
              title="Capture application window"
              description="Choose an open window"
              onClick={() => void loadWindows()}
            />
            <p className="text-[10px] px-2 pt-1 m-0" style={{ color: 'var(--text-muted)' }}>
              Privacy: PopAI never captures your screen automatically. Every capture shows a preview before sending.
            </p>
          </div>
        ) : (
          <div className="p-2 max-h-64 overflow-y-auto flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => setWindows(null)}
              className="text-left text-[11px] px-1 hover:underline cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              ← Back
            </button>
            {loadingWindows ? (
              <div className="py-6 flex justify-center">
                <Loader2 size={16} className="animate-spin" style={{ color: 'var(--accent)' }} />
              </div>
            ) : windows.length === 0 ? (
              <div className="py-4 text-center text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                No capturable windows found.
              </div>
            ) : (
              windows.map((win) => (
                <button
                  key={win.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onCaptureWindow(win.id, win.name);
                  }}
                  className="flex items-center gap-2 p-1.5 rounded-lg text-left transition-colors cursor-pointer"
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  <img
                    src={win.thumbnailDataUrl}
                    alt={win.name}
                    className="w-12 h-8 object-cover rounded shrink-0 bg-black"
                  />
                  <span className="text-[11px] truncate" style={{ color: 'var(--text-primary)' }}>
                    {win.name}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function MenuButton({
  icon,
  title,
  description,
  onClick
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  onClick: () => void;
}): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-2.5 w-full text-left px-2.5 py-2 rounded-lg transition-colors cursor-pointer"
      style={{ color: 'var(--text-primary)' }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = 'var(--bg-hover)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = 'transparent';
      }}
    >
      <div
        className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
        style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-[12px] font-medium leading-tight">{title}</div>
        <div className="text-[10.5px] leading-tight mt-0.5" style={{ color: 'var(--text-muted)' }}>
          {description}
        </div>
      </div>
    </button>
  );
}
