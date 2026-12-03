import { appendFile, mkdir, readFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Shared append-only JSONL + in-memory sliding window conversation store.
 */
export class SharedContextStore {
  /**
   * @param {{ historyDir?: string | null, contextWindow?: number }} [options]
   */
  constructor(options = {}) {
    this.historyDir = options.historyDir ?? null;
    this.contextWindow = options.contextWindow ?? 30;
    /** @type {Map<string, Array<any>>} */
    this.cache = new Map();
  }

  /**
   * @param {string | number} chatId
   * @returns {string}
   */
  _filePath(chatId) {
    const safe = String(chatId).replace(/[^A-Za-z0-9_-]/g, "_");
    return path.join(this.historyDir, `${safe}.jsonl`);
  }

  /**
   * @param {string | number} chatId
   * @returns {Promise<Array<any>>}
   */
  async _ensureLoaded(chatId) {
    const key = String(chatId);
    if (this.cache.has(key)) {
      return this.cache.get(key);
    }

    /** @type {Array<any>} */
    const entries = [];
    if (this.historyDir) {
      const filePath = this._filePath(key);
      if (existsSync(filePath)) {
        const content = await readFile(filePath, "utf8");
        for (const line of content.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            entries.push(JSON.parse(trimmed));
          } catch {
            // Skip corrupted partial line if process crashed mid-write
          }
        }
      }
    }

    const maxKeep = Math.max(this.contextWindow * 2, 100);
    const sliced = entries.slice(-maxKeep);
    this.cache.set(key, sliced);
    return sliced;
  }

  /**
   * Append a message entry to memory and disk.
   * @param {string | number} chatId
   * @param {{
   *   speaker: string,
   *   username?: string,
   *   role?: "user" | "agent" | "system",
   *   agentId?: string | null,
   *   text: string,
   *   telegramMessageId?: number | null,
   *   ts?: string
   * }} entry
   */
  async append(chatId, entry) {
    const key = String(chatId);
    const list = await this._ensureLoaded(key);
    const record = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      ts: entry.ts || new Date().toISOString(),
      chatId: key,
      speaker: entry.speaker,
      username: entry.username || null,
      role: entry.role || "user",
      agentId: entry.agentId ?? null,
      text: entry.text,
      telegramMessageId: entry.telegramMessageId ?? null
    };

    list.push(record);
    const maxKeep = Math.max(this.contextWindow * 2, 100);
    if (list.length > maxKeep) {
      list.splice(0, list.length - maxKeep);
    }

    if (this.historyDir) {
      await mkdir(this.historyDir, { recursive: true });
      await appendFile(this._filePath(key), JSON.stringify(record) + "\n", "utf8");
    }

    return record;
  }

  /**
   * Return the most recent entries for a chat.
   * @param {string | number} chatId
   * @param {number} [limit]
   * @returns {Promise<Array<any>>}
   */
  async getRecent(chatId, limit = this.contextWindow) {
    const list = await this._ensureLoaded(chatId);
    return list.slice(-Math.max(1, limit));
  }

  /**
   * Clear memory and delete disk history for a chat.
   * @param {string | number} chatId
   */
  async clear(chatId) {
    const key = String(chatId);
    this.cache.set(key, []);
    if (this.historyDir) {
      const filePath = this._filePath(key);
      if (existsSync(filePath)) {
        await rm(filePath, { force: true });
      }
    }
  }

  /**
   * Format entries as a readable group-chat transcript.
   * @param {Array<any>} entries
   * @returns {string}
   */
  formatTranscript(entries) {
    return entries
      .map((e) => {
        const tag = e.username ? `${e.speaker} (@${e.username})` : e.speaker;
        return `[${tag}]: ${e.text}`;
      })
      .join("\n");
  }
}
