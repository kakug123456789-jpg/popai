// @vitest-environment node
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { PopAIDatabase } from '../src/main/database/database';

describe('PopAIDatabase (sql.js SQLite)', () => {
  let tempDir = '';

  afterEach(() => {
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
      tempDir = '';
    }
  });

  it('persists conversations, strips screenshot blobs, and cascades deletes', async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'popai-db-test-'));
    const dbPath = join(tempDir, 'popai.sqlite');

    const db = new PopAIDatabase(dbPath);
    await db.init();

    db.createConversation({
      id: 'conv-1',
      title: 'Debug error',
      model: 'meta-llama/llama-3.3-70b-instruct:free',
      provider: 'openrouter'
    });

    db.saveMessage({
      id: 'msg-1',
      conversationId: 'conv-1',
      role: 'user',
      content: 'Why did this crash?',
      contexts: [
        {
          id: 'ctx-1',
          type: 'screenshot-region',
          label: 'Region',
          imageDataUrl: 'data:image/png;base64,SECRETIMAGE',
          ocrText: 'ReferenceError',
          capturedAt: Date.now()
        }
      ],
      createdAt: 100
    });
    db.close();

    // Reopen from disk to prove persistence works across restarts.
    const db2 = new PopAIDatabase(dbPath);
    await db2.init();

    const list = db2.listConversations();
    expect(list).toHaveLength(1);
    expect(list[0].messageCount).toBe(1);

    const conv = db2.getConversation('conv-1');
    expect(conv).not.toBeNull();
    expect(conv?.messages[0].contexts?.[0].imageDataUrl).toBeUndefined();
    expect(conv?.messages[0].contexts?.[0].ocrText).toBe('ReferenceError');

    db2.deleteConversation('conv-1');
    expect(db2.listConversations()).toHaveLength(0);
    expect(db2.getConversation('conv-1')).toBeNull();
    db2.close();
  });

  it('recovers cleanly from a corrupted SQLite file instead of crashing', async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'popai-db-corrupt-'));
    const dbPath = join(tempDir, 'popai.sqlite');
    writeFileSync(dbPath, Buffer.from('not a valid sqlite database file'));

    const db = new PopAIDatabase(dbPath);
    await db.init();
    expect(db.listConversations()).toEqual([]);

    db.createConversation({
      id: 'recovered-1',
      title: 'Recovered',
      model: 'm',
      provider: 'openrouter'
    });
    expect(db.listConversations()).toHaveLength(1);
    db.close();

    expect(existsSync(dbPath)).toBe(true);
    expect(readdirSync(tempDir).some((f) => f.includes('.corrupt-'))).toBe(true);
  });
});
