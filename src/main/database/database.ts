import { app } from 'electron';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import initSqlJs, { type Database as SqlJsDatabase } from 'sql.js';
import type {
  AIProviderId,
  ChatMessage,
  ContextItem,
  Conversation,
  ConversationWithMessages
} from '@shared/types';

/**
 * PopAIDatabase uses sql.js (WebAssembly SQLite) persisted atomically to disk.
 * Engineering decision: We checked the environment in Phase 0 and found no C++
 * build tools (cl.exe) on PATH. Using sql.js gives us genuine SQLite queries,
 * schemas, foreign keys, and zero native-addon ABI compilation failures on Windows.
 */
export class PopAIDatabase {
  private db: SqlJsDatabase | null = null;
  private filePath: string;

  constructor(customPath?: string) {
    this.filePath = customPath ?? join(app.getPath('userData'), 'popai.sqlite');
  }

  async init(): Promise<void> {
    if (this.db) return;

    const SQL = await initSqlJs({
      locateFile: (file) => {
        try {
          const resolved = require.resolve(`sql.js/dist/${file}`);
          return resolved.replace('app.asar', 'app.asar.unpacked');
        } catch {
          return join(process.cwd(), 'node_modules', 'sql.js', 'dist', file);
        }
      }
    });

    if (existsSync(this.filePath)) {
      try {
        const fileBuffer = readFileSync(this.filePath);
        this.db = new SQL.Database(fileBuffer);
        // Quick integrity check so a truncated/corrupt file triggers recovery instead of crashing later.
        this.db.run('SELECT name FROM sqlite_master LIMIT 1;');
      } catch (error) {
        console.error('[PopAI][DB] Existing database unreadable; backing up and recreating:', error);
        try {
          renameSync(this.filePath, `${this.filePath}.corrupt-${Date.now()}.bak`);
        } catch {
          // Ignore backup rename failure.
        }
        this.db = new SQL.Database();
      }
    } else {
      this.db = new SQL.Database();
    }

    this.db.run('PRAGMA foreign_keys = ON;');
    this.migrate();
    this.persist();
  }

  private ensureDb(): SqlJsDatabase {
    if (!this.db) {
      throw new Error('Database not initialized. Call init() first.');
    }
    return this.db;
  }

  private migrate(): void {
    const db = this.ensureDb();
    db.run(`
      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        model TEXT NOT NULL,
        provider TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        contexts_json TEXT,
        model TEXT,
        error TEXT,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_messages_conversation_id
      ON messages (conversation_id, created_at);
    `);
  }

  private persist(): void {
    const db = this.ensureDb();
    const dir = dirname(this.filePath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    const data = db.export();
    // Atomic write prevents corrupting popai.sqlite if PopAI closes/crashes mid-write.
    const tmpPath = `${this.filePath}.tmp`;
    writeFileSync(tmpPath, Buffer.from(data));
    renameSync(tmpPath, this.filePath);
  }

  listConversations(): Conversation[] {
    const db = this.ensureDb();
    const stmt = db.prepare(`
      SELECT
        c.id, c.title, c.model, c.provider, c.created_at, c.updated_at,
        COUNT(m.id) AS message_count
      FROM conversations c
      LEFT JOIN messages m ON m.conversation_id = c.id
      GROUP BY c.id
      ORDER BY c.updated_at DESC
    `);

    const rows: Conversation[] = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      rows.push({
        id: String(row.id),
        title: String(row.title),
        model: String(row.model),
        provider: String(row.provider) as AIProviderId,
        createdAt: Number(row.created_at),
        updatedAt: Number(row.updated_at),
        messageCount: Number(row.message_count ?? 0)
      });
    }
    stmt.free();
    return rows;
  }

  getConversation(id: string): ConversationWithMessages | null {
    const db = this.ensureDb();
    const convStmt = db.prepare(
      'SELECT id, title, model, provider, created_at, updated_at FROM conversations WHERE id = ?'
    );
    convStmt.bind([id]);
    if (!convStmt.step()) {
      convStmt.free();
      return null;
    }
    const c = convStmt.getAsObject();
    convStmt.free();

    const msgStmt = db.prepare(`
      SELECT id, conversation_id, role, content, contexts_json, model, error, created_at
      FROM messages
      WHERE conversation_id = ?
      ORDER BY created_at ASC
    `);
    msgStmt.bind([id]);

    const messages: ChatMessage[] = [];
    while (msgStmt.step()) {
      const m = msgStmt.getAsObject();
      let contexts: ContextItem[] | undefined;
      if (m.contexts_json && typeof m.contexts_json === 'string') {
        try {
          contexts = JSON.parse(m.contexts_json) as ContextItem[];
        } catch {
          contexts = undefined;
        }
      }

      messages.push({
        id: String(m.id),
        conversationId: String(m.conversation_id),
        role: String(m.role) as ChatMessage['role'],
        content: String(m.content),
        contexts,
        model: m.model ? String(m.model) : undefined,
        error: m.error ? String(m.error) : undefined,
        createdAt: Number(m.created_at)
      });
    }
    msgStmt.free();

    return {
      id: String(c.id),
      title: String(c.title),
      model: String(c.model),
      provider: String(c.provider) as AIProviderId,
      createdAt: Number(c.created_at),
      updatedAt: Number(c.updated_at),
      messages
    };
  }

  createConversation(input: {
    id: string;
    title: string;
    model: string;
    provider: AIProviderId;
  }): Conversation {
    const db = this.ensureDb();
    const now = Date.now();
    db.run(
      `INSERT OR IGNORE INTO conversations (id, title, model, provider, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [input.id, input.title.trim() || 'New Chat', input.model, input.provider, now, now]
    );
    this.persist();
    return {
      id: input.id,
      title: input.title.trim() || 'New Chat',
      model: input.model,
      provider: input.provider,
      createdAt: now,
      updatedAt: now,
      messageCount: 0
    };
  }

  updateConversationTitle(id: string, title: string): void {
    const db = this.ensureDb();
    db.run('UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?', [
      title.trim() || 'New Chat',
      Date.now(),
      id
    ]);
    this.persist();
  }

  deleteConversation(id: string): void {
    const db = this.ensureDb();
    db.run('DELETE FROM messages WHERE conversation_id = ?', [id]);
    db.run('DELETE FROM conversations WHERE id = ?', [id]);
    this.persist();
  }

  clearAllConversations(): void {
    const db = this.ensureDb();
    db.run('DELETE FROM messages;');
    db.run('DELETE FROM conversations;');
    this.persist();
  }

  saveMessage(message: ChatMessage): void {
    const db = this.ensureDb();
    // Privacy & size hygiene: do not persist raw base64 screenshots in SQLite.
    const sanitizedContexts = message.contexts?.map((ctx) => ({
      ...ctx,
      imageDataUrl: undefined,
      note: ctx.imageDataUrl
        ? ctx.note || 'Screenshot was sent in session only (not stored on disk)'
        : ctx.note
    }));

    db.run(
      `INSERT OR REPLACE INTO messages
        (id, conversation_id, role, content, contexts_json, model, error, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        message.id,
        message.conversationId,
        message.role,
        message.content,
        sanitizedContexts && sanitizedContexts.length > 0
          ? JSON.stringify(sanitizedContexts)
          : null,
        message.model ?? null,
        message.error ?? null,
        message.createdAt
      ]
    );

    db.run('UPDATE conversations SET updated_at = ? WHERE id = ?', [
      Date.now(),
      message.conversationId
    ]);
    this.persist();
  }

  deleteMessage(id: string): void {
    const db = this.ensureDb();
    db.run('DELETE FROM messages WHERE id = ?', [id]);
    this.persist();
  }

  close(): void {
    if (this.db) {
      this.persist();
      this.db.close();
      this.db = null;
    }
  }
}
