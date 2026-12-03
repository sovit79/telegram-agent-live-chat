import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { Orchestrator } from "../src/orchestrator.mjs";
import { SharedContextStore } from "../src/store.mjs";
import { TelegramClient } from "../src/telegram.mjs";

const TOKENS = {
  openclaw: "111111:AAaaBBbbCCccDDddEEeeFFff1122",
  hermes: "222222:BBbbCCccDDddEEeeFFffGGgg2233",
  jcode: "333333:CCccDDddEEeeFFffGGggHHhh3344"
};

/**
 * Create an in-process mock Telegram Bot API HTTP server recording all bot calls.
 */
function createMockTelegramServer() {
  const sentMessages = [];
  const chatActions = [];
  const calledMethods = [];
  let nextMsgId = 100;

  const botsByToken = new Map([
    [TOKENS.openclaw, { id: 111111, is_bot: true, first_name: "OpenClaw", username: "openclaw_bot", can_read_all_group_messages: true }],
    [TOKENS.hermes, { id: 222222, is_bot: true, first_name: "Hermes", username: "hermes_bot", can_read_all_group_messages: true }],
    [TOKENS.jcode, { id: 333333, is_bot: true, first_name: "jcode", username: "jcode_bot", can_read_all_group_messages: true }]
  ]);

  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const m = req.url.match(/^\/bot([^/]+)\/([A-Za-z0-9_]+)$/);
      res.setHeader("Content-Type", "application/json");
      if (!m) {
        res.statusCode = 404;
        res.end(JSON.stringify({ ok: false, error_code: 404, description: "Not found" }));
        return;
      }
      const [, token, method] = m;
      calledMethods.push(method);
      const body = raw ? JSON.parse(raw) : {};
      const bot = botsByToken.get(token);
      if (!bot) {
        res.statusCode = 401;
        res.end(JSON.stringify({ ok: false, error_code: 401, description: "Unauthorized" }));
        return;
      }

      if (method === "getMe") {
        res.end(JSON.stringify({ ok: true, result: bot }));
        return;
      }
      if (method === "deleteWebhook") {
        res.end(JSON.stringify({ ok: true, result: true }));
        return;
      }
      if (method === "sendChatAction") {
        chatActions.push({ token, username: bot.username, chatId: body.chat_id, action: body.action });
        res.end(JSON.stringify({ ok: true, result: true }));
        return;
      }
      if (method === "sendMessage") {
        const msgId = ++nextMsgId;
        sentMessages.push({
          token,
          username: bot.username,
          chatId: String(body.chat_id),
          text: body.text,
          messageId: msgId
        });
        res.end(
          JSON.stringify({
            ok: true,
            result: { message_id: msgId, chat: { id: body.chat_id }, text: body.text }
          })
        );
        return;
      }
      res.end(JSON.stringify({ ok: true, result: [] }));
    });
  });

  return { server, sentMessages, chatActions, calledMethods };
}

test("Orchestrator routes sequential multi-agent conversation, mentions, PASS suppression, and commands", async () => {
  const mockTg = createMockTelegramServer();
  await new Promise((resolve) => mockTg.server.listen(0, "127.0.0.1", resolve));
  const addr = mockTg.server.address();
  const telegram = new TelegramClient({ apiBase: `http://127.0.0.1:${addr.port}` });

  const config = {
    telegram: {
      chatIds: [],
      autoBindGroup: true,
      listenerAgentId: "openclaw",
      dropPendingUpdates: true,
      replyToPrevious: false
    },
    orchestrator: {
      mode: "mention-first",
      maxTurns: 6,
      cooldownMs: 0,
      contextWindow: 30,
      agentTimeoutMs: 5000,
      autoContinue: true,
      allowHumanInterrupt: true
    },
    agents: [
      {
        id: "openclaw",
        name: "OpenClaw",
        botToken: TOKENS.openclaw,
        role: "Coordinator",
        enabled: true,
        adapter: {
          type: "mock",
          delayMs: 0,
          scriptedReplies: [
            "Architecture looks solid. @jcode_bot can you confirm API schema?"
          ]
        }
      },
      {
        id: "hermes",
        name: "Hermes",
        botToken: TOKENS.hermes,
        role: "Reviewer",
        enabled: true,
        adapter: {
          type: "mock",
          delayMs: 0,
          scriptedReplies: ["[PASS]"]
        }
      },
      {
        id: "jcode",
        name: "jcode",
        botToken: TOKENS.jcode,
        role: "Engineer",
        enabled: true,
        adapter: {
          type: "mock",
          delayMs: 0,
          scriptedReplies: ["Confirmed — schema is backwards-compatible. [DONE]"]
        }
      }
    ]
  };

  const store = new SharedContextStore({ historyDir: null, contextWindow: 30 });
  const silentLogger = { info: () => {}, warn: () => {}, error: () => {} };
  const orchestrator = new Orchestrator({
    config,
    telegram,
    store,
    logger: silentLogger
  });

  try {
    await orchestrator.initBots();

    // 1. Human sends a message in a new group -> autoBindGroup binds -100999
    await orchestrator.handleUpdate({
      update_id: 1,
      message: {
        message_id: 10,
        chat: { id: -100999, type: "supergroup", title: "AI Dev Room" },
        from: { id: 999, is_bot: false, first_name: "Sovit", username: "sovit" },
        text: "Review the v2 API plan"
      }
    });

    // Wait for async round to finish
    for (let i = 0; i < 40 && orchestrator.activeRounds.size > 0; i++) {
      await new Promise((r) => setTimeout(r, 25));
    }

    assert.deepEqual(config.telegram.chatIds, ["-100999"]);

    // Bot messages from Telegram itself (is_bot: true) must be ignored
    await orchestrator.handleUpdate({
      update_id: 2,
      message: {
        message_id: 11,
        chat: { id: -100999, type: "supergroup" },
        from: { id: 111111, is_bot: true, first_name: "OpenClaw", username: "openclaw_bot" },
        text: "Echo from bot"
      }
    });

    // OpenClaw spoke first using OpenClaw token, mentioned @jcode_bot -> jcode spoke second using jcode token & ended with [DONE]
    // Hermes was skipped because jcode ended with [DONE] (or if queued, PASS is suppressed)
    assert.equal(mockTg.sentMessages.length, 2);
    assert.equal(mockTg.sentMessages[0].username, "openclaw_bot");
    assert.equal(mockTg.sentMessages[0].token, TOKENS.openclaw);
    assert.match(mockTg.sentMessages[0].text, /@jcode_bot/);

    assert.equal(mockTg.sentMessages[1].username, "jcode_bot");
    assert.equal(mockTg.sentMessages[1].token, TOKENS.jcode);
    assert.equal(mockTg.sentMessages[1].text, "Confirmed — schema is backwards-compatible.");

    // Typing indicators were sent by each speaking bot
    assert.ok(mockTg.chatActions.some((a) => a.username === "openclaw_bot" && a.action === "typing"));
    assert.ok(mockTg.chatActions.some((a) => a.username === "jcode_bot" && a.action === "typing"));

    // Shared store has User + OpenClaw + jcode = 3 messages
    const history = await store.getRecent("-100999");
    assert.equal(history.length, 3);

    // 2. Test slash commands: /mode, /mute, /reset
    await orchestrator.handleUpdate({
      update_id: 3,
      message: {
        message_id: 12,
        chat: { id: -100999, type: "supergroup" },
        from: { id: 999, is_bot: false, first_name: "Sovit" },
        text: "/mode round-robin"
      }
    });
    assert.equal(config.orchestrator.mode, "round-robin");

    await orchestrator.handleUpdate({
      update_id: 4,
      message: {
        message_id: 13,
        chat: { id: -100999, type: "supergroup" },
        from: { id: 999, is_bot: false, first_name: "Sovit" },
        text: "/mute hermes"
      }
    });
    assert.equal(config.agents.find((a) => a.id === "hermes").enabled, false);

    await orchestrator.handleUpdate({
      update_id: 5,
      message: {
        message_id: 14,
        chat: { id: -100999, type: "supergroup" },
        from: { id: 999, is_bot: false, first_name: "Sovit" },
        text: "/reset"
      }
    });
    const cleared = await store.getRecent("-100999");
    assert.equal(cleared.length, 0);
  } finally {
    orchestrator.stop();
    await new Promise((resolve) => mockTg.server.close(resolve));
  }
});

test("Zero-Conflict Relay Mode never calls getUpdates/deleteWebhook, serves HTTP /incoming, and deduplicates triggers", async () => {
  const mockTg = createMockTelegramServer();
  await new Promise((resolve) => mockTg.server.listen(0, "127.0.0.1", resolve));
  const addr = mockTg.server.address();
  const telegram = new TelegramClient({ apiBase: `http://127.0.0.1:${addr.port}` });

  const config = {
    telegram: {
      polling: false,
      chatIds: ["-100777"],
      autoBindGroup: false,
      listenerAgentId: "openclaw",
      dropPendingUpdates: true,
      replyToPrevious: false
    },
    server: {
      enabled: true,
      host: "127.0.0.1",
      port: 0,
      dedupWindowMs: 4000
    },
    orchestrator: {
      mode: "mention-first",
      maxTurns: 4,
      cooldownMs: 0,
      contextWindow: 30,
      agentTimeoutMs: 5000,
      autoContinue: true,
      allowHumanInterrupt: true
    },
    agents: [
      {
        id: "openclaw",
        name: "OpenClaw",
        botToken: TOKENS.openclaw,
        role: "Coordinator",
        enabled: true,
        adapter: {
          type: "mock",
          delayMs: 0,
          scriptedReplies: ["Relay works! @hermes_bot check this."]
        }
      },
      {
        id: "hermes",
        name: "Hermes",
        botToken: TOKENS.hermes,
        role: "Reviewer",
        enabled: true,
        adapter: {
          type: "mock",
          delayMs: 0,
          scriptedReplies: ["Confirmed with zero polling conflict. [DONE]"]
        }
      }
    ]
  };

  const store = new SharedContextStore({ historyDir: null, contextWindow: 30 });
  const silentLogger = { info: () => {}, warn: () => {}, error: () => {} };
  const orchestrator = new Orchestrator({
    config,
    telegram,
    store,
    logger: silentLogger
  });

  try {
    await orchestrator.initBots();
    const { host, port } = await orchestrator.startHttpServer();
    const base = `http://${host}:${port}`;

    // 1. Neither getUpdates nor deleteWebhook was called
    assert.equal(mockTg.calledMethods.includes("getUpdates"), false);
    assert.equal(mockTg.calledMethods.includes("deleteWebhook"), false);

    // 2. GET /health reflects polling: false
    const healthRes = await fetch(`${base}/health`);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.polling, false);

    // 3. POST /incoming triggers full multi-agent round using wait: true
    const incomingRes = await fetch(`${base}/incoming`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chatId: "-100777",
        from: "usdt",
        text: "Start HQ discussion",
        wait: true
      })
    });
    const incomingJson = await incomingRes.json();
    assert.equal(incomingJson.ok, true);
    assert.equal(incomingJson.turns, 2);

    assert.equal(mockTg.sentMessages.length, 2);
    assert.equal(mockTg.sentMessages[0].token, TOKENS.openclaw);
    assert.equal(mockTg.sentMessages[1].token, TOKENS.hermes);

    // 4. Duplicate POST /incoming from a second gateway within dedupWindowMs is deduped cleanly
    const dupRes = await fetch(`${base}/incoming`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chatId: "-100777",
        from: "usdt",
        text: "Start HQ discussion",
        wait: true
      })
    });
    const dupJson = await dupRes.json();
    assert.equal(dupJson.ok, true);
    assert.equal(dupJson.deduped, true);
    assert.equal(mockTg.sentMessages.length, 2);
  } finally {
    orchestrator.stop();
    await orchestrator.stopHttpServer();
    await new Promise((resolve) => mockTg.server.close(resolve));
  }
});

test("announceOnline and /hello make each active bot greet the group using its own token", async () => {
  const mockTg = createMockTelegramServer();
  await new Promise((resolve) => mockTg.server.listen(0, "127.0.0.1", resolve));
  const addr = mockTg.server.address();
  const telegram = new TelegramClient({ apiBase: `http://127.0.0.1:${addr.port}` });

  const config = {
    telegram: {
      polling: false,
      chatIds: ["-100888"],
      autoBindGroup: false,
      listenerAgentId: "openclaw",
      dropPendingUpdates: true,
      replyToPrevious: false
    },
    orchestrator: {
      mode: "mention-first",
      maxTurns: 4,
      cooldownMs: 0,
      contextWindow: 30,
      agentTimeoutMs: 5000,
      autoContinue: true,
      allowHumanInterrupt: true,
      greetingLang: "ko"
    },
    agents: [
      { id: "openclaw", name: "OpenClaw", botToken: TOKENS.openclaw, role: "Coordinator", enabled: true, adapter: { type: "mock" } },
      { id: "hermes", name: "Hermes", botToken: TOKENS.hermes, role: "Reviewer", enabled: true, adapter: { type: "mock" } },
      { id: "jcode", name: "jcode", botToken: TOKENS.jcode, role: "Muted", enabled: false, adapter: { type: "mock" } }
    ]
  };

  const store = new SharedContextStore({ historyDir: null, contextWindow: 30 });
  const silentLogger = { info: () => {}, warn: () => {}, error: () => {} };
  const orchestrator = new Orchestrator({ config, telegram, store, logger: silentLogger });

  try {
    await orchestrator.initBots();

    const res = await orchestrator.announceOnline("-100888", { delayMs: 0 });
    assert.equal(res.announced, 2);
    assert.deepEqual(res.agents, ["openclaw", "hermes"]);

    assert.equal(mockTg.sentMessages.length, 2);
    assert.equal(mockTg.sentMessages[0].token, TOKENS.openclaw);
    assert.match(mockTg.sentMessages[0].text, /OpenClaw/);
    assert.equal(mockTg.sentMessages[1].token, TOKENS.hermes);
    assert.match(mockTg.sentMessages[1].text, /Hermes/);

    // Verify typing indicator was sent for each active bot
    assert.ok(mockTg.chatActions.some((a) => a.username === "openclaw_bot" && a.action === "typing"));
    assert.ok(mockTg.chatActions.some((a) => a.username === "hermes_bot" && a.action === "typing"));

    // /hello slash command also triggers roll call
    await orchestrator.triggerMessage({ chatId: "-100888", text: "/hello", from: "usdt" });
    assert.equal(mockTg.sentMessages.length, 4);
  } finally {
    orchestrator.stop();
    await new Promise((resolve) => mockTg.server.close(resolve));
  }
});
