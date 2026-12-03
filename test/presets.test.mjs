import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { maskToken, scanLocalBotProfiles } from "../src/presets.mjs";
import { runAutoImport } from "../src/wizard.mjs";
import { TelegramClient } from "../src/telegram.mjs";
import { loadConfig } from "../src/config.mjs";

const TOKEN_H1 = "111111:AAaaBBbbCCccDDddEEeeFFff1122";
const TOKEN_H2 = "222222:BBbbCCccDDddEEeeFFffGGgg2233";
const TOKEN_OC1 = "333333:CCccDDddEEeeFFffGGggHHhh3344";
const TOKEN_OC_LEFT = "444444:DDddEEeeFFffGGggHHhhIIii4455";

test("maskToken masks secret portion cleanly", () => {
  assert.equal(maskToken(TOKEN_H1), "111111:***1122");
  assert.equal(maskToken("invalid"), "***");
});

test("scanLocalBotProfiles discovers Hermes and OpenClaw bots offline from disk", async () => {
  const fakeHome = await mkdtemp(path.join(os.tmpdir(), "talc-home-"));
  try {
    // Hermes default + hermes2
    await mkdir(path.join(fakeHome, ".hermes", "profiles", "hermes2"), { recursive: true });
    await writeFile(
      path.join(fakeHome, ".hermes", ".env"),
      `TELEGRAM_BOT_TOKEN=${TOKEN_H1}\n`,
      "utf8"
    );
    await writeFile(
      path.join(fakeHome, ".hermes", "SOUL.md"),
      "이름: 도현\n",
      "utf8"
    );
    await writeFile(
      path.join(fakeHome, ".hermes", "profiles", "hermes2", ".env"),
      `TELEGRAM_BOT_TOKEN=${TOKEN_H2}\n`,
      "utf8"
    );
    await writeFile(
      path.join(fakeHome, ".hermes", "profiles", "hermes2", "SOUL.md"),
      "name: 이든\n",
      "utf8"
    );

    // OpenClaw config + .env (even when gateway is offline/503)
    await mkdir(path.join(fakeHome, ".openclaw"), { recursive: true });
    await writeFile(
      path.join(fakeHome, ".openclaw", ".env"),
      `OC_MAIN_TOKEN=${TOKEN_OC1}\n`,
      "utf8"
    );
    await writeFile(
      path.join(fakeHome, ".openclaw", "openclaw.json"),
      JSON.stringify({
        agents: {
          list: [
            { id: "main", name: "서진", role: "System coordinator" },
            { id: "jaehee", name: "재희" }
          ]
        },
        channels: {
          telegram: {
            accounts: {
              main: { botToken: "${OC_MAIN_TOKEN}" },
              jaehee: { botToken: TOKEN_OC_LEFT }
            }
          }
        }
      }),
      "utf8"
    );

    const { profiles } = await scanLocalBotProfiles({ homeDir: fakeHome });
    assert.equal(profiles.length, 4);
    assert.deepEqual(
      profiles.map((p) => `${p.source}:${p.name}`).sort(),
      ["hermes:도현", "hermes:이든", "openclaw:서진", "openclaw:재희"].sort()
    );

    const ocMain = profiles.find((p) => p.id === "openclaw-main");
    assert.equal(ocMain.adapter.command, "openclaw");
    assert.deepEqual(ocMain.adapter.args, ["agent", "--agent", "main", "--message", "{{prompt}}"]);
  } finally {
    await rm(fakeHome, { recursive: true, force: true });
  }
});

test("runAutoImport filters bots by group membership, writes config/.env, and sends hello check-ins", async () => {
  const fakeHome = await mkdtemp(path.join(os.tmpdir(), "talc-auto-home-"));
  const workDir = await mkdtemp(path.join(os.tmpdir(), "talc-auto-work-"));
  const sentMessages = [];

  const bots = new Map([
    [TOKEN_H1, { id: 111111, username: "dohyun_bot", first_name: "도현", status: "member" }],
    [TOKEN_OC1, { id: 333333, username: "seojin_bot", first_name: "서진", status: "administrator" }],
    [TOKEN_OC_LEFT, { id: 444444, username: "jaehee_bot", first_name: "재희", status: "left" }]
  ]);

  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const m = req.url.match(/^\/bot([^/]+)\/([A-Za-z0-9_]+)$/);
      res.setHeader("Content-Type", "application/json");
      if (!m || !bots.has(m[1])) {
        res.statusCode = 401;
        res.end(JSON.stringify({ ok: false, error_code: 401, description: "Unauthorized" }));
        return;
      }
      const [, token, method] = m;
      const bot = bots.get(token);
      const body = raw ? JSON.parse(raw) : {};
      if (method === "getMe") {
        res.end(JSON.stringify({ ok: true, result: { ...bot, is_bot: true, can_read_all_group_messages: true } }));
        return;
      }
      if (method === "getChatMember") {
        res.end(JSON.stringify({ ok: true, result: { status: bot.status } }));
        return;
      }
      if (method === "sendMessage") {
        sentMessages.push({ token, username: bot.username, text: body.text });
        res.end(JSON.stringify({ ok: true, result: { message_id: sentMessages.length } }));
        return;
      }
      res.end(JSON.stringify({ ok: true, result: true }));
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const telegram = new TelegramClient({ apiBase: `http://127.0.0.1:${addr.port}` });

  try {
    await mkdir(path.join(fakeHome, ".hermes"), { recursive: true });
    await writeFile(path.join(fakeHome, ".hermes", ".env"), `TELEGRAM_BOT_TOKEN=${TOKEN_H1}\n`, "utf8");
    await mkdir(path.join(fakeHome, ".openclaw"), { recursive: true });
    await writeFile(
      path.join(fakeHome, ".openclaw", "openclaw.json"),
      JSON.stringify({
        channels: {
          telegram: {
            accounts: {
              main: { botToken: TOKEN_OC1 },
              jaehee: { botToken: TOKEN_OC_LEFT }
            }
          }
        }
      }),
      "utf8"
    );

    const configPath = path.join(workDir, "agent-chat.config.json");
    const envPath = path.join(workDir, ".env");

    const res = await runAutoImport({
      configPath,
      envPath,
      chatId: "-5452403770",
      relay: true,
      noStart: true,
      homeDir: fakeHome,
      telegram
    });

    assert.equal(res.importedCount, 2); // jaehee_bot excluded because status === "left"
    const loaded = await loadConfig(configPath, { envPath, env: {} });
    assert.equal(loaded.telegram.polling, false);
    assert.equal(loaded.orchestrator.agentTimeoutMs, 180000);
    assert.equal(loaded.orchestrator.autoScaleTurns, true);
    assert.equal(loaded.agents.length, 2);

    // Both imported bots (Hermes + OpenClaw) sent their hello check-in greeting
    assert.equal(sentMessages.length, 2);
    assert.deepEqual(
      sentMessages.map((m) => m.username),
      ["dohyun_bot", "seojin_bot"]
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await rm(fakeHome, { recursive: true, force: true });
    await rm(workDir, { recursive: true, force: true });
  }
});
