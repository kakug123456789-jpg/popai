import { app, safeStorage } from 'electron';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import type { AIProviderId, CredentialStatus } from '@shared/types';

interface StoredCredentials {
  [provider: string]: {
    encrypted: boolean;
    value: string; // base64 encrypted buffer or fallback notice (we refuse plaintext if unavailable)
  };
}

/**
 * CredentialManager stores user API keys strictly inside the Main process using
 * Electron's safeStorage (DPAPI on Windows, Keychain on macOS, Secret Service on Linux).
 * Raw API keys are NEVER returned over IPC to the renderer process.
 */
export class CredentialManager {
  private filePath: string;
  private store: StoredCredentials;

  constructor(customPath?: string) {
    this.filePath = customPath ?? join(app.getPath('userData'), 'credentials.json');
    this.store = this.load();
  }

  private load(): StoredCredentials {
    try {
      if (!existsSync(this.filePath)) {
        return {};
      }
      const raw = readFileSync(this.filePath, 'utf-8');
      return JSON.parse(raw) as StoredCredentials;
    } catch {
      return {};
    }
  }

  private persist(): void {
    const dir = dirname(this.filePath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    writeFileSync(this.filePath, JSON.stringify(this.store, null, 2), 'utf-8');
  }

  isEncryptionAvailable(): boolean {
    try {
      return safeStorage.isEncryptionAvailable();
    } catch {
      return false;
    }
  }

  setApiKey(provider: AIProviderId, apiKey: string): CredentialStatus {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      throw new Error('API key cannot be empty.');
    }

    if (!this.isEncryptionAvailable()) {
      throw new Error(
        'OS credential encryption (Electron safeStorage) is unavailable on this system. Key was not saved for security.'
      );
    }

    const encrypted = safeStorage.encryptString(trimmed).toString('base64');
    this.store[provider] = {
      encrypted: true,
      value: encrypted
    };
    this.persist();

    return this.getStatus(provider);
  }

  /**
   * Internal Main-process-only helper. Never expose this over IPC.
   */
  getApiKey(provider: AIProviderId): string | null {
    const entry = this.store[provider];
    if (!entry || !entry.encrypted) {
      return null;
    }

    if (!this.isEncryptionAvailable()) {
      return null;
    }

    try {
      const buffer = Buffer.from(entry.value, 'base64');
      const decrypted = safeStorage.decryptString(buffer);
      return decrypted.trim() || null;
    } catch (error) {
      console.error(`[PopAI][Credentials] Failed to decrypt ${provider} key:`, error);
      return null;
    }
  }

  deleteApiKey(provider: AIProviderId): CredentialStatus {
    if (this.store[provider]) {
      delete this.store[provider];
      this.persist();
    }
    return this.getStatus(provider);
  }

  clearAll(): void {
    this.store = {};
    this.persist();
  }

  getStatus(provider: AIProviderId): CredentialStatus {
    const encryptionAvailable = this.isEncryptionAvailable();
    const rawKey = this.getApiKey(provider);

    return {
      provider,
      hasKey: Boolean(rawKey),
      maskedKey: rawKey ? maskApiKey(rawKey) : undefined,
      encryptionAvailable
    };
  }
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 10) {
    return '•'.repeat(Math.max(trimmed.length, 4));
  }
  const prefix = trimmed.slice(0, 6);
  const suffix = trimmed.slice(-4);
  return `${prefix}${'•'.repeat(6)}${suffix}`;
}
