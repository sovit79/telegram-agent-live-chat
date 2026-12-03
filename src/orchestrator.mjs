import http from "node:http";
import { runAgentTurn } from "./adapters/index.mjs";
import { BUILTIN_ROOM_RULES, buildSystemPrompt, buildUserPrompt } from "./prompt.mjs";
import { parseControlTokens, TurnRouter } from "./router.mjs";
import { VALID_MODES } from "./config.mjs";
import { extractKnowledgeTags, SharedKnowledgeStore } from "./knowledge.mjs";
import { renderDashboardHtml } from "./dashboard.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Normalize reply text for same-round duplicate suppression.
 * @param {string} text
 * @returns {string}
 */
function normalizeForDedup(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * Local multi-agent orchestrator bridging Telegram group messages and local AI agents.
 */
export class Orchestrator {
  /**
   * @param {{
   *   config: any,
   *   telegram: import("./telegram.mjs").TelegramClient,
   *   store: import("./store.mjs").SharedContextStore,
   *   knowledge?: SharedKnowledgeStore,
   *   adapterRunner?: typeof runAgentTurn,
   *   onGroupBound?: (chatId: string, title?: string) => Promise<void> | void,
   *   onConfigChanged?: (config: any) => Promise<void> | void,
   *   logger?: { info: Function, warn: Function, error: Function }
   * }} deps
   */
  constructor({
    config,
    telegram,
    store,
    knowledge,
    adapterRunner,
    onGroupBound,
    onConfigChanged,
    logger
  }) {
    this.config = config;
    this.telegram = telegram;
    this.store = store;
    this.knowledge = knowledge || new SharedKnowledgeStore({ sharedDir: null });
    this.adapterRunner = adapterRunner || runAgentTurn;
    this.onGroupBound = onGroupBound || null;
    this.onConfigChanged = onConfigChanged || null;
    this.logger = logger || {
      info: (...args) => console.log(...args),
      warn: (...args) => console.warn(...args),
      error: (...args) => console.error(...args)
    };

    this.running = false;
    /** @type {AbortController | null} */
    this.pollAbort = null;
    /** @type {http.Server | null} */
    this.httpServer = null;
    /** @type {Set<import("node:http").ServerResponse>} */
    this.sseClients = new Set();
    /** @type {Set<(ev: { type: string, payload: any, ts: string }) => void>} */
    this.listeners = new Set();
    /** @type {Map<string, AbortController>} */
    this.activeRounds = new Map();
    /** @type {Map<string, TurnRouter>} */
    this.chatRouters = new Map();
    /** @type {Map<string, number>} */
    this.recentTriggers = new Map();
    /** @type {any} */
    this.listenerAgent = null;
    this.updateOffset = undefined;
  }

  /**
   * Subscribe to real-time orchestrator events.
   * @param {(ev: { type: string, payload: any, ts: string }) => void} fn
   * @returns {() => void}
   */
  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /**
   * Emit a real-time event to SSE clients and listeners.
   * @param {string} type
   * @param {any} payload
   */
  emitEvent(type, payload) {
    const ev = { type, payload, ts: new Date().toISOString() };
    for (const fn of this.listeners) {
      try {
        fn(ev);
      } catch {
        // ignore listener errors
      }
    }
    if (this.sseClients.size > 0) {
      const frame = `data: ${JSON.stringify(ev)}\n\n`;
      for (const res of this.sseClients) {
        try {
          res.write(frame);
        } catch {
          this.sseClients.delete(res);
        }
      }
    }
  }

  /**
   * Resolve bot usernames and IDs via Telegram getMe() for all enabled agents.
   */
  async initBots() {
    const enabled = this.config.agents.filter((a) => a.enabled !== false);
    if (enabled.length === 0) {
      throw new Error("No enabled agents configured.");
    }

    await Promise.all(
      this.config.agents.map(async (agent) => {
        if (!agent.botToken) return;
        try {
          const me = await this.telegram.getMe(agent.botToken);
          agent.botId = me.id;
          agent.username = me.username || agent.username;
          agent.canReadAllGroupMessages = Boolean(me.can_read_all_group_messages);
          if (!agent.name) agent.name = me.first_name || agent.id;
        } catch (err) {
          this.logger.warn(
            `[warn] getMe failed for agent "${agent.id}": ${err.message}`
          );
        }
      })
    );

    const listenerId = this.config.telegram.listenerAgentId;
    this.listenerAgent =
      (listenerId && this.config.agents.find((a) => a.id === listenerId)) ||
      enabled[0];

    if (!this.listenerAgent?.botToken) {
      throw new Error("Listener agent is missing a valid Telegram botToken.");
    }

    const pollingEnabled = this.config.telegram.polling !== false;
    if (pollingEnabled) {
      if (this.listenerAgent.canReadAllGroupMessages === false) {
        this.logger.warn(
          `[warn] Listener bot @${this.listenerAgent.username || this.listenerAgent.id} has Privacy Mode ON. ` +
            `To see normal group messages without @mentions, disable Privacy Mode in @BotFather (/setprivacy -> Disable) or make this bot a Group Admin.`
        );
      }

      await this.telegram
        .deleteWebhook(this.listenerAgent.botToken, {
          dropPendingUpdates: Boolean(this.config.telegram.dropPendingUpdates)
        })
        .catch((err) => {
          this.logger.warn(`[warn] deleteWebhook failed: ${err.message}`);
        });
    }

    return this.listenerAgent;
  }

  /**
   * Start the optional local HTTP relay server (/health, /incoming, /stop).
   * @returns {Promise<{ host: string, port: number }>}
   */
  async startHttpServer() {
    if (this.httpServer) {
      const addr = this.httpServer.address();
      return {
        host: this.config.server?.host || "127.0.0.1",
        port: typeof addr === "object" && addr ? addr.port : this.config.server?.port || 4789
      };
    }

    const host = this.config.server?.host || "127.0.0.1";
    const port = this.config.server?.port ?? 4789;

    this.httpServer = http.createServer(async (req, res) => {
      const reqUrl = new URL(req.url || "/", `http://${host}`);
      const urlPath = reqUrl.pathname;

      const requiredToken = this.config.server?.authToken;
      if (requiredToken && urlPath !== "/" && urlPath !== "/health") {
        const auth = req.headers.authorization || "";
        const qToken = reqUrl.searchParams.get("token");
        if (auth !== `Bearer ${requiredToken}` && qToken !== requiredToken) {
          res.statusCode = 401;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ ok: false, error: "Unauthorized" }));
          return;
        }
      }

      if (req.method === "GET" && urlPath === "/") {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(renderDashboardHtml());
        return;
      }

      if (req.method === "GET" && urlPath === "/events") {
        res.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache",
          Connection: "keep-alive"
        });
        res.write(": connected\n\n");
        this.sseClients.add(res);
        const hb = setInterval(() => {
          try {
            res.write(": ping\n\n");
          } catch {
            clearInterval(hb);
            this.sseClients.delete(res);
          }
        }, 20000);
        hb.unref();
        req.on("close", () => {
          clearInterval(hb);
          this.sseClients.delete(res);
        });
        return;
      }

      res.setHeader("Content-Type", "application/json");

      if (req.method === "GET" && urlPath === "/health") {
        res.end(
          JSON.stringify({
            ok: true,
            polling: this.config.telegram.polling !== false,
            mode: this.config.orchestrator.mode,
            maxTurns: this.config.orchestrator.maxTurns,
            agents: this.config.agents.map((a) => ({
              id: a.id,
              name: a.name,
              username: a.username,
              enabled: a.enabled !== false
            }))
          })
        );
        return;
      }

      if (req.method === "GET" && urlPath === "/api/state") {
        const cid = reqUrl.searchParams.get("chatId") || this.config.telegram.chatIds?.[0] || "";
        const pins = cid ? await this.knowledge.listPins(cid) : [];
        const notes = cid ? await this.knowledge.listNotes(cid) : [];
        res.end(
          JSON.stringify({
            ok: true,
            polling: this.config.telegram.polling !== false,
            mode: this.config.orchestrator.mode,
            maxTurns: this.config.orchestrator.maxTurns,
            chatIds: this.config.telegram.chatIds || [],
            rules: this.config.orchestrator.rules || [],
            builtinRules: BUILTIN_ROOM_RULES,
            agents: this.config.agents.map((a) => ({
              id: a.id,
              name: a.name,
              username: a.username,
              role: a.role,
              adapterType: a.adapter?.type || "mock",
              enabled: a.enabled !== false
            })),
            pins,
            notes
          })
        );
        return;
      }

      if (req.method === "GET" && urlPath === "/api/history") {
        const cid = reqUrl.searchParams.get("chatId") || this.config.telegram.chatIds?.[0] || "";
        const limit = Number.parseInt(reqUrl.searchParams.get("limit") || "40", 10) || 40;
        const entries = cid ? await this.store.getRecent(cid, limit) : [];
        res.end(JSON.stringify({ ok: true, chatId: cid, entries }));
        return;
      }

      if (req.method === "GET" && urlPath === "/api/kb") {
        const cid = reqUrl.searchParams.get("chatId") || this.config.telegram.chatIds?.[0] || "";
        const noteName = reqUrl.searchParams.get("note");
        if (!cid) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: "chatId is required" }));
          return;
        }
        if (noteName) {
          const content = await this.knowledge.readNote(cid, noteName);
          if (!content) {
            res.statusCode = 404;
            res.end(JSON.stringify({ ok: false, error: "Note not found" }));
            return;
          }
          res.end(JSON.stringify({ ok: true, content }));
          return;
        }
        const pins = await this.knowledge.listPins(cid);
        const notes = await this.knowledge.listNotes(cid);
        res.end(JSON.stringify({ ok: true, chatId: cid, pins, notes }));
        return;
      }

      if (req.method === "POST") {
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > 1024 * 1024) {
            res.statusCode = 413;
            res.end(JSON.stringify({ ok: false, error: "Payload too large" }));
            return;
          }
        }

        let body = {};
        try {
          body = raw ? JSON.parse(raw) : {};
        } catch {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: "Invalid JSON body" }));
          return;
        }

        if (urlPath === "/stop") {
          const cid = String(body.chatId || this.config.telegram.chatIds?.[0] || "");
          const active = cid ? this.activeRounds.get(cid) : null;
          if (active) {
            active.abort();
            this.activeRounds.delete(cid);
          }
          res.end(JSON.stringify({ ok: true, stopped: Boolean(active) }));
          return;
        }

        if (urlPath === "/api/agent/toggle") {
          const target = String(body.id || "").toLowerCase();
          const found = this.config.agents.find((a) => a.id.toLowerCase() === target);
          if (!found) {
            res.statusCode = 404;
            res.end(JSON.stringify({ ok: false, error: "Agent not found" }));
            return;
          }
          found.enabled = body.enabled !== undefined ? Boolean(body.enabled) : found.enabled === false;
          this.emitEvent("state_change", { agentId: found.id, enabled: found.enabled });
          res.end(JSON.stringify({ ok: true, id: found.id, enabled: found.enabled }));
          return;
        }

        if (urlPath === "/api/config") {
          if (body.mode !== undefined) {
            if (!VALID_MODES.has(body.mode)) {
              res.statusCode = 400;
              res.end(JSON.stringify({ ok: false, error: "Invalid mode" }));
              return;
            }
            this.config.orchestrator.mode = body.mode;
          }
          if (body.maxTurns !== undefined) {
            const n = Number.parseInt(body.maxTurns, 10);
            if (!Number.isInteger(n) || n < 1 || n > 30) {
              res.statusCode = 400;
              res.end(JSON.stringify({ ok: false, error: "maxTurns must be 1..30" }));
              return;
            }
            this.config.orchestrator.maxTurns = n;
          }
          if (typeof body.addRule === "string" && body.addRule.trim()) {
            this.config.orchestrator.rules = [
              ...(this.config.orchestrator.rules || []),
              body.addRule.trim()
            ];
          }
          if (Number.isInteger(body.delRuleIndex)) {
            const rules = [...(this.config.orchestrator.rules || [])];
            if (body.delRuleIndex >= 0 && body.delRuleIndex < rules.length) {
              rules.splice(body.delRuleIndex, 1);
              this.config.orchestrator.rules = rules;
            }
          }
          if (this.onConfigChanged) {
            await this.onConfigChanged(this.config).catch(() => {});
          }
          this.emitEvent("state_change", { mode: this.config.orchestrator.mode });
          res.end(
            JSON.stringify({
              ok: true,
              mode: this.config.orchestrator.mode,
              maxTurns: this.config.orchestrator.maxTurns,
              rules: this.config.orchestrator.rules || []
            })
          );
          return;
        }

        if (urlPath === "/api/pin") {
          const cid = String(body.chatId || this.config.telegram.chatIds?.[0] || "").trim();
          if (!cid) {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false, error: "chatId is required" }));
            return;
          }
          if (body.unpinIndex !== undefined) {
            const removed = await this.knowledge.removePin(cid, Number(body.unpinIndex));
            this.emitEvent("knowledge_change", { chatId: cid });
            res.end(JSON.stringify({ ok: true, removed }));
            return;
          }
          const added = await this.knowledge.addPin(cid, body.text, body.author || "Dashboard");
          this.emitEvent("knowledge_change", { chatId: cid });
          res.end(JSON.stringify({ ok: true, pin: added }));
          return;
        }

        if (urlPath === "/api/hello") {
          const cid = String(body.chatId || this.config.telegram.chatIds?.[0] || "").trim();
          if (!cid) {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false, error: "chatId is required" }));
            return;
          }
          const result = await this.announceOnline(cid, { lang: body.lang, delayMs: body.delayMs });
          res.end(JSON.stringify({ ok: true, ...result }));
          return;
        }

        if (urlPath === "/incoming") {
          const chatId = String(body.chatId || this.config.telegram.chatIds?.[0] || "").trim();
          const text = String(body.text || "").trim();
          if (!chatId || !text) {
            res.statusCode = 400;
            res.end(
              JSON.stringify({
                ok: false,
                error: "Both chatId (or configured telegram.chatIds[0]) and text are required."
              })
            );
            return;
          }

          try {
            const result = await this.triggerMessage({
              chatId,
              text,
              from: body.from || "User",
              username: body.username,
              messageId: body.messageId,
              wait: Boolean(body.wait)
            });
            res.end(JSON.stringify(result));
          } catch (err) {
            res.statusCode = 500;
            res.end(JSON.stringify({ ok: false, error: err.message }));
          }
          return;
        }
      }

      res.statusCode = 404;
      res.end(JSON.stringify({ ok: false, error: "Not found" }));
    });

    await new Promise((resolve, reject) => {
      this.httpServer.once("error", reject);
      this.httpServer.listen(port, host, () => {
        this.httpServer.removeListener("error", reject);
        resolve();
      });
    });

    const addr = this.httpServer.address();
    const boundPort = typeof addr === "object" && addr ? addr.port : port;
    return { host, port: boundPort };
  }

  /**
   * Close the local HTTP relay server and terminate any open SSE streams cleanly.
   */
  async stopHttpServer() {
    for (const res of this.sseClients) {
      try {
        res.end();
      } catch {
        // ignore
      }
    }
    this.sseClients.clear();
    if (!this.httpServer) return;
    const srv = this.httpServer;
    this.httpServer = null;
    if (typeof srv.closeAllConnections === "function") {
      srv.closeAllConnections();
    }
    await new Promise((resolve) => srv.close(() => resolve()));
  }

  /**
   * Start orchestrator: HTTP relay server (if enabled or polling=false) and optional Telegram polling.
   */
  async start() {
    if (this.running) return;
    await this.initBots();
    this.running = true;
    this.pollAbort = new AbortController();

    const pollingEnabled = this.config.telegram.polling !== false;
    const serverEnabled = Boolean(this.config.server?.enabled || !pollingEnabled);

    if (serverEnabled) {
      const { host, port } = await this.startHttpServer();
      this.logger.info(
        `[relay] Zero-Conflict HTTP Relay listening at http://${host}:${port}/incoming ` +
          `(polling=${pollingEnabled ? "on" : "off"}, mode=${this.config.orchestrator.mode}, ` +
          `maxTurns=${this.config.orchestrator.maxTurns})`
      );
    }

    if (this.config.telegram.announceOnStart && this.config.telegram.chatIds?.[0]) {
      await this.announceOnline(this.config.telegram.chatIds[0]).catch((err) => {
        this.logger.warn(`[warn] announceOnStart failed: ${err.message}`);
      });
    }

    if (!pollingEnabled) {
      this.logger.info(
        `[ready] Running in Zero-Conflict Relay Mode (no getUpdates polling). ` +
          `POST /incoming or run 'node bin/cli.mjs say "<message>"' to trigger bot-to-bot chat.`
      );
      await new Promise((resolve) => {
        if (!this.running || this.pollAbort.signal.aborted) {
          resolve();
          return;
        }
        this.pollAbort.signal.addEventListener("abort", () => resolve(), { once: true });
      });
      return;
    }

    this.logger.info(
      `[ready] Listening via @${this.listenerAgent.username || this.listenerAgent.id} ` +
        `(mode=${this.config.orchestrator.mode}, maxTurns=${this.config.orchestrator.maxTurns}, ` +
        `agents=${this.config.agents.filter((a) => a.enabled !== false).length})`
    );

    let backoffMs = 1000;
    let warned409 = false;
    while (this.running) {
      try {
        const updates = await this.telegram.getUpdates(this.listenerAgent.botToken, {
          offset: this.updateOffset,
          timeout: this.config.telegram.pollTimeoutSec ?? 25,
          signal: this.pollAbort.signal
        });
        backoffMs = 1000;
        warned409 = false;

        for (const update of updates) {
          this.updateOffset = update.update_id + 1;
          await this.handleUpdate(update);
        }
      } catch (err) {
        if (!this.running || this.pollAbort.signal.aborted) break;
        if (err?.statusCode === 409) {
          if (!warned409) {
            warned409 = true;
            this.logger.warn(
              `[conflict 409] Another gateway (e.g. Hermes/OpenClaw) is already polling @${this.listenerAgent.username || this.listenerAgent.id}. ` +
                `You do NOT need a new BotFather token: run with '--relay' (telegram.polling: false) or 'node bin/cli.mjs say "<message>"'.`
            );
          }
          await sleep(5000);
          continue;
        }
        this.logger.error(`[poll error] ${err.message} (retrying in ${backoffMs}ms)`);
        await sleep(backoffMs);
        backoffMs = Math.min(backoffMs * 2, 15000);
      }
    }
  }

  /**
   * Stop polling, HTTP relay server, and abort all active agent rounds.
   */
  stop() {
    this.running = false;
    if (this.pollAbort) {
      this.pollAbort.abort();
      this.pollAbort = null;
    }
    for (const controller of this.activeRounds.values()) {
      controller.abort();
    }
    this.activeRounds.clear();
    void this.stopHttpServer();
  }

  /**
   * @param {string} chatId
   */
  _getRouter(chatId) {
    if (!this.chatRouters.has(chatId)) {
      this.chatRouters.set(
        chatId,
        new TurnRouter({
          mode: this.config.orchestrator.mode,
          maxTurns: this.config.orchestrator.maxTurns,
          autoContinue: this.config.orchestrator.autoContinue,
          autoScaleTurns: this.config.orchestrator.autoScaleTurns !== false
        })
      );
    }
    const router = this.chatRouters.get(chatId);
    router.mode = this.config.orchestrator.mode;
    router.maxTurns = this.config.orchestrator.maxTurns;
    router.autoContinue = this.config.orchestrator.autoContinue;
    router.autoScaleTurns = this.config.orchestrator.autoScaleTurns !== false;
    return router;
  }

  /**
   * Check & record deduplication key for incoming triggers within dedupWindowMs.
   * @param {string} chatId
   * @param {string} text
   * @returns {boolean} true if duplicate within window
   */
  _isDuplicateTrigger(chatId, text) {
    const windowMs = this.config.server?.dedupWindowMs ?? 4000;
    if (windowMs <= 0) return false;

    const now = Date.now();
    for (const [k, ts] of this.recentTriggers.entries()) {
      if (now - ts > windowMs) this.recentTriggers.delete(k);
    }

    const key = `${chatId}::${text.trim()}`;
    const prevTs = this.recentTriggers.get(key);
    if (prevTs && now - prevTs <= windowMs) {
      return true;
    }
    this.recentTriggers.set(key, now);
    return false;
  }

  /**
   * Trigger a discussion round (or slash command) from either Telegram polling, HTTP /incoming, or CLI `say`.
   * @param {{
   *   chatId: string | number,
   *   text: string,
   *   from?: string,
   *   username?: string,
   *   messageId?: number,
   *   wait?: boolean
   * }} params
   */
  async triggerMessage({ chatId, text, from = "User", username, messageId, wait = false }) {
    const cid = String(chatId);
    const trimmed = String(text || "").trim();
    if (!trimmed) {
      return { ok: true, skipped: true, reason: "empty" };
    }

    if (this._isDuplicateTrigger(cid, trimmed)) {
      return { ok: true, deduped: true };
    }

    if (trimmed.startsWith("/")) {
      const handled = await this.handleCommand(
        { chat: { id: cid }, message_id: messageId },
        trimmed
      );
      if (handled) {
        return { ok: true, command: true };
      }
    }

    const appendedUser = await this.store.append(cid, {
      speaker: from,
      username: username || undefined,
      role: "user",
      agentId: null,
      text: trimmed,
      telegramMessageId: messageId ?? null
    });
    this.emitEvent("message", appendedUser);

    const existingRound = this.activeRounds.get(cid);
    if (existingRound) {
      if (!this.config.orchestrator.allowHumanInterrupt) {
        return { ok: true, skipped: true, reason: "busy" };
      }
      existingRound.abort();
      this.activeRounds.delete(cid);
    }

    const roundController = new AbortController();
    this.activeRounds.set(cid, roundController);

    const roundPromise = this.runRound({
      chatId: cid,
      triggerText: trimmed,
      replyToMessageId: messageId,
      signal: roundController.signal
    }).finally(() => {
      if (this.activeRounds.get(cid) === roundController) {
        this.activeRounds.delete(cid);
      }
    });

    if (wait) {
      const turns = await roundPromise;
      return { ok: true, turns };
    }

    roundPromise.catch((err) => {
      if (!roundController.signal.aborted) {
        this.logger.error(`[round error] ${err.message}`);
      }
    });

    return { ok: true, started: true };
  }

  /**
   * Process a single Telegram Update object.
   * @param {any} update
   */
  async handleUpdate(update) {
    const msg = update?.message;
    if (!msg) return;
    if (msg.from?.is_bot) return;

    const text = (msg.text || msg.caption || "").trim();
    if (!text) return;

    const chatId = String(msg.chat.id);
    const chatType = msg.chat.type || "private";
    const configuredChats = this.config.telegram.chatIds || [];

    if (configuredChats.length === 0) {
      if (
        this.config.telegram.autoBindGroup &&
        (chatType === "group" || chatType === "supergroup" || text.startsWith("/connect"))
      ) {
        configuredChats.push(chatId);
        this.logger.info(
          `[bind] Auto-bound chat ${chatId}${msg.chat.title ? ` (${msg.chat.title})` : ""}`
        );
        if (this.onGroupBound) {
          await this.onGroupBound(chatId, msg.chat.title).catch(() => {});
        }
      } else {
        return;
      }
    } else if (!configuredChats.includes(chatId)) {
      return;
    }

    const speakerName =
      [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ") ||
      msg.from?.username ||
      "User";

    await this.triggerMessage({
      chatId,
      text,
      from: speakerName,
      username: msg.from?.username || undefined,
      messageId: msg.message_id,
      wait: false
    });
  }

  /**
   * Handle slash commands inside the Telegram group.
   * @param {any} msg
   * @param {string} text
   * @returns {Promise<boolean>}
   */
  async handleCommand(msg, text) {
    const chatId = String(msg.chat.id);
    const [rawCmd, ...args] = text.split(/\s+/);
    const cmd = rawCmd.split("@")[0].toLowerCase();
    const replyToken = this.listenerAgent.botToken;

    const sendInfo = (body) =>
      this.telegram.sendMessage(replyToken, chatId, body, {
        replyToMessageId: msg.message_id
      });

    switch (cmd) {
      case "/connect": {
        const list = this.config.agents
          .map(
            (a) =>
              `• ${a.name} (@${a.username || a.id}) [${a.adapter?.type}] ${a.enabled === false ? "(muted)" : "✅"}`
          )
          .join("\n");
        await sendInfo(
          `🔗 Connected to group (${chatId})!\nMode: ${this.config.orchestrator.mode} | Max turns: ${this.config.orchestrator.maxTurns}\n\nAgents:\n${list}`
        );
        return true;
      }
      case "/agents": {
        const list = this.config.agents
          .map(
            (a) =>
              `• ${a.name} (@${a.username || a.id}) — ${a.adapter?.type} | ${a.enabled === false ? "🔇 muted" : "🔊 active"}\n  ${a.role || ""}`
          )
          .join("\n");
        await sendInfo(`🤖 Configured Agents:\n${list}`);
        return true;
      }
      case "/mode": {
        const nextMode = (args[0] || "").toLowerCase();
        if (!VALID_MODES.has(nextMode)) {
          await sendInfo(
            `Usage: /mode <${[...VALID_MODES].join("|")}>\nCurrent: ${this.config.orchestrator.mode}`
          );
          return true;
        }
        this.config.orchestrator.mode = nextMode;
        if (this.onConfigChanged) {
          await this.onConfigChanged(this.config).catch(() => {});
        }
        this.emitEvent("state_change", { mode: nextMode });
        await sendInfo(`⚙️ Routing mode switched to: ${nextMode}`);
        return true;
      }
      case "/turns": {
        const n = Number.parseInt(args[0], 10);
        if (!Number.isInteger(n) || n < 1 || n > 30) {
          await sendInfo(
            `Usage: /turns <1-30>\nCurrent maxTurns: ${this.config.orchestrator.maxTurns}`
          );
          return true;
        }
        this.config.orchestrator.maxTurns = n;
        if (this.onConfigChanged) {
          await this.onConfigChanged(this.config).catch(() => {});
        }
        this.emitEvent("state_change", { maxTurns: n });
        await sendInfo(`🔢 Max turns per prompt set to: ${n}`);
        return true;
      }
      case "/mute":
      case "/unmute": {
        const target = (args[0] || "").replace(/^@/, "").toLowerCase();
        const found = this.config.agents.find(
          (a) =>
            a.id.toLowerCase() === target ||
            (a.username && a.username.toLowerCase() === target) ||
            a.name.toLowerCase() === target
        );
        if (!found) {
          await sendInfo(`Agent "${args[0] || ""}" not found. Use /agents to list.`);
          return true;
        }
        found.enabled = cmd === "/unmute";
        this.emitEvent("state_change", { agentId: found.id, enabled: found.enabled });
        await sendInfo(
          `${found.enabled ? "🔊 Unmuted" : "🔇 Muted"} ${found.name} (@${found.username || found.id})`
        );
        return true;
      }
      case "/stop": {
        const active = this.activeRounds.get(chatId);
        if (active) {
          active.abort();
          this.activeRounds.delete(chatId);
          await sendInfo("🛑 Stopped current agent discussion.");
        } else {
          await sendInfo("No active discussion right now.");
        }
        return true;
      }
      case "/reset": {
        const active = this.activeRounds.get(chatId);
        if (active) {
          active.abort();
          this.activeRounds.delete(chatId);
        }
        await this.store.clear(chatId);
        this.emitEvent("state_change", { reset: chatId });
        await sendInfo("🧹 Shared conversation history cleared for this chat.");
        return true;
      }
      case "/pin": {
        const fact = args.join(" ").trim();
        if (!fact) {
          await sendInfo("Usage: /pin <important fact to remember>");
          return true;
        }
        await this.knowledge.addPin(chatId, fact, "User");
        this.emitEvent("knowledge_change", { chatId });
        await sendInfo(`📌 Pinned for this group: ${fact}`);
        return true;
      }
      case "/pins": {
        const pins = await this.knowledge.listPins(chatId);
        if (pins.length === 0) {
          await sendInfo("📌 No pinned facts yet. Add one with `/pin <fact>`.");
          return true;
        }
        await sendInfo(
          `📌 Pinned Facts:\n${pins.map((p, i) => `${i + 1}. ${p.text}`).join("\n")}`
        );
        return true;
      }
      case "/unpin": {
        const n = Number.parseInt(args[0], 10);
        const removed = await this.knowledge.removePin(chatId, n);
        if (!removed) {
          await sendInfo("Usage: /unpin <number> (use /pins to see numbers)");
          return true;
        }
        this.emitEvent("knowledge_change", { chatId });
        await sendInfo(`🗑️ Unpinned: ${removed.text}`);
        return true;
      }
      case "/kb":
      case "/notes": {
        const query = args.join(" ").trim();
        if (query) {
          const content = await this.knowledge.readNote(chatId, query);
          if (!content) {
            await sendInfo(`Note "${query}" not found. Use /kb to list notes.`);
            return true;
          }
          await sendInfo(content.slice(0, 3800));
          return true;
        }
        const notes = await this.knowledge.listNotes(chatId);
        const pins = await this.knowledge.listPins(chatId);
        const dirHint = this.knowledge.getChatDir(chatId);
        const lines = [
          `📚 Shared Knowledge (${pins.length} pins, ${notes.length} notes)`,
          dirHint ? `Folder: ${dirHint}` : null,
          notes.length > 0
            ? notes.map((n) => `• ${n.title} (${n.slug}) — ${n.preview}`).join("\n")
            : "No shared notes yet. Agents can save notes with [[NOTE: title | content]]."
        ].filter(Boolean);
        await sendInfo(lines.join("\n\n"));
        return true;
      }
      case "/rules": {
        const custom = this.config.orchestrator.rules || [];
        const all = [
          ...BUILTIN_ROOM_RULES.map((r, i) => `${i + 1}. [Built-in] ${r}`),
          ...custom.map((r, i) => `${BUILTIN_ROOM_RULES.length + i + 1}. [Custom #${i + 1}] ${r}`)
        ];
        await sendInfo(
          `📜 Room Rules:\n${all.join("\n")}\n\nManage: /rule add <text> | /rule del <custom#> | /rule clear`
        );
        return true;
      }
      case "/rule": {
        const sub = (args[0] || "").toLowerCase();
        const rest = args.slice(1).join(" ").trim();
        if (sub === "add" && rest) {
          this.config.orchestrator.rules = [...(this.config.orchestrator.rules || []), rest];
          if (this.onConfigChanged) {
            await this.onConfigChanged(this.config).catch(() => {});
          }
          this.emitEvent("state_change", { rules: this.config.orchestrator.rules });
          await sendInfo(`✅ Added room rule #${this.config.orchestrator.rules.length}: ${rest}`);
          return true;
        }
        if ((sub === "del" || sub === "rm" || sub === "remove") && rest) {
          const idx = Number.parseInt(rest, 10) - 1;
          const rules = [...(this.config.orchestrator.rules || [])];
          if (!Number.isInteger(idx) || idx < 0 || idx >= rules.length) {
            await sendInfo("Invalid custom rule number. Use /rules to inspect.");
            return true;
          }
          const [removed] = rules.splice(idx, 1);
          this.config.orchestrator.rules = rules;
          if (this.onConfigChanged) {
            await this.onConfigChanged(this.config).catch(() => {});
          }
          this.emitEvent("state_change", { rules });
          await sendInfo(`🗑️ Removed custom rule: ${removed}`);
          return true;
        }
        if (sub === "clear") {
          this.config.orchestrator.rules = [];
          if (this.onConfigChanged) {
            await this.onConfigChanged(this.config).catch(() => {});
          }
          this.emitEvent("state_change", { rules: [] });
          await sendInfo("🧹 Cleared all custom room rules.");
          return true;
        }
        await sendInfo("Usage: /rule add <text> | /rule del <custom#> | /rule clear");
        return true;
      }
      case "/summary":
      case "/recap": {
        const history = await this.store.getRecent(chatId, this.config.orchestrator.contextWindow);
        if (history.length === 0) {
          await sendInfo("No conversation history to summarize yet.");
          return true;
        }
        const enabled = this.config.agents.filter((a) => a.enabled !== false);
        const finalizer =
          (this.config.orchestrator.finalizerAgentId &&
            enabled.find((a) => a.id === this.config.orchestrator.finalizerAgentId)) ||
          enabled[0];
        if (!finalizer) {
          await sendInfo("No active agents available to summarize.");
          return true;
        }
        const summaryPrompt =
          "Summarize the recent group discussion into 3-6 concise bullet points (decisions, open questions, next actions). Reply in the user's language.";
        const raw = await this.adapterRunner(finalizer, {
          chatId,
          systemPrompt: summaryPrompt,
          userPrompt: buildUserPrompt({ history, agent: finalizer }),
          history,
          agents: this.config.agents,
          timeoutMs: this.config.orchestrator.agentTimeoutMs
        });
        const clean = parseControlTokens(raw).text || raw.trim();
        await this.telegram.sendMessage(finalizer.botToken, chatId, `📋 Summary:\n${clean}`);
        return true;
      }
      case "/status": {
        const recent = await this.store.getRecent(chatId);
        const pins = await this.knowledge.listPins(chatId);
        const notes = await this.knowledge.listNotes(chatId);
        const activeCount = this.config.agents.filter((a) => a.enabled !== false).length;
        await sendInfo(
          `📊 Status\n• Chat ID: ${chatId}\n• Mode: ${this.config.orchestrator.mode}\n• Max Turns: ${this.config.orchestrator.maxTurns}\n• Active Agents: ${activeCount}/${this.config.agents.length}\n• Stored Messages: ${recent.length}\n• Knowledge: ${pins.length} pins, ${notes.length} notes\n• Custom Rules: ${(this.config.orchestrator.rules || []).length}`
        );
        return true;
      }
      case "/hello":
      case "/ping": {
        await this.announceOnline(chatId);
        return true;
      }
      case "/help": {
        await sendInfo(
          [
            "📖 TALC Group Commands",
            "/connect — Verify group & agent bots",
            "/hello — Have every active bot check in",
            "/agents — List active/muted agents",
            "/mode <mention-first|round-robin|mention-only> — Switch routing",
            "/turns <1-20> — Set max turns per prompt",
            "/mute <agent> | /unmute <agent> — Toggle an agent",
            "/pin <fact> | /pins | /unpin <#> — Manage pinned room facts",
            "/kb [note] — List or read shared knowledge notes",
            "/rules | /rule add <text> | /rule del <#> — Manage room rules",
            "/summary — Summarize recent group conversation",
            "/stop — Halt ongoing agent conversation",
            "/reset — Clear shared history",
            "/status — Show current status"
          ].join("\n")
        );
        return true;
      }
      default:
        return false;
    }
  }

  /**
   * Have each active bot sequentially post a friendly online check-in greeting using its own token.
   * @param {string | number} chatId
   * @param {{ lang?: string, delayMs?: number }} [options]
   */
  async announceOnline(chatId, options = {}) {
    const lang = (options.lang || this.config.orchestrator.greetingLang || "ko").toLowerCase();
    const delayMs = options.delayMs ?? 450;
    const enabled = this.config.agents.filter((a) => a.enabled !== false && a.botToken);
    const announcedAgents = [];

    for (let i = 0; i < enabled.length; i++) {
      const agent = enabled[i];
      const handle = agent.username ? `@${agent.username}` : `@${agent.id}`;
      const roleSuffix = agent.role ? `\n(${agent.role})` : "";

      let text = agent.greeting;
      if (!text) {
        if (lang === "en") {
          const templatesEn = [
            `🟢 ${agent.name} is online! Ready to collaborate in real time.${roleSuffix}`,
            `✨ ${agent.name} connected! I can hear the whole team now.${roleSuffix}`,
            `⚡ ${agent.name} checked in! Mention ${handle} whenever you need me.${roleSuffix}`,
            `🤖 ${agent.name} joined the chat! Ready for multi-agent teamwork.${roleSuffix}`
          ];
          text = templatesEn[i % templatesEn.length];
        } else {
          const templatesKo = [
            `🟢 ${agent.name} 작동 시작! 이제 이 그룹에서 실시간으로 함께 대화할 준비가 됐어요.${roleSuffix}`,
            `✨ ${agent.name} 연결 완료! 다른 봇들 발언도 이제 실시간으로 듣고 있어요.${roleSuffix}`,
            `⚡ ${agent.name} 온라인! 이제 서로 티키타카할 준비 끝났습니다.${roleSuffix}`,
            `🤖 ${agent.name} 합류 완료! 편하게 ${handle} 불러주세요.${roleSuffix}`
          ];
          text = templatesKo[i % templatesKo.length];
        }
      }

      try {
        await this.telegram.sendChatAction(agent.botToken, chatId, "typing").catch(() => {});
        await this.telegram.sendMessage(agent.botToken, chatId, text);
        announcedAgents.push(agent.id);
        this.emitEvent("message", {
          chatId: String(chatId),
          speaker: agent.name,
          username: agent.username || agent.id,
          role: "agent",
          agentId: agent.id,
          text
        });
        this.logger.info(`[hello] ${agent.name} (@${agent.username || agent.id}) checked in.`);
      } catch (err) {
        this.logger.warn(`[warn] announceOnline failed for "${agent.id}": ${err.message}`);
      }

      if (delayMs > 0 && i < enabled.length - 1) {
        await sleep(delayMs);
      }
    }

    return { announced: announcedAgents.length, agents: announcedAgents };
  }

  /**
   * Execute one sequential multi-agent discussion round for a chat.
   * @param {{ chatId: string, triggerText: string, replyToMessageId?: number, signal: AbortSignal }} params
   */
  async runRound({ chatId, triggerText, replyToMessageId, signal }) {
    const router = this._getRouter(chatId);
    router.initRound({ triggerText, agents: this.config.agents });

    let lastMsgId = replyToMessageId;
    const roundSignatures = new Set();

    while (!signal.aborted) {
      const agent = router.nextSpeaker(this.config.agents);
      if (!agent) break;

      const history = await this.store.getRecent(
        chatId,
        this.config.orchestrator.contextWindow
      );
      const pins = await this.knowledge.listPins(chatId);
      const notes = await this.knowledge.listNotes(chatId);

      const systemPrompt = buildSystemPrompt({
        agent,
        agents: this.config.agents,
        mode: this.config.orchestrator.mode,
        rules: this.config.orchestrator.rules || [],
        pins,
        notes,
        sharedChatDir: this.knowledge.getChatDir(chatId)
      });
      const userPrompt = buildUserPrompt({ history, agent });

      this.emitEvent("turn_start", { chatId, agentId: agent.id, agentName: agent.name });

      // Periodic typing indicator while agent thinks
      const sendTyping = () =>
        this.telegram.sendChatAction(agent.botToken, chatId, "typing").catch(() => {});
      void sendTyping();
      const typingTimer = setInterval(sendTyping, 4000);
      typingTimer.unref();

      let rawReply = "";
      try {
        rawReply = await this.adapterRunner(agent, {
          chatId,
          systemPrompt,
          userPrompt,
          history,
          agents: this.config.agents,
          timeoutMs: this.config.orchestrator.agentTimeoutMs,
          signal
        });
      } catch (err) {
        clearInterval(typingTimer);
        if (signal.aborted) break;
        this.logger.error(`[agent ${agent.id} error] ${err.message}`);
        this.emitEvent("turn_error", {
          chatId,
          agentId: agent.id,
          agentName: agent.name,
          error: err.message
        });
        router.recordOutcome({
          speakerId: agent.id,
          outcome: { action: "pass", text: "" },
          agents: this.config.agents
        });
        continue;
      } finally {
        clearInterval(typingTimer);
      }

      if (signal.aborted) break;

      const parsedOutcome = parseControlTokens(rawReply);

      // Extract optional [[PIN: ...]] / [[NOTE: title | content]] tags
      let cleanText = parsedOutcome.text;
      if (parsedOutcome.action !== "pass" && parsedOutcome.text) {
        const extracted = extractKnowledgeTags(parsedOutcome.text);
        cleanText = extracted.cleanText;
        for (const fact of extracted.pins) {
          await this.knowledge.addPin(chatId, fact, agent.name);
        }
        for (const note of extracted.notes) {
          await this.knowledge.saveNote(chatId, { ...note, author: agent.name });
        }
        if (extracted.pins.length > 0 || extracted.notes.length > 0) {
          this.emitEvent("knowledge_change", { chatId });
        }
      }

      // Suppress near-identical duplicate replies within the same round
      const sig = normalizeForDedup(cleanText);
      const isDuplicate =
        this.config.orchestrator.dedupReplies !== false &&
        sig.length >= 16 &&
        roundSignatures.has(sig);

      const finalOutcome =
        isDuplicate || parsedOutcome.action === "pass" || !cleanText
          ? { action: "pass", text: "" }
          : { action: parsedOutcome.action, text: cleanText };

      router.recordOutcome({
        speakerId: agent.id,
        outcome: finalOutcome,
        agents: this.config.agents
      });

      if (finalOutcome.action === "pass" || !finalOutcome.text) {
        this.emitEvent("turn_pass", {
          chatId,
          agentId: agent.id,
          agentName: agent.name,
          deduped: isDuplicate
        });
        this.logger.info(
          `[turn] ${agent.name} -> [PASS${isDuplicate ? " (duplicate suppressed)" : ""}]`
        );
        continue;
      }

      if (sig) roundSignatures.add(sig);

      const sentList = await this.telegram.sendMessage(
        agent.botToken,
        chatId,
        finalOutcome.text,
        {
          replyToMessageId: this.config.orchestrator.replyToPrevious
            ? lastMsgId
            : undefined,
          signal
        }
      );

      if (sentList?.[0]?.message_id) {
        lastMsgId = sentList[0].message_id;
      }

      const appended = await this.store.append(chatId, {
        speaker: agent.name,
        username: agent.username || agent.id,
        role: "agent",
        agentId: agent.id,
        text: finalOutcome.text,
        telegramMessageId: lastMsgId ?? null
      });
      this.emitEvent("message", appended);

      this.logger.info(
        `[turn ${router.turnCount}/${router.effectiveMaxTurns}] ${agent.name}: ${finalOutcome.text.slice(0, 90)}${finalOutcome.text.length > 90 ? "..." : ""}`
      );

      if (finalOutcome.action === "done" || router.finished) break;

      const cooldownMs = this.config.orchestrator.cooldownMs ?? 600;
      if (cooldownMs > 0) {
        await sleep(cooldownMs);
      }
    }
    return router.turnCount;
  }
}
