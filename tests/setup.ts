import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// Mock Electron runtime inside unit tests so pure helpers and database tests
// never depend on launching the Electron desktop binary.
vi.mock('electron', () => ({
  app: {
    getPath: () => '.',
    getName: () => 'PopAI',
    getVersion: () => '0.1.0'
  },
  BrowserWindow: class {},
  screen: {
    getCursorScreenPoint: () => ({ x: 0, y: 0 }),
    getDisplayNearestPoint: () => ({
      workArea: { x: 0, y: 0, width: 1920, height: 1040 }
    })
  },
  shell: {
    openExternal: vi.fn()
  },
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (s: string) => Buffer.from(s, 'utf-8'),
    decryptString: (b: Buffer) => b.toString('utf-8')
  },
  clipboard: {
    read: vi.fn().mockResolvedValue([]),
    write: vi.fn().mockResolvedValue(undefined),
    readText: vi.fn().mockResolvedValue(''),
    writeText: vi.fn().mockResolvedValue(undefined),
    has: vi.fn().mockResolvedValue(false),
    clear: vi.fn()
  },
  desktopCapturer: {
    getSources: vi.fn().mockResolvedValue([])
  },
  nativeImage: {
    createFromDataURL: () => ({ isEmpty: () => true })
  },
  globalShortcut: {
    register: vi.fn().mockReturnValue(true),
    unregister: vi.fn(),
    unregisterAll: vi.fn()
  },
  ipcMain: {
    handle: vi.fn()
  }
}));
