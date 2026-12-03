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
    /** @type {Map<string, AbortController>} */
    this.activeRounds = new Map();
    /** @type {Map<string, TurnRouter>} */
    this.chatRouters = new Map();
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

    return this.listenerAgent;
  }

  /**
   * Start long-polling loop until stop() is called.
   */
  async start() {
    if (this.running) return;
    await this.initBots();
    this.running = true;
    this.pollAbort = new AbortController();

    this.logger.info(
      `[ready] Listening via @${this.listenerAgent.username || this.listenerAgent.id} ` +
        `(mode=${this.config.orchestrator.mode}, maxTurns=${this.config.orchestrator.maxTurns}, ` +
        `agents=${this.config.agents.filter((a) => a.enabled !== false).length})`
    );

    let backoffMs = 1000;
    while (this.running) {
      try {
        const updates = await this.telegram.getUpdates(this.listenerAgent.botToken, {
          offset: this.updateOffset,
          timeout: this.config.telegram.pollTimeoutSec ?? 25,
          signal: this.pollAbort.signal
        });
        backoffMs = 1000;

        for (const update of updates) {
          this.updateOffset = update.update_id + 1;
          await this.handleUpdate(update);
        }
      } catch (err) {
        if (!this.running || this.pollAbort.signal.aborted) break;
        this.logger.error(`[poll error] ${err.message} (retrying in ${backoffMs}ms)`);
        await sleep(backoffMs);
        backoffMs = Math.min(backoffMs * 2, 15000);
      }
    }
  }

  /**
   * Stop polling and abort all active agent rounds.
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

    if (text.startsWith("/")) {
      const handled = await this.handleCommand(msg, text);
      if (handled) return;
    }

    const speakerName =
      [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ") ||
      msg.from?.username ||
      "User";

    await this.store.append(chatId, {
      speaker: speakerName,
      username: msg.from?.username || undefined,
      role: "user",
      agentId: null,
      text,
      telegramMessageId: msg.message_id
    });

    // Interrupt an in-progress round in the same chat if human chimes in
    const existingRound = this.activeRounds.get(chatId);
    if (existingRound) {
      if (!this.config.orchestrator.allowHumanInterrupt) {
        return;
      }
      existingRound.abort();
      this.activeRounds.delete(chatId);
    }

    const roundController = new AbortController();
    this.activeRounds.set(chatId, roundController);

    // Run discussion round asynchronously so polling remains responsive (e.g. /stop or new human message)
    this.runRound({
      chatId,
      triggerText: text,
      replyToMessageId: msg.message_id,
      signal: roundController.signal
    })
      .catch((err) => {
        if (!roundController.signal.aborted) {
          this.logger.error(`[round error] ${err.message}`);
        }
      })
      .finally(() => {
        if (this.activeRounds.get(chatId) === roundController) {
          this.activeRounds.delete(chatId);
        }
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
      case "/help": {
        await sendInfo(
          [
            "📖 Agent Live Chat Commands",
            "/connect — Verify group & agent bots",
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
  }
}
