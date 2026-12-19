import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ChatMessageItem } from '../src/renderer/src/components/ChatMessageItem';
import { ContextPreview } from '../src/renderer/src/components/ContextPreview';
import { Header } from '../src/renderer/src/components/Header';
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

  it('shows detected code language badge and clipboard attach action', () => {
    const onPaste = vi.fn();
    render(
      <ContextPreview
        items={[
          {
            id: 'c2',
            type: 'selection',
            label: 'Selected text',
            text: 'def greet(name):\n    return name',
            capturedAt: Date.now()
          }
        ]}
        notice={null}
        ocrRunningId={null}
        onRemove={vi.fn()}
        onClearAll={vi.fn()}
        onRunOcr={vi.fn()}
        onAddManualContext={vi.fn()}
        onPasteFromClipboard={onPaste}
        onDismissNotice={vi.fn()}
      />
    );

    expect(screen.getByText('Python')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Clipboard'));
    expect(onPaste).toHaveBeenCalledTimes(1);
  });
});

describe('ChatMessageItem', () => {
  it('renders copy button for fenced code blocks and copies raw code', () => {
    const onCopy = vi.fn();
    render(
      <ChatMessageItem
        message={{
          id: 'm1',
          conversationId: 'conv1',
          role: 'assistant',
          content: '```js\nconsole.log("hi");\n```',
          createdAt: Date.now()
        }}
        canRegenerate={false}
        onCopy={onCopy}
        onRegenerate={vi.fn()}
      />
    );

    fireEvent.click(screen.getByLabelText('Copy code block'));
    expect(onCopy).toHaveBeenCalledWith('console.log("hi");');
  });

  it('offers one-click Switch model recovery on rate-limit errors', () => {
    const onSwitchModel = vi.fn();
    render(
      <ChatMessageItem
        message={{
          id: 'm2',
          conversationId: 'conv1',
          role: 'assistant',
          content: '',
          error: 'Rate limit reached. Wait a moment or switch to another model.',
          createdAt: Date.now()
        }}
        canRegenerate={true}
        onCopy={vi.fn()}
        onRegenerate={vi.fn()}
        onSwitchModel={onSwitchModel}
      />
    );

    fireEvent.click(screen.getByText('Switch model'));
    expect(onSwitchModel).toHaveBeenCalledTimes(1);
  });
});

describe('Header', () => {
  it('exposes accessible Incognito mode toggle button', () => {
    const onToggleIncognito = vi.fn();
    render(
      <Header
        modelLabel="meta-llama/llama-3.3-70b-instruct:free"
        connectionStatus={null}
        hasApiKey={true}
        pinned={true}
        showHistory={false}
        incognito={false}
        onToggleIncognito={onToggleIncognito}
        onTogglePin={vi.fn()}
        onNewChat={vi.fn()}
        onToggleHistory={vi.fn()}
        onOpenSettings={vi.fn()}
        onMinimize={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const btn = screen.getByLabelText(/Enable Incognito mode/i);
    expect(btn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(btn);
    expect(onToggleIncognito).toHaveBeenCalledTimes(1);
  });
});
