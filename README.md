# PopAI

**Your AI. Everywhere. Instantly.**

PopAI is a lightweight, context-aware floating desktop AI assistant built with Electron, React, TypeScript, Tailwind CSS, SQLite, and OpenRouter.

Summon PopAI from anywhere with **`Ctrl + Shift + Space`** to explain selected text, debug code, analyze screenshots, extract text with local OCR, and keep persistent conversations — without switching apps or exposing your API key to the browser/renderer process.

---

## Features

- **Dual-Mode Frontend (ChatGPT-Style Full App + Quick Pop-Up)**:
  - Open the **PopAI Desktop icon** for a spacious, ChatGPT-style desktop workspace with a collapsible grouped sidebar (**Today / Previous 7 days / Older**), live chat search, centered wide chat canvas, starter prompt cards, and every feature.
  - Press **`Ctrl + Shift + Space`** anywhere for the instant compact floating pop-up beside your cursor, with one-click switching between **Full App** and **Pop-Up** mode (same live chat, zero reload).
- **Custom Branded Desktop Icon & Tray**: Multi-resolution `build/icon.ico` & `build/icon.png` wired into the Windows Desktop shortcut, Start Menu, taskbar, installer, and system tray.
- **Global Shortcut (`Ctrl + Shift + Space`)**: Attempts to capture highlighted text from the active application while safely snapshotting and restoring your clipboard.
- **Modular Context Manager**: Selected text, manual context paste, full-screen capture, window picker, interactive drag-region capture, and local OCR via Tesseract.js.
- **Multi-Provider Online AI (OpenRouter + Google Gemini + Groq)**:
  - **OpenRouter** (unified gateway for free & paid models), **Google Gemini** (direct API via `x-goog-api-key` header with native vision), and **Groq** (ultra-fast LPU inference).
  - Live model discovery, free/vision filters, SSE streaming with abort/stop, per-provider remembered default models, and clear error handling (`401`, `402`, `404`, `429`, network/timeouts).
- **Secure Credential Storage**: API keys are encrypted with Electron `safeStorage` (Windows DPAPI) strictly in the Main process and never sent to the renderer.
- **Persistent Chat History**: Local SQLite database powered by `sql.js` (zero C++ build tools required) with token-budgeted history trimming.
- **Smart Context Classification**: Automatically detects code (with language hints), error/stack traces, math equations, and prose — surfacing tailored quick actions, follow-up prompts, and enriching the AI prompt locally at zero cost.
- **Vision Model Guardrail**: Warns when a screenshot is attached to a text-only model with one-click **Run OCR** or **Switch to Vision model**.
- **Response Style Modes**: Switch between **Concise**, **Balanced**, **Detailed**, and **Tutor** (beginner-friendly first, then technical) right from the input bar.
- **Zero-Mouse Shortcuts**: `Ctrl+K` (Model picker), `Ctrl+N` (New chat), `Ctrl+H` (History), `Ctrl+I` (Incognito mode), `Ctrl+,` (Settings), `↑` (Recall last prompt), `Esc` (Close / Stop / Hide).
- **Strict Incognito Mode**: One-click header toggle (`Ctrl+I`) starts an isolated ephemeral chat session that never writes to SQLite and clears completely when exited.
- **Offline Backup via Local Ollama**: When online AI is unreachable, rate-limited, or has no API key, PopAI **asks your explicit permission** before switching to local models running on your PC via Ollama (`http://127.0.0.1:11434`).
- **Quick Actions & Copy Code**: Context-aware action pills, one-click clipboard context attach, per-block code copy buttons, and one-click error recovery (*Switch model* / *Open Settings*).
- **Privacy First**: No background screen monitoring, no silent captures, explicit preview before sending, and raw screenshot blobs are never stored in SQLite.

---

## Architecture

```text
OS / Active App (Chrome, VS Code, PDF)
        │  Ctrl+Shift+Space
        ▼
Electron Main Process (Trusted)
  ├── globalShortcuts.ts      (registers hotkey + debounce)
  ├── context/                (clipboardManager, screenshotManager, ocrManager, contextManager)
  ├── security/               (credentialManager via safeStorage)
  ├── ai/                     (AIProvider interface, OpenRouterProvider, registry)
  ├── database/               (SQLite via sql.js)
  └── ipc/handlers.ts         (validated channels)
        │  contextBridge (window.popai)
        ▼
Renderer Process (Sandboxed React + TypeScript + Tailwind CSS)
  └── PopAI Floating UI
```

---

## Tech Stack

- **Desktop**: Electron, `electron-vite`, `electron-builder`
- **Frontend**: React, TypeScript, Vite, Tailwind CSS v4, Lucide React
- **Markdown**: `react-markdown`, `remark-gfm`, `rehype-highlight`, `highlight.js`
- **AI Gateway**: OpenRouter API (architected for future Gemini & Groq providers)
- **OCR**: Tesseract.js (lazy-loaded on demand)
- **Storage**: SQLite via `sql.js` (WASM)
- **Security**: Electron `contextIsolation`, `nodeIntegration: false`, `sandbox: true`, `safeStorage`
- **Testing**: Vitest, React Testing Library

---

## Getting Started

### 1. Install Dependencies

```powershell
npm install
```

### 2. Run in Development Mode

```powershell
npm run dev
```

### 3. Configure Online AI Provider API Keys

Open **Settings → AI & Keys** inside PopAI and pick any cloud provider:
- **OpenRouter**: https://openrouter.ai/keys
- **Google Gemini**: https://aistudio.google.com/apikey
- **Groq**: https://console.groq.com/keys

Paste your key and click **Save** — every provider key is encrypted locally via Electron `safeStorage` (Windows DPAPI). You can switch between OpenRouter, Gemini, Groq, and local Ollama anytime, and PopAI remembers your preferred model for each provider.

### 4. Verify & Build

```powershell
npm run typecheck
npm test
npm run build
```

### 5. Package Windows Installer

```powershell
npm run dist:win
```

---

## Known Limitations

- **Selected-text capture** relies on sending a temporary `Ctrl+C` to the active window after releasing modifier keys. Some elevated (Admin) apps or protected PDF readers may block simulated input; PopAI gracefully falls back to manual context entry.
- **Free OpenRouter models** change frequently and may hit rate limits. PopAI fetches models dynamically and shows pricing/availability live.
- **Unsigned Windows builds** trigger a Windows SmartScreen warning until code-signed.

---

## Security Notes

- Never commit `.env` files or real API keys.
- `contextIsolation` is enabled, `nodeIntegration` is disabled, and `sandbox` is enabled for the renderer window.
- All external links open in the default OS browser rather than inside PopAI.
