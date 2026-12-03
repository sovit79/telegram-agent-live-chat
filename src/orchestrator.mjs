import http from "node:http";
import { runAgentTurn } from "./adapters/index.mjs";
import { buildSystemPrompt, buildUserPrompt } from "./prompt.mjs";
import { parseControlTokens, TurnRouter } from "./router.mjs";
import { VALID_MODES } from "./config.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Local multi-agent orchestrator bridging Telegram group messages and local AI agents.
 */
export class Orchestrator {
  /**
   * @param {{
   *   config: any,
   *   telegram: import("./telegram.mjs").TelegramClient,
   *   store: import("./store.mjs").SharedContextStore,
   *   adapterRunner?: typeof runAgentTurn,
   *   onGroupBound?: (chatId: string, title?: string) => Promise<void> | void,
   *   logger?: { info: Function, warn: Function, error: Function }
   * }} deps
   */
  constructor({ config, telegram, store, adapterRunner, onGroupBound, logger }) {
    this.config = config;
    this.telegram = telegram;
    this.store = store;
    this.adapterRunner = adapterRunner || runAgentTurn;
    this.onGroupBound = onGroupBound || null;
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
      res.setHeader("Content-Type", "application/json");
      const urlPath = (req.url || "/").split("?")[0];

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

      if (req.method === "POST" && (urlPath === "/incoming" || urlPath === "/stop")) {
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
   * Close the local HTTP relay server if running.
   */
  async stopHttpServer() {
    if (!this.httpServer) return;
    const srv = this.httpServer;
    this.httpServer = null;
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
          autoContinue: this.config.orchestrator.autoContinue
        })
      );
    }
    const router = this.chatRouters.get(chatId);
    router.mode = this.config.orchestrator.mode;
    router.maxTurns = this.config.orchestrator.maxTurns;
    router.autoContinue = this.config.orchestrator.autoContinue;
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

    await this.store.append(cid, {
      speaker: from,
      username: username || undefined,
      role: "user",
      agentId: null,
      text: trimmed,
      telegramMessageId: messageId ?? null
    });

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
        await sendInfo(`⚙️ Routing mode switched to: ${nextMode}`);
        return true;
      }
      case "/turns": {
        const n = Number.parseInt(args[0], 10);
        if (!Number.isInteger(n) || n < 1 || n > 20) {
          await sendInfo(
            `Usage: /turns <1-20>\nCurrent maxTurns: ${this.config.orchestrator.maxTurns}`
          );
          return true;
        }
        this.config.orchestrator.maxTurns = n;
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
        await sendInfo("🧹 Shared conversation history cleared for this chat.");
        return true;
      }
      case "/status": {
        const recent = await this.store.getRecent(chatId);
        const activeCount = this.config.agents.filter((a) => a.enabled !== false).length;
        await sendInfo(
          `📊 Status\n• Chat ID: ${chatId}\n• Mode: ${this.config.orchestrator.mode}\n• Max Turns: ${this.config.orchestrator.maxTurns}\n• Active Agents: ${activeCount}/${this.config.agents.length}\n• Stored Messages: ${recent.length}`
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
            "📖 Agent Live Chat Commands",
            "/connect — Verify group & agent bots",
            "/hello — Have every active bot say hello in the group",
            "/agents — List active/muted agents",
            "/mode <mention-first|round-robin|mention-only> — Switch turn routing",
            "/turns <1-20> — Set max turns per message",
            "/mute <agent> | /unmute <agent> — Toggle an agent",
            "/stop — Halt ongoing agent conversation",
            "/reset — Clear shared history",
            "/status — Show current orchestrator status"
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

    while (!signal.aborted) {
      const agent = router.nextSpeaker(this.config.agents);
      if (!agent) break;

      const history = await this.store.getRecent(
        chatId,
        this.config.orchestrator.contextWindow
      );

      const systemPrompt = buildSystemPrompt({
        agent,
        agents: this.config.agents,
        mode: this.config.orchestrator.mode
      });
      const userPrompt = buildUserPrompt({ history, agent });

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

      const outcome = parseControlTokens(rawReply);
      router.recordOutcome({
        speakerId: agent.id,
        outcome,
        agents: this.config.agents
      });

      if (outcome.action === "pass" || !outcome.text) {
        this.logger.info(`[turn] ${agent.name} -> [PASS]`);
        continue;
      }

      const sentList = await this.telegram.sendMessage(
        agent.botToken,
        chatId,
        outcome.text,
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

      await this.store.append(chatId, {
        speaker: agent.name,
        username: agent.username || agent.id,
        role: "agent",
        agentId: agent.id,
        text: outcome.text,
        telegramMessageId: lastMsgId ?? null
      });

      this.logger.info(
        `[turn ${router.turnCount}/${router.maxTurns}] ${agent.name}: ${outcome.text.slice(0, 90)}${outcome.text.length > 90 ? "..." : ""}`
      );

      if (outcome.action === "done" || router.finished) break;

      const cooldownMs = this.config.orchestrator.cooldownMs ?? 600;
      if (cooldownMs > 0) {
        await sleep(cooldownMs);
      }
    }
    return router.turnCount;
  }
}
