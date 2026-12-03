import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import path from "node:path";
import { existsSync } from "node:fs";
import { saveEnvFile, toEnvKey } from "./env.mjs";
import {
  DEFAULT_CONFIG,
  loadConfig,
  normalizeConfig,
  parseBotSpec,
  saveConfig
} from "./config.mjs";
import {
  AGENT_PRESETS,
  discoverLocalAgents,
  findInPath,
  maskToken,
  scanLocalBotProfiles
} from "./presets.mjs";
import { TelegramClient } from "./telegram.mjs";
import { SharedContextStore } from "./store.mjs";
import { SharedKnowledgeStore } from "./knowledge.mjs";
import { Orchestrator } from "./orchestrator.mjs";

const useColor = !process.env.NO_COLOR && stdout.isTTY;
const c = {
  bold: (s) => (useColor ? `\x1b[1m${s}\x1b[0m` : s),
  dim: (s) => (useColor ? `\x1b[2m${s}\x1b[0m` : s),
  green: (s) => (useColor ? `\x1b[32m${s}\x1b[0m` : s),
  yellow: (s) => (useColor ? `\x1b[33m${s}\x1b[0m` : s),
  cyan: (s) => (useColor ? `\x1b[36m${s}\x1b[0m` : s),
  red: (s) => (useColor ? `\x1b[31m${s}\x1b[0m` : s)
};

/**
 * Print discovered local CLIs and HTTP LLM endpoints.
 */
export async function printDiscovery() {
  const found = await discoverLocalAgents();
  console.log(c.bold("\n🔍 Scanning local environment for AI agents..."));

  if (found.clis.length > 0) {
    console.log(c.cyan("\nDetected CLI tools:"));
    for (const item of found.clis) {
      console.log(`  ${c.green("✓")} ${item.name.padEnd(10)} (${item.command}) -> ${c.dim(item.path)}`);
    }
  } else {
    console.log(c.dim("\nNo known AI CLIs detected on PATH (openclaw, hermes, jcode, claude, codex, gemini, aider, ollama)."));
  }

  if (found.httpEndpoints.length > 0) {
    console.log(c.cyan("\nDetected local OpenAI-compatible HTTP servers:"));
    for (const ep of found.httpEndpoints) {
      const models = ep.models.length > 0 ? ` [models: ${ep.models.slice(0, 4).join(", ")}]` : "";
      console.log(`  ${c.green("✓")} ${ep.name} -> ${ep.baseUrl}${c.dim(models)}`);
    }
  } else {
    console.log(c.dim("No local OpenAI-compatible HTTP servers listening on standard ports (11434, 1234, 18789, 8000, 8080)."));
  }

  if (found.profiles?.length > 0) {
    console.log(c.cyan("\nDetected offline Hermes / OpenClaw bot profiles:"));
    for (const p of found.profiles) {
      console.log(
        `  ${c.green("✓")} [${p.source}] ${p.profileName.padEnd(14)} name=${p.name} (token: ${c.dim(maskToken(p.botToken))})`
      );
    }
    console.log(
      c.dim("  Tip: run 'node bin/cli.mjs auto --chat <CHAT_ID>' to import all group members automatically.")
    );
  }

  return found;
}

/**
 * Wait until the listener bot receives /connect or a group message to auto-detect chat_id.
 * @param {TelegramClient} telegram
 * @param {string} listenerToken
 * @param {number} [timeoutMs]
 */
async function waitForGroupConnect(telegram, listenerToken, timeoutMs = 120000) {
  await telegram.deleteWebhook(listenerToken, { dropPendingUpdates: false }).catch(() => {});
  let offset;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const remainingSec = Math.max(1, Math.min(15, Math.ceil((deadline - Date.now()) / 1000)));
    const updates = await telegram.getUpdates(listenerToken, {
      offset,
      timeout: remainingSec
    });
    for (const u of updates) {
      offset = u.update_id + 1;
      const msg = u.message;
      if (!msg || msg.from?.is_bot) continue;
      const text = (msg.text || "").trim();
      if (
        msg.chat?.type === "group" ||
        msg.chat?.type === "supergroup" ||
        text.startsWith("/connect")
      ) {
        return {
          chatId: String(msg.chat.id),
          title: msg.chat.title || msg.chat.type,
          messageId: msg.message_id
        };
      }
    }
  }
  return null;
}

/**
 * Check whether every bot is present in the detected group chat.
 * @param {TelegramClient} telegram
 * @param {string} chatId
 * @param {Array<any>} agents
 */
async function verifyBotsInGroup(telegram, chatId, agents) {
  console.log(c.cyan(`\n🔎 Verifying all bots inside group ${chatId}...`));
  for (const agent of agents) {
    if (!agent.botId) continue;
    try {
      const member = await telegram.getChatMember(agent.botToken, chatId, agent.botId);
      const status = member?.status || "unknown";
      const ok = !["left", "kicked"].includes(status);
      console.log(
        `  ${ok ? c.green("✓") : c.red("✗")} ${agent.name} (@${agent.username}) -> ${status}`
      );
    } catch (err) {
      console.log(
        `  ${c.yellow("?")} ${agent.name} (@${agent.username}) -> could not verify (${err.message})`
      );
    }
  }
}

/**
 * Guess the best local adapter match for a Telegram bot based on its username/name.
 */
function suggestAdapterOption(botMeta, discovered) {
  const hint = `${botMeta.username} ${botMeta.firstName}`.toLowerCase();
  for (const cli of discovered.clis) {
    if (hint.includes(cli.id)) {
      return {
        label: `CLI: ${cli.command}`,
        adapter: {
          type: "cli",
          command: cli.command,
          args: cli.preset.args || [],
          inputMode: cli.preset.inputMode || "stdin"
        },
        role: cli.preset.role
      };
    }
  }
  for (const preset of Object.values(AGENT_PRESETS)) {
    if (hint.includes(preset.id) && preset.command) {
      return {
        label: `CLI: ${preset.command} (not found on PATH yet)`,
        adapter: {
          type: "cli",
          command: preset.command,
          args: preset.args || [],
          inputMode: preset.inputMode || "stdin"
        },
        role: preset.role
      };
    }
  }
  if (discovered.httpEndpoints.length > 0) {
    const ep = discovered.httpEndpoints[0];
    return {
      label: `OpenAI HTTP: ${ep.name} (${ep.models[0] || "default"})`,
      adapter: {
        type: "openai",
        baseUrl: ep.baseUrl,
        apiKey: "",
        model: ep.models[0] || "llama3.2",
        temperature: 0.4
      },
      role: "Local LLM group participant"
    };
  }
  return null;
}

/**
 * Interactive 1-command Auto-Connect setup wizard.
 * @param {{ configPath: string, envPath: string, telegram?: TelegramClient }} options
 */
export async function runInitWizard({ configPath, envPath, telegram = new TelegramClient() }) {
  console.log(c.bold("\n🚀 agent-live-chat — Auto-Connect Setup Wizard"));
  console.log(c.dim("텔레그램 그룹 안에서 AI 봇들이 서로 실시간 대화하도록 1분 만에 연결합니다.\n"));

  const discovered = await printDiscovery();
  const rl = createInterface({ input: stdin, output: stdout });

  try {
    console.log(c.bold("\nStep 1. 텔레그램 봇 토큰 입력 (@BotFather에서 발급)"));
    console.log(c.dim("봇 토큰들을 한 줄에 하나씩 또는 공백/쉼표로 구분해 붙여넣으세요. 다 입력했으면 빈 줄에서 Enter!"));

    const tokens = [];
    while (true) {
      const line = (await rl.question(tokens.length === 0 ? "Bot Token #1: " : `Bot Token #${tokens.length + 1} (Enter to finish): `)).trim();
      if (!line) {
        if (tokens.length === 0) {
          console.log(c.yellow("최소 1개 이상의 봇 토큰이 필요합니다."));
          continue;
        }
        break;
      }
      for (const part of line.split(/[\s,]+/).filter(Boolean)) {
        if (!tokens.includes(part)) tokens.push(part);
      }
    }

    console.log(c.cyan("\n⏳ Verifying bot tokens with Telegram..."));
    const verifiedBots = [];
    for (const token of tokens) {
      try {
        const me = await telegram.getMe(token);
        console.log(
          `  ${c.green("✓")} ${me.first_name} (@${me.username}) — privacy=${me.can_read_all_group_messages ? c.green("OFF (reads all)") : c.yellow("ON (needs admin or /setprivacy Disable)")}`
        );
        verifiedBots.push({
          token,
          id: String(me.username || me.first_name || `bot_${me.id}`)
            .replace(/_?bot$/i, "")
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, "") || `bot_${me.id}`,
          botId: me.id,
          username: me.username,
          firstName: me.first_name || me.username,
          canReadAllGroupMessages: Boolean(me.can_read_all_group_messages)
        });
      } catch (err) {
        console.log(`  ${c.red("✗")} Token ${token.slice(0, 12)}... failed: ${err.message}`);
      }
    }

    if (verifiedBots.length === 0) {
      throw new Error("No valid Telegram bot tokens were provided.");
    }

    console.log(c.bold("\nStep 2. 각 봇에 로컬 AI 에이전트 연결"));
    const envEntries = {};
    const agents = [];

    for (const bot of verifiedBots) {
      console.log(c.cyan(`\nConfiguring ${bot.firstName} (@${bot.username}):`));
      const suggestion = suggestAdapterOption(bot, discovered);

      const optionsList = [];
      if (suggestion) {
        optionsList.push({ label: `Auto-matched -> ${suggestion.label}`, adapter: suggestion.adapter, role: suggestion.role });
      }
      for (const cli of discovered.clis) {
        if (suggestion?.adapter?.command === cli.command) continue;
        optionsList.push({
          label: `Detected CLI: ${cli.command}`,
          adapter: {
            type: "cli",
            command: cli.command,
            args: cli.preset.args || [],
            inputMode: cli.preset.inputMode || "stdin"
          },
          role: cli.preset.role
        });
      }
      for (const ep of discovered.httpEndpoints) {
        optionsList.push({
          label: `Local HTTP (OpenAI-compatible): ${ep.name} (${ep.baseUrl})`,
          adapter: {
            type: "openai",
            baseUrl: ep.baseUrl,
            apiKey: "",
            model: ep.models[0] || "llama3.2",
            temperature: 0.4
          },
          role: "Local LLM group participant"
        });
      }
      optionsList.push({ label: "Custom CLI command (e.g. openclaw, hermes, jcode, python ...)", kind: "custom-cli" });
      optionsList.push({ label: "Custom OpenAI-compatible API (OpenAI / OpenRouter / vLLM / Ollama)", kind: "custom-openai" });
      optionsList.push({ label: "Built-in Mock agent (test right now without external LLM)", adapter: { type: "mock" }, role: "Mock test participant" });

      optionsList.forEach((opt, idx) => {
        console.log(`  [${idx + 1}] ${opt.label}`);
      });

      const choiceRaw = (await rl.question(`Select [1-${optionsList.length}] (default 1): `)).trim();
      const choiceIdx = Math.max(0, Math.min(optionsList.length - 1, (Number.parseInt(choiceRaw, 10) || 1) - 1));
      const picked = optionsList[choiceIdx];

      let adapter = picked.adapter;
      let role = picked.role || "AI group member";

      if (picked.kind === "custom-cli") {
        const cmdLine = (await rl.question("CLI command (e.g. `openclaw` or `claude -p {{prompt}}`): ")).trim() || bot.id;
        const parts = cmdLine.split(/\s+/);
        const hasPlaceholder = parts.some((p) => p.includes("{{prompt}}"));
        adapter = {
          type: "cli",
          command: parts[0],
          args: parts.slice(1),
          inputMode: hasPlaceholder ? "arg" : "stdin"
        };
      } else if (picked.kind === "custom-openai") {
        const baseUrl = (await rl.question("Base URL (default https://api.openai.com/v1): ")).trim() || "https://api.openai.com/v1";
        const model = (await rl.question("Model name (default gpt-4o-mini): ")).trim() || "gpt-4o-mini";
        const apiKey = (await rl.question("API Key (optional for local servers): ")).trim();
        let apiKeyRef = "";
        if (apiKey) {
          const keyEnv = `API_KEY_${bot.id.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;
          envEntries[keyEnv] = apiKey;
          apiKeyRef = `\${${keyEnv}}`;
        }
        adapter = { type: "openai", baseUrl, apiKey: apiKeyRef, model, temperature: 0.4 };
      }

      const envKey = toEnvKey(bot.id);
      envEntries[envKey] = bot.token;

      agents.push({
        id: bot.id,
        name: bot.firstName,
        botToken: `\${${envKey}}`,
        botId: bot.botId,
        username: bot.username,
        role,
        enabled: true,
        adapter
      });
    }

    const listener = agents[0];
    if (!verifiedBots[0].canReadAllGroupMessages) {
      console.log(
        c.yellow(
          `\n⚠️  주의: 리스너 봇 @${listener.username} 의 Privacy Mode가 켜져 있습니다.\n` +
            `   일반 메시지를 보려면 텔레그램 그룹에서 @${listener.username} 을 관리자(Admin)로 지정하거나,\n` +
            `   @BotFather 에서 /setprivacy -> @${listener.username} -> Disable 해주세요.`
        )
      );
    }

    console.log(c.bold("\nStep 3. 텔레그램 그룹 자동 연결"));
    console.log(
      `봇들을 모두 텔레그램 그룹에 초대한 뒤, 그룹방에 ${c.cyan("/connect")} 를 한 번 입력해 주세요.\n` +
        c.dim("(또는 그룹 Chat ID를 직접 입력하거나, Enter만 눌러 실행 시 자동 바인딩으로 건너뛸 수 있습니다.)")
    );

    const manualOrWait = (await rl.question("Enter로 /connect 대기 시작 (또는 Chat ID / 'skip' 입력): ")).trim();
    const chatIds = [];

    if (manualOrWait && manualOrWait.toLowerCase() !== "skip") {
      chatIds.push(manualOrWait);
      await verifyBotsInGroup(telegram, manualOrWait, agents);
    } else if (manualOrWait.toLowerCase() !== "skip") {
      console.log(c.cyan("⏳ 그룹방에서 /connect 메시지를 기다리는 중... (최대 2분, Ctrl+C로 취소)"));
      const detected = await waitForGroupConnect(telegram, verifiedBots[0].token, 120000);
      if (detected) {
        console.log(c.green(`✓ 그룹 연결 감지됨: ${detected.title} (${detected.chatId})`));
        chatIds.push(detected.chatId);
        await verifyBotsInGroup(telegram, detected.chatId, agents);
        await telegram
          .sendMessage(
            verifiedBots[0].token,
            detected.chatId,
            `✅ agent-live-chat 연결 완료! (${agents.map((a) => `@${a.username}`).join(", ")})`,
            { replyToMessageId: detected.messageId }
          )
          .catch(() => {});
      } else {
        console.log(c.yellow("시간 내 그룹 메시지를 받지 못해 autoBindGroup 모드로 저장합니다 (첫 그룹 메시지 시 자동 바인딩)."));
      }
    }

    const configToSave = {
      telegram: {
        ...DEFAULT_CONFIG.telegram,
        chatIds,
        autoBindGroup: true,
        listenerAgentId: listener.id
      },
      orchestrator: { ...DEFAULT_CONFIG.orchestrator },
      agents: agents.map(({ botId, ...rest }) => rest)
    };

    await saveEnvFile(envPath, envEntries);
    await saveConfig(configPath, configToSave);

    console.log(c.green(`\n✓ Saved secrets to ${path.basename(envPath)}`));
    console.log(c.green(`✓ Saved config to ${path.basename(configPath)}`));

    if (chatIds[0]) {
      console.log(c.cyan("\n👋 Sending per-bot online check-in greetings to the group..."));
      await runHello({ configPath, envPath, chatId: chatIds[0], telegram }).catch(() => {});
    }

    const startNow = (await rl.question("\n지금 바로 오케스트레이터를 실행할까요? [Y/n]: ")).trim().toLowerCase();
    rl.close();

    if (startNow !== "n" && startNow !== "no") {
      const resolved = await loadConfig(configPath, { envPath });
      await runOrchestratorLoop({ config: resolved, configPath, telegram });
    }
  } finally {
    rl.close();
  }
}

/**
 * Non-interactive 1-command connect & start.
 * Example:
 *   agent-live-chat connect --bot openclaw:123:ABC:cli:openclaw --bot hermes:456:DEF:mock
 *
 * @param {{
 *   botSpecs: string[],
 *   chatId?: string,
 *   mode?: string,
 *   maxTurns?: number,
 *   relay?: boolean,
 *   port?: number,
 *   noAnnounce?: boolean,
 *   lang?: string,
 *   configPath: string,
 *   envPath: string,
 *   noStart?: boolean,
 *   telegram?: TelegramClient
 * }} opts
 */
export async function runQuickConnect(opts) {
  const telegram = opts.telegram || new TelegramClient();
  if (!opts.botSpecs || opts.botSpecs.length === 0) {
    throw new Error("At least one --bot <id>:<token>:<type>[:target] flag is required.");
  }

  const parsed = opts.botSpecs.map(parseBotSpec);
  const envEntries = {};
  const agents = [];

  for (const item of parsed) {
    const me = await telegram.getMe(item.botToken);
    const envKey = toEnvKey(item.id);
    envEntries[envKey] = item.botToken;

    const preset = AGENT_PRESETS[item.id];
    agents.push({
      id: item.id,
      name: preset?.name || me.first_name || item.name,
      botToken: `\${${envKey}}`,
      username: me.username,
      role: preset?.role || "AI group participant",
      enabled: true,
      adapter: item.adapter
    });
  }

  const relayMode = Boolean(opts.relay);
  const configToSave = {
    telegram: {
      ...DEFAULT_CONFIG.telegram,
      polling: !relayMode,
      chatIds: opts.chatId ? [String(opts.chatId)] : [],
      autoBindGroup: true,
      listenerAgentId: agents[0].id
    },
    server: {
      ...DEFAULT_CONFIG.server,
      enabled: relayMode,
      ...(opts.port ? { port: opts.port } : {})
    },
    orchestrator: {
      ...DEFAULT_CONFIG.orchestrator,
      ...(opts.mode ? { mode: opts.mode } : {}),
      ...(opts.maxTurns ? { maxTurns: opts.maxTurns } : {}),
      ...(opts.lang ? { greetingLang: opts.lang } : {})
    },
    agents
  };

  await saveEnvFile(opts.envPath, envEntries);
  await saveConfig(opts.configPath, configToSave);

  console.log(
    c.green(
      `✓ Connected ${agents.length} bots (${relayMode ? "Zero-Conflict Relay Mode" : "Polling Mode"}) and saved ${path.basename(opts.configPath)} & ${path.basename(opts.envPath)}.`
    )
  );

  if (opts.chatId && !opts.noAnnounce) {
    await runHello({
      configPath: opts.configPath,
      envPath: opts.envPath,
      chatId: opts.chatId,
      lang: opts.lang,
      telegram
    });
  }

  if (!opts.noStart) {
    const resolved = await loadConfig(opts.configPath, { envPath: opts.envPath });
    await runOrchestratorLoop({ config: resolved, configPath: opts.configPath, telegram });
  }
}

/**
 * Diagnose configuration, Telegram connectivity, privacy mode, and local agents.
 * @param {{ configPath: string, envPath: string, telegram?: TelegramClient }} opts
 */
export async function runDoctor({ configPath, envPath, telegram = new TelegramClient() }) {
  console.log(c.bold("\n🩺 telegram-agent-live-chat Doctor"));
  const nodeMajor = Number.parseInt(process.versions.node.split(".")[0], 10);
  console.log(`  ${nodeMajor >= 20 ? c.green("✓") : c.red("✗")} Node.js ${process.versions.node}`);

  if (!existsSync(configPath)) {
    console.log(`  ${c.red("✗")} Config missing: ${configPath} (run 'node bin/cli.mjs init' or 'connect --relay')`);
    return false;
  }

  const config = await loadConfig(configPath, { envPath });
  const pollingEnabled = config.telegram.polling !== false;
  console.log(
    `  ${c.green("✓")} Config loaded (${config.agents.length} agents, mode=${config.orchestrator.mode}, ` +
      `${pollingEnabled ? "polling=ON" : "Zero-Conflict Relay (polling=OFF — no extra listener bot needed)"})`
  );

  let allOk = true;
  const listenerId = config.telegram.listenerAgentId || config.agents[0]?.id;

  for (const agent of config.agents) {
    try {
      const me = await telegram.getMe(agent.botToken);
      const isListener = agent.id === listenerId;
      console.log(`  ${c.green("✓")} Bot @${me.username} (${agent.id}) reachable`);
      if (pollingEnabled && isListener && !me.can_read_all_group_messages) {
        console.log(
          `    ${c.yellow("⚠️")} Listener bot has Privacy Mode ON — make it Group Admin, disable via @BotFather (/setprivacy), or switch to '--relay' mode.`
        );
      }
      for (const chatId of config.telegram.chatIds || []) {
        try {
          const member = await telegram.getChatMember(agent.botToken, chatId, me.id);
          const inGroup = !["left", "kicked"].includes(member?.status);
          console.log(
            `    ${inGroup ? c.green("✓") : c.red("✗")} Group ${chatId}: ${member?.status}`
          );
          if (!inGroup) allOk = false;
        } catch (err) {
          console.log(`    ${c.yellow("?")} Group ${chatId}: ${err.message}`);
        }
      }
    } catch (err) {
      console.log(`  ${c.red("✗")} Bot "${agent.id}" Telegram error: ${err.message}`);
      allOk = false;
    }

    if (agent.adapter?.type === "cli") {
      const bin = findInPath(agent.adapter.command);
      console.log(
        `    ${bin ? c.green("✓") : c.red("✗")} CLI "${agent.adapter.command}" ${bin ? `(${bin})` : "not found on PATH"}`
      );
      if (!bin) allOk = false;
    } else if (agent.adapter?.type === "openai" && agent.adapter.baseUrl) {
      const url = `${String(agent.adapter.baseUrl).replace(/\/+$/, "")}/models`;
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(800) });
        console.log(
          `    ${res.ok ? c.green("✓") : c.yellow("?")} Endpoint ${url} (HTTP ${res.status})`
        );
      } catch (err) {
        console.log(`    ${c.red("✗")} Endpoint ${url} unreachable (${err.message})`);
        allOk = false;
      }
    }
  }

  return allOk;
}

/**
 * Start the live Orchestrator and wire SIGINT/SIGTERM + auto-bind persistence.
 */
export async function runOrchestratorLoop({ config, configPath, telegram = new TelegramClient() }) {
  const historyDir = config.orchestrator.historyDir
    ? path.resolve(path.dirname(configPath), config.orchestrator.historyDir)
    : null;
  const sharedDir = config.orchestrator.sharedDir
    ? path.resolve(path.dirname(configPath), config.orchestrator.sharedDir)
    : null;
  const store = new SharedContextStore({
    historyDir,
    contextWindow: config.orchestrator.contextWindow
  });
  const knowledge = new SharedKnowledgeStore({ sharedDir });

  const orchestrator = new Orchestrator({
    config,
    telegram,
    store,
    knowledge,
    onGroupBound: async (chatId) => {
      if (!existsSync(configPath)) return;
      try {
        const { readFile } = await import("node:fs/promises");
        const raw = JSON.parse(await readFile(configPath, "utf8"));
        const norm = normalizeConfig(raw);
        if (!norm.telegram.chatIds.includes(chatId)) {
          raw.telegram = raw.telegram || {};
          raw.telegram.chatIds = [...(raw.telegram.chatIds || []), chatId];
          await saveConfig(configPath, raw);
          console.log(c.dim(`[saved] Persisted chatId ${chatId} to ${path.basename(configPath)}`));
        }
      } catch {
        // non-fatal
      }
    },
    onConfigChanged: async (updated) => {
      if (!existsSync(configPath)) return;
      try {
        const { readFile } = await import("node:fs/promises");
        const raw = JSON.parse(await readFile(configPath, "utf8"));
        raw.orchestrator = {
          ...(raw.orchestrator || {}),
          mode: updated.orchestrator.mode,
          maxTurns: updated.orchestrator.maxTurns,
          rules: updated.orchestrator.rules || []
        };
        await saveConfig(configPath, raw);
      } catch {
        // non-fatal
      }
    }
  });

  const shutdown = () => {
    console.log("\nShutting down telegram-agent-live-chat...");
    orchestrator.stop();
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);

  await orchestrator.start();
}

/**
 * Trigger one multi-agent conversation round directly into a Telegram group without polling.
 * Never conflicts with existing Hermes / OpenClaw gateways.
 * @param {{
 *   configPath: string,
 *   envPath: string,
 *   chatId?: string,
 *   text: string,
 *   from?: string,
 *   telegram?: TelegramClient
 * }} opts
 */
export async function runSay({
  configPath,
  envPath,
  chatId,
  text,
  from = "User",
  telegram = new TelegramClient()
}) {
  if (!text || !text.trim()) {
    throw new Error('Message text is required: node bin/cli.mjs say --chat <chat_id> "Your prompt"');
  }

  const config = await loadConfig(configPath, { envPath });
  config.telegram.polling = false;
  config.server = { ...(config.server || {}), enabled: false };

  const targetChatId = String(chatId || config.telegram.chatIds?.[0] || "").trim();
  if (!targetChatId) {
    throw new Error("No target chat ID. Pass --chat <chat_id> or configure telegram.chatIds[0].");
  }

  const historyDir = config.orchestrator.historyDir
    ? path.resolve(path.dirname(configPath), config.orchestrator.historyDir)
    : null;
  const sharedDir = config.orchestrator.sharedDir
    ? path.resolve(path.dirname(configPath), config.orchestrator.sharedDir)
    : null;
  const store = new SharedContextStore({
    historyDir,
    contextWindow: config.orchestrator.contextWindow
  });
  const knowledge = new SharedKnowledgeStore({ sharedDir });

  const orchestrator = new Orchestrator({ config, telegram, store, knowledge });
  await orchestrator.initBots();
  const result = await orchestrator.triggerMessage({
    chatId: targetChatId,
    text: text.trim(),
    from,
    wait: true
  });
  console.log(c.green(`✓ Completed round in chat ${targetChatId} (${result.turns ?? 0} turns).`));
}

/**
 * Have every enabled bot post a friendly online check-in greeting in the Telegram group.
 * @param {{
 *   configPath: string,
 *   envPath: string,
 *   chatId?: string,
 *   lang?: string,
 *   telegram?: TelegramClient
 * }} opts
 */
export async function runHello({
  configPath,
  envPath,
  chatId,
  lang,
  telegram = new TelegramClient()
}) {
  const config = await loadConfig(configPath, { envPath });
  config.telegram.polling = false;
  config.server = { ...(config.server || {}), enabled: false };

  const targetChatId = String(chatId || config.telegram.chatIds?.[0] || "").trim();
  if (!targetChatId) {
    throw new Error("No target chat ID. Pass --chat <chat_id> or configure telegram.chatIds[0].");
  }

  const store = new SharedContextStore({ historyDir: null });
  const orchestrator = new Orchestrator({ config, telegram, store });
  await orchestrator.initBots();
  const res = await orchestrator.announceOnline(targetChatId, { lang });
  console.log(c.green(`✓ ${res.announced} bots checked in to chat ${targetChatId}.`));
  return res;
}

/**
 * Zero-friction offline auto-importer:
 * Scans ~/.hermes and ~/.openclaw/openclaw.json directly from disk (works even when OpenClaw gateway is 503),
 * verifies tokens via getMe(), optionally filters to actual members of --chat <chatId>,
 * preserves any non-duplicate existing agents, saves .env + agent-chat.config.json, and triggers hello greetings.
 *
 * @param {{
 *   configPath: string,
 *   envPath: string,
 *   chatId?: string,
 *   relay?: boolean,
 *   port?: number,
 *   mode?: string,
 *   maxTurns?: number,
 *   noStart?: boolean,
 *   noAnnounce?: boolean,
 *   lang?: string,
 *   homeDir?: string,
 *   telegram?: TelegramClient
 * }} opts
 */
export async function runAutoImport(opts) {
  const telegram = opts.telegram || new TelegramClient();
  const relayMode = opts.relay !== false;
  const { profiles } = await scanLocalBotProfiles({ homeDir: opts.homeDir });

  if (profiles.length === 0) {
    throw new Error(
      "No local Hermes (~/.hermes) or OpenClaw (~/.openclaw/openclaw.json) Telegram bot profiles found on disk."
    );
  }

  console.log(c.bold(`\n⚡ TALC Auto-Import: scanning ${profiles.length} local bot profiles...`));

  const verified = [];
  const seenBotIds = new Set();

  await Promise.all(
    profiles.map(async (p) => {
      try {
        const me = await telegram.getMe(p.botToken);
        if (seenBotIds.has(me.id)) return;
        seenBotIds.add(me.id);

        if (opts.chatId) {
          try {
            const member = await telegram.getChatMember(p.botToken, opts.chatId, me.id);
            if (["left", "kicked"].includes(member?.status)) {
              console.log(c.dim(`  - skipped [${p.source}] @${me.username} (not in chat ${opts.chatId})`));
              return;
            }
          } catch {
            console.log(c.dim(`  - skipped [${p.source}] @${me.username} (cannot access chat ${opts.chatId})`));
            return;
          }
        }

        verified.push({
          profile: p,
          me
        });
      } catch (err) {
        console.log(c.yellow(`  ! skipped [${p.source}] ${p.profileName}: ${err.message}`));
      }
    })
  );

  if (verified.length === 0) {
    throw new Error(
      opts.chatId
        ? `No valid discovered bots are members of chat ${opts.chatId}.`
        : "No valid Telegram bot tokens were verified from local profiles."
    );
  }

  // Deterministic order: preserve scan order
  verified.sort(
    (a, b) => profiles.indexOf(a.profile) - profiles.indexOf(b.profile)
  );

  const envEntries = {};
  const importedAgents = verified.map(({ profile, me }) => {
    const envKey = toEnvKey(profile.id);
    envEntries[envKey] = profile.botToken;
    console.log(
      `  ${c.green("✓")} [${profile.source}] ${profile.name} (@${me.username}) -> ${maskToken(profile.botToken)}`
    );
    return {
      id: profile.id,
      name: profile.name || me.first_name || profile.profileName,
      botToken: `\${${envKey}}`,
      username: me.username,
      role: profile.role,
      enabled: true,
      adapter: profile.adapter
    };
  });

  // Preserve any existing custom agents in configPath that aren't duplicates
  let existingRaw = null;
  if (existsSync(opts.configPath)) {
    try {
      const { readFile } = await import("node:fs/promises");
      existingRaw = JSON.parse(await readFile(opts.configPath, "utf8"));
    } catch {
      existingRaw = null;
    }
  }

  const importedIds = new Set(importedAgents.map((a) => a.id.toLowerCase()));
  const importedUsernames = new Set(
    importedAgents.map((a) => (a.username || "").toLowerCase()).filter(Boolean)
  );
  const preservedAgents = Array.isArray(existingRaw?.agents)
    ? existingRaw.agents.filter((a) => {
        const aid = String(a?.id || "").toLowerCase();
        const uname = String(a?.username || "").replace(/^@/, "").toLowerCase();
        return aid && !importedIds.has(aid) && (!uname || !importedUsernames.has(uname));
      })
    : [];

  const allAgents = [...importedAgents, ...preservedAgents];
  const existingChats = Array.isArray(existingRaw?.telegram?.chatIds)
    ? existingRaw.telegram.chatIds.map(String)
    : [];
  const chatIds = opts.chatId
    ? [...new Set([String(opts.chatId), ...existingChats])]
    : existingChats;

  const computedTurns = opts.maxTurns || Math.min(30, Math.max(12, allAgents.length + 1));

  const configToSave = {
    telegram: {
      ...DEFAULT_CONFIG.telegram,
      ...(existingRaw?.telegram || {}),
      polling: !relayMode,
      chatIds,
      autoBindGroup: true,
      listenerAgentId: allAgents[0].id
    },
    server: {
      ...DEFAULT_CONFIG.server,
      ...(existingRaw?.server || {}),
      enabled: relayMode,
      ...(opts.port ? { port: opts.port } : {})
    },
    orchestrator: {
      ...DEFAULT_CONFIG.orchestrator,
      ...(existingRaw?.orchestrator || {}),
      agentTimeoutMs: Math.max(180000, existingRaw?.orchestrator?.agentTimeoutMs || 0),
      maxTurns: computedTurns,
      autoScaleTurns: true,
      ...(opts.mode ? { mode: opts.mode } : {}),
      ...(opts.lang ? { greetingLang: opts.lang } : {})
    },
    agents: allAgents
  };

  await saveEnvFile(opts.envPath, envEntries);
  await saveConfig(opts.configPath, configToSave);

  console.log(
    c.green(
      `\n✓ Auto-imported ${allAgents.length} agents (${relayMode ? "Zero-Conflict Relay Mode" : "Polling Mode"}, timeout=180s, maxTurns=${computedTurns}).`
    )
  );

  if (opts.chatId && !opts.noAnnounce) {
    await runHello({
      configPath: opts.configPath,
      envPath: opts.envPath,
      chatId: opts.chatId,
      lang: opts.lang,
      telegram
    });
  }

  if (!opts.noStart) {
    const resolved = await loadConfig(opts.configPath, { envPath: opts.envPath });
    await runOrchestratorLoop({ config: resolved, configPath: opts.configPath, telegram });
  }

  return { importedCount: allAgents.length, chatIds, config: configToSave };
}
