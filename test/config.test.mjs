import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { interpolateEnv, parseEnv, saveEnvFile, toEnvKey } from "../src/env.mjs";
import { loadConfig, parseBotSpec, saveConfig } from "../src/config.mjs";

test("parseEnv and interpolateEnv resolve tokens and report missing vars", () => {
  const parsed = parseEnv(`
    # comment
    TELEGRAM_TOKEN_OPENCLAW="123456:ABC_def"
    OTHER='hello world'
  `);
  assert.equal(parsed.TELEGRAM_TOKEN_OPENCLAW, "123456:ABC_def");
  assert.equal(parsed.OTHER, "hello world");

  const resolved = interpolateEnv(
    { token: "${TELEGRAM_TOKEN_OPENCLAW}", fallback: "${MISSING:-defaultVal}" },
    parsed
  );
  assert.equal(resolved.token, "123456:ABC_def");
  assert.equal(resolved.fallback, "defaultVal");

  assert.throws(
    () => interpolateEnv({ token: "${NO_SUCH_VAR}" }, parsed),
    /Missing required environment variable: NO_SUCH_VAR/
  );
  assert.equal(toEnvKey("openclaw-v2"), "TELEGRAM_TOKEN_OPENCLAW_V2");
});

test("parseBotSpec parses telegram tokens containing colons cleanly", () => {
  const cliSpec = parseBotSpec("openclaw:123456789:AAbbCCddEEff1122334455:cli:openclaw --fast");
  assert.equal(cliSpec.id, "openclaw");
  assert.equal(cliSpec.botToken, "123456789:AAbbCCddEEff1122334455");
  assert.equal(cliSpec.adapter.type, "cli");
  assert.equal(cliSpec.adapter.command, "openclaw");
  assert.deepEqual(cliSpec.adapter.args, ["--fast"]);

  const oaiSpec = parseBotSpec("hermes:987654321:ZZyyXXwwVVuu1122334455:openai:http://127.0.0.1:11434/v1|llama3.2");
  assert.equal(oaiSpec.adapter.type, "openai");
  assert.equal(oaiSpec.adapter.baseUrl, "http://127.0.0.1:11434/v1");
  assert.equal(oaiSpec.adapter.model, "llama3.2");

  const mockSpec = parseBotSpec("jcode:111222333:MMnnOOppQQrr1122334455:mock");
  assert.equal(mockSpec.adapter.type, "mock");
});

test("loadConfig loads sibling .env and validates config", async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "alc-cfg-"));
  try {
    const envPath = path.join(tmpDir, ".env");
    const cfgPath = path.join(tmpDir, "agent-chat.config.json");

    await saveEnvFile(envPath, {
      TELEGRAM_TOKEN_OPENCLAW: "123456789:AAbbCCddEEff112233445566"
    });
    await saveConfig(cfgPath, {
      telegram: { chatIds: ["-100123"] },
      orchestrator: { mode: "mention-first", maxTurns: 5 },
      agents: [
        {
          id: "openclaw",
          name: "OpenClaw",
          botToken: "${TELEGRAM_TOKEN_OPENCLAW}",
          adapter: { type: "mock" }
        }
      ]
    });

    const loaded = await loadConfig(cfgPath, { env: {} });
    assert.equal(loaded.agents[0].botToken, "123456789:AAbbCCddEEff112233445566");
    assert.equal(loaded.telegram.chatIds[0], "-100123");
    assert.equal(loaded.orchestrator.maxTurns, 5);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});
