import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ContextPreview } from '../src/renderer/src/components/ContextPreview';
import { QuickActions } from '../src/renderer/src/components/QuickActions';

describe('QuickActions', () => {
  it('renders actions and fires callback on click', () => {
    const onSelect = vi.fn();
    render(<QuickActions disabled={false} onSelect={onSelect} />);

    fireEvent.click(screen.getByText('Explain simply'));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0].id).toBe('explain-simply');
  });
});

describe('ContextPreview', () => {
  it('shows attached text context and triggers remove', () => {
    const onRemove = vi.fn();
    render(
      <ContextPreview
        items={[
          {
            id: 'c1',
            type: 'selection',
            label: 'Selected text',
            text: 'Hello PopAI context',
            capturedAt: Date.now()
          }
        ]}
        notice={null}
        ocrRunningId={null}
        onRemove={onRemove}
        onClearAll={vi.fn()}
        onRunOcr={vi.fn()}
        onAddManualContext={vi.fn()}
        onDismissNotice={vi.fn()}
      />
    );

    expect(screen.getByText('Hello PopAI context')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Remove Selected text'));
    expect(onRemove).toHaveBeenCalledWith('c1');
  });

  it('shows OCR button for screenshot context without OCR text', () => {
    const onRunOcr = vi.fn();
    render(
      <ContextPreview
        items={[
          {
            id: 'img1',
            type: 'screenshot-region',
            label: 'Region capture',
            imageDataUrl: 'data:image/png;base64,AAA',
            capturedAt: Date.now()
          }
        ]}
        notice={null}
        ocrRunningId={null}
        onRemove={vi.fn()}
        onClearAll={vi.fn()}
        onRunOcr={onRunOcr}
        onAddManualContext={vi.fn()}
        onDismissNotice={vi.fn()}
      />
    );

    fireEvent.click(screen.getByText('OCR'));
    expect(onRunOcr).toHaveBeenCalledTimes(1);
  });
});
