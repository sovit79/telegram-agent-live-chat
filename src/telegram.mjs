/**
 * Error thrown by Telegram Bot API calls.
 */
export class TelegramApiError extends Error {
  /**
   * @param {number} statusCode
   * @param {string} description
   * @param {number | null} [retryAfter]
   * @param {string} [method]
   */
  constructor(statusCode, description, retryAfter = null, method = "") {
    super(`Telegram ${method || "API"} error (${statusCode}): ${description}`);
    this.name = "TelegramApiError";
    this.statusCode = statusCode;
    this.description = description;
    this.retryAfter = retryAfter;
    this.method = method;
  }
}

/**
 * Split long Telegram messages into <= maxLen chunks along paragraph/newline/space boundaries.
 * @param {string} text
 * @param {number} [maxLen]
 * @returns {string[]}
 */
export function chunkMessage(text, maxLen = 4000) {
  const str = String(text || "");
  if (str.length <= maxLen) return [str];

  const chunks = [];
  let rest = str;
  while (rest.length > maxLen) {
    let splitIdx = rest.lastIndexOf("\n\n", maxLen);
    if (splitIdx < maxLen * 0.4) splitIdx = rest.lastIndexOf("\n", maxLen);
    if (splitIdx < maxLen * 0.4) splitIdx = rest.lastIndexOf(" ", maxLen);
    if (splitIdx <= 0) splitIdx = maxLen;

    chunks.push(rest.slice(0, splitIdx).trimEnd());
    rest = rest.slice(splitIdx).trimStart();
  }
  if (rest.length > 0) chunks.push(rest);
  return chunks;
}

/**
 * Lightweight zero-dependency Telegram Bot API client using native fetch.
 */
export class TelegramClient {
  /**
   * @param {{ apiBase?: string }} [options]
   */
  constructor(options = {}) {
    this.apiBase = String(options.apiBase || "https://api.telegram.org").replace(/\/+$/, "");
  }

  /**
   * Invoke a Telegram Bot API method. Automatically retries once on 429 rate-limit.
   * @param {string} token
   * @param {string} method
   * @param {Record<string, any>} [params]
   * @param {{ signal?: AbortSignal, timeoutMs?: number, _retried?: boolean }} [options]
   * @returns {Promise<any>}
   */
  async call(token, method, params = {}, options = {}) {
    const url = `${this.apiBase}/bot${token}/${method}`;
    const timeoutMs = options.timeoutMs ?? 35000;
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const signal = options.signal
      ? AbortSignal.any([options.signal, timeoutSignal])
      : timeoutSignal;

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      signal
    });

    const data = await res.json().catch(() => ({
      ok: false,
      error_code: res.status,
      description: res.statusText || "Invalid JSON from Telegram API"
    }));

    if (!data.ok) {
      const retryAfter = data?.parameters?.retry_after ?? null;
      if (data.error_code === 429 && retryAfter && !options._retried) {
        const waitMs = Math.min(Number(retryAfter) * 1000 + 200, 15000);
        await new Promise((r) => setTimeout(r, waitMs));
        return this.call(token, method, params, { ...options, _retried: true });
      }
      throw new TelegramApiError(
        data.error_code || res.status,
        data.description || "Telegram API error",
        retryAfter,
        method
      );
    }

    return data.result;
  }

  /** @param {string} token */
  getMe(token, options = {}) {
    return this.call(token, "getMe", {}, options);
  }

  /** @param {string} token */
  deleteWebhook(token, { dropPendingUpdates = false } = {}, options = {}) {
    return this.call(
      token,
      "deleteWebhook",
      { drop_pending_updates: dropPendingUpdates },
      options
    );
  }

  /**
   * @param {string} token
   * @param {{ offset?: number, timeout?: number, allowedUpdates?: string[], signal?: AbortSignal }} [params]
   */
  getUpdates(token, { offset, timeout = 25, allowedUpdates = ["message"], signal } = {}) {
    /** @type {Record<string, any>} */
    const body = { timeout, allowed_updates: allowedUpdates };
    if (offset !== undefined) body.offset = offset;
    return this.call(token, "getUpdates", body, {
      signal,
      timeoutMs: (timeout + 10) * 1000
    });
  }

  /**
   * @param {string} token
   * @param {string | number} chatId
   * @param {number} userId
   */
  getChatMember(token, chatId, userId, options = {}) {
    return this.call(
      token,
      "getChatMember",
      { chat_id: chatId, user_id: userId },
      options
    );
  }

  /**
   * @param {string} token
   * @param {string | number} chatId
   * @param {string} [action]
   */
  sendChatAction(token, chatId, action = "typing", options = {}) {
    return this.call(
      token,
      "sendChatAction",
      { chat_id: chatId, action },
      options
    );
  }

  /**
   * Send a text message, automatically splitting overlong messages.
   * @param {string} token
   * @param {string | number} chatId
   * @param {string} text
   * @param {{ replyToMessageId?: number, parseMode?: string, signal?: AbortSignal }} [options]
   */
  async sendMessage(token, chatId, text, options = {}) {
    const chunks = chunkMessage(text, 4000);
    const results = [];
    for (let i = 0; i < chunks.length; i++) {
      /** @type {Record<string, any>} */
      const params = {
        chat_id: chatId,
        text: chunks[i]
      };
      if (i === 0 && options.replyToMessageId) {
        params.reply_to_message_id = options.replyToMessageId;
      }
      if (options.parseMode) {
        params.parse_mode = options.parseMode;
      }
      const sent = await this.call(token, "sendMessage", params, {
        signal: options.signal
      });
      results.push(sent);
    }
    return results;
  }
}
