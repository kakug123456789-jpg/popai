import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ChatMessageItem } from '../src/renderer/src/components/ChatMessageItem';
import { ContextPreview } from '../src/renderer/src/components/ContextPreview';
import { FullSidebar } from '../src/renderer/src/components/FullSidebar';
import { Header } from '../src/renderer/src/components/Header';
import { OfflineFallbackPrompt } from '../src/renderer/src/components/OfflineFallbackPrompt';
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

describe('OfflineFallbackPrompt', () => {
  it('asks explicit user permission before switching to local Ollama', () => {
    const onAllowSwitch = vi.fn();
    const onDismiss = vi.fn();

    render(
      <OfflineFallbackPrompt
        reason="Network error: unable to reach OpenRouter."
        status={{
          running: true,
          baseUrl: 'http://127.0.0.1:11434',
          models: [
            {
              id: 'llama3.2:latest',
              name: 'llama3.2:latest',
              provider: 'ollama',
              isFree: true,
              supportsVision: false,
              supportsStreaming: true
            }
          ],
          checkedAt: Date.now()
        }}
        checking={false}
        preferredModel="llama3.2:latest"
        hasPendingPrompt={true}
        onAllowSwitch={onAllowSwitch}
        onRetryCheck={vi.fn()}
        onDismiss={onDismiss}
      />
    );

    expect(screen.getByText(/Switch to local Ollama/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Allow & Retry Locally'));
    expect(onAllowSwitch).toHaveBeenCalledWith('llama3.2:latest', true);

    fireEvent.click(screen.getByText('Stay on OpenRouter'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('FullSidebar', () => {
  it('groups conversations, filters by search, and switches to Pop-Up mode', () => {
    const onSelect = vi.fn();
    const onSwitchToPopup = vi.fn();

    render(
      <FullSidebar
        conversations={[
          {
            id: 'c1',
            title: 'Debug React state',
            model: 'm',
            provider: 'openrouter',
            createdAt: Date.now(),
            updatedAt: Date.now()
          },
          {
            id: 'c2',
            title: 'Linear algebra notes',
            model: 'm',
            provider: 'ollama',
            createdAt: Date.now() - 86400 * 1000 * 12,
            updatedAt: Date.now() - 86400 * 1000 * 12
          }
        ]}
        activeId="c1"
        provider="ollama"
        incognito={false}
        theme="dark"
        onSelectConversation={onSelect}
        onNewChat={vi.fn()}
        onDeleteConversation={vi.fn()}
        onToggleIncognito={vi.fn()}
        onSwitchToPopup={onSwitchToPopup}
        onToggleTheme={vi.fn()}
        onOpenSettings={vi.fn()}
        onCollapse={vi.fn()}
      />
    );

    expect(screen.getByText('Today')).toBeInTheDocument();
    expect(screen.getByText('Older')).toBeInTheDocument();
    expect(screen.getByText('Local Ollama (Offline)')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Search chats…'), {
      target: { value: 'algebra' }
    });
    expect(screen.queryByText('Debug React state')).not.toBeInTheDocument();
    expect(screen.getByText('Linear algebra notes')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Switch to Pop-Up mode'));
    expect(onSwitchToPopup).toHaveBeenCalledTimes(1);
  });
});
