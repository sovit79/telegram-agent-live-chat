import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Convert a chat ID into a filesystem-safe directory name.
 * @param {string | number} chatId
 * @returns {string}
 */
function safeChatId(chatId) {
  return String(chatId).replace(/[^A-Za-z0-9_-]/g, "_");
}

/**
 * Convert a note title into a filesystem-safe slug (preserving Unicode letters/digits).
 * @param {string} title
 * @returns {string}
 */
export function slugifyTitle(title) {
  const slug = String(title || "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return slug || `note-${Date.now()}`;
}

/**
 * Extract inline [[PIN: ...]] and [[NOTE: title | content]] tags from an agent reply.
 * Strips the tags from the user-facing Telegram reply while preserving clean prose.
 *
 * @param {string} text
 * @returns {{
 *   cleanText: string,
 *   pins: string[],
 *   notes: Array<{ title: string, content: string }>
 * }}
 */
export function extractKnowledgeTags(text) {
  let working = String(text || "");
  const pins = [];
  const notes = [];

  working = working.replace(/\[\[PIN:\s*([\s\S]*?)\]\]/gi, (_, rawFact) => {
    const fact = String(rawFact || "").trim();
    if (fact) pins.push(fact);
    return "";
  });

  working = working.replace(/\[\[NOTE:\s*([^\n|\]]+?)\s*\|\s*([\s\S]*?)\]\]/gi, (_, rawTitle, rawBody) => {
    const title = String(rawTitle || "").trim();
    const content = String(rawBody || "").trim();
    if (title && content) {
      notes.push({ title, content });
    }
    return "";
  });

  let cleanText = working.replace(/\n{3,}/g, "\n\n").trim();
  if (!cleanText && (pins.length > 0 || notes.length > 0)) {
    const parts = [];
    if (pins.length > 0) parts.push(`📌 Pinned: ${pins.join("; ")}`);
    if (notes.length > 0) parts.push(`📝 Saved note: ${notes.map((n) => n.title).join(", ")}`);
    cleanText = parts.join("\n");
  }

  return { cleanText, pins, notes };
}

/**
 * Persistent (or in-memory) per-chat Shared Knowledge & Pinned Facts store.
 * Local CLI agents can read/write <sharedDir>/<chatId>/*.md directly, while remote agents
 * receive pinned facts and note summaries via their system prompt.
 */
export class SharedKnowledgeStore {
  /**
   * @param {{ sharedDir?: string | null }} [options]
   */
  constructor(options = {}) {
    this.sharedDir = options.sharedDir ?? null;
    /** @type {Map<string, Array<{ text: string, author: string, ts: string }>>} */
    this.pinsCache = new Map();
    /** @type {Map<string, Map<string, { slug: string, title: string, content: string, author: string, updatedAt: string, filePath: string | null }>>} */
    this.notesCache = new Map();
  }

  /**
   * Return the per-chat shared knowledge folder path on disk, or null in memory-only mode.
   * @param {string | number} chatId
   * @returns {string | null}
   */
  getChatDir(chatId) {
    if (!this.sharedDir) return null;
    return path.resolve(this.sharedDir, safeChatId(chatId));
  }

  /** @param {string | number} chatId */
  _pinsFile(chatId) {
    return path.join(this.getChatDir(chatId), "pins.json");
  }

  /**
   * List all pinned facts for a chat.
   * @param {string | number} chatId
   */
  async listPins(chatId) {
    const key = String(chatId);
    if (this.pinsCache.has(key)) {
      return [...this.pinsCache.get(key)];
    }

    let pins = [];
    if (this.sharedDir) {
      const file = this._pinsFile(key);
      if (existsSync(file)) {
        try {
          const raw = JSON.parse(await readFile(file, "utf8"));
          if (Array.isArray(raw)) pins = raw;
        } catch {
          pins = [];
        }
      }
    }
    this.pinsCache.set(key, pins);
    return [...pins];
  }

  /**
   * Pin a new fact (deduplicating identical text).
   * @param {string | number} chatId
   * @param {string} text
   * @param {string} [author]
   */
  async addPin(chatId, text, author = "User") {
    const clean = String(text || "").trim();
    if (!clean) return null;
    const key = String(chatId);
    const pins = await this.listPins(key);
    if (pins.some((p) => p.text.toLowerCase() === clean.toLowerCase())) {
      return pins.find((p) => p.text.toLowerCase() === clean.toLowerCase());
    }
    const entry = { text: clean, author, ts: new Date().toISOString() };
    pins.push(entry);
    await this._savePins(key, pins);
    return entry;
  }

  /**
   * Remove a pinned fact by 1-based index.
   * @param {string | number} chatId
   * @param {number} index1Based
   */
  async removePin(chatId, index1Based) {
    const key = String(chatId);
    const pins = await this.listPins(key);
    const idx = index1Based - 1;
    if (!Number.isInteger(idx) || idx < 0 || idx >= pins.length) {
      return null;
    }
    const [removed] = pins.splice(idx, 1);
    await this._savePins(key, pins);
    return removed;
  }

  /**
   * Clear all pinned facts for a chat.
   * @param {string | number} chatId
   */
  async clearPins(chatId) {
    await this._savePins(String(chatId), []);
  }

  /**
   * @param {string} key
   * @param {Array<any>} pins
   */
  async _savePins(key, pins) {
    this.pinsCache.set(key, pins);
    if (this.sharedDir) {
      const dir = this.getChatDir(key);
      await mkdir(dir, { recursive: true });
      await writeFile(this._pinsFile(key), JSON.stringify(pins, null, 2) + "\n", "utf8");
    }
  }

  /**
   * Save a shared Markdown note for a chat.
   * @param {string | number} chatId
   * @param {{ title: string, content: string, author?: string }} note
   */
  async saveNote(chatId, { title, content, author = "Agent" }) {
    const key = String(chatId);
    const cleanTitle = String(title || "Untitled").trim();
    const cleanContent = String(content || "").trim();
    const slug = slugifyTitle(cleanTitle);
    const updatedAt = new Date().toISOString();
    const fullMarkdown = `# ${cleanTitle}\n_By ${author} · ${updatedAt}_\n\n${cleanContent}\n`;

    let filePath = null;
    if (this.sharedDir) {
      const dir = this.getChatDir(key);
      await mkdir(dir, { recursive: true });
      filePath = path.join(dir, `${slug}.md`);
      await writeFile(filePath, fullMarkdown, "utf8");
    }

    if (!this.notesCache.has(key)) {
      this.notesCache.set(key, new Map());
    }
    const record = {
      slug,
      title: cleanTitle,
      content: fullMarkdown,
      author,
      updatedAt,
      filePath,
      preview: cleanContent.replace(/\s+/g, " ").slice(0, 120)
    };
    this.notesCache.get(key).set(slug, record);
    return record;
  }

  /**
   * List shared notes metadata for a chat.
   * @param {string | number} chatId
   */
  async listNotes(chatId) {
    const key = String(chatId);
    if (this.sharedDir) {
      const dir = this.getChatDir(key);
      if (existsSync(dir)) {
        const files = await readdir(dir);
        const list = [];
        for (const f of files) {
          if (!f.endsWith(".md")) continue;
          const slug = f.slice(0, -3);
          const filePath = path.join(dir, f);
          const raw = await readFile(filePath, "utf8");
          const st = await stat(filePath);
          const firstLine = raw.split(/\r?\n/)[0] || slug;
          const title = firstLine.replace(/^#\s*/, "").trim() || slug;
          const bodyPreview = raw
            .split(/\r?\n/)
            .slice(3)
            .join(" ")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 120);
          list.push({
            slug,
            title,
            preview: bodyPreview,
            updatedAt: st.mtime.toISOString(),
            filePath
          });
        }
        list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        return list;
      }
    }

    const memMap = this.notesCache.get(key);
    if (!memMap) return [];
    return [...memMap.values()]
      .map(({ content: _c, ...rest }) => rest)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  /**
   * Read a specific shared note by slug or title.
   * @param {string | number} chatId
   * @param {string} slugOrTitle
   */
  async readNote(chatId, slugOrTitle) {
    const key = String(chatId);
    const target = slugifyTitle(slugOrTitle);

    if (this.sharedDir) {
      const dir = this.getChatDir(key);
      const candidate = path.join(dir, `${target}.md`);
      if (existsSync(candidate)) {
        return readFile(candidate, "utf8");
      }
      const rawName = String(slugOrTitle || "").replace(/\.md$/i, "");
      const direct = path.join(dir, `${rawName}.md`);
      if (existsSync(direct)) {
        return readFile(direct, "utf8");
      }
    }

    const memMap = this.notesCache.get(key);
    if (!memMap) return null;
    return memMap.get(target)?.content || null;
  }
}
