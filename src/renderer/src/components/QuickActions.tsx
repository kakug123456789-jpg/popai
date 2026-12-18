import { QUICK_ACTIONS } from '@shared/constants/defaults';
import type { QuickAction } from '@shared/types';

interface QuickActionsProps {
  actions?: QuickAction[];
  disabled: boolean;
  onSelect: (action: QuickAction) => void;
}

export function QuickActions({
  actions = QUICK_ACTIONS,
  disabled,
  onSelect
}: QuickActionsProps): React.JSX.Element {
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto px-3 py-1.5 shrink-0 no-scrollbar">
      {actions.map((action) => (
        <button
          key={action.id}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(action)}
          className="px-2 py-1 rounded-full text-[10.5px] whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          style={{
            background: 'var(--bg-elevated)',
            color: 'var(--text-secondary)',
            border: '1px solid var(--border-subtle)'
          }}
          onMouseEnter={(e) => {
            if (!disabled) {
              e.currentTarget.style.borderColor = 'var(--accent)';
              e.currentTarget.style.color = 'var(--text-primary)';
            }
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = 'var(--border-subtle)';
            e.currentTarget.style.color = 'var(--text-secondary)';
          }}
        >
          {action.label}
        </button>
      ))}
    </div>
  );
}
