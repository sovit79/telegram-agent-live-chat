import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { interpolateEnv, loadEnvFile } from "./env.mjs";

export const DEFAULT_CONFIG = {
  telegram: {
    polling: true, // Set false for Zero-Conflict Relay Mode when existing gateways poll Telegram
    announceOnStart: false,
    chatIds: [],
    autoBindGroup: true,
    listenerAgentId: null,
    pollTimeoutSec: 25,
    dropPendingUpdates: true,
    replyToPrevious: false
  },
  server: {
    enabled: false, // Auto-enabled when telegram.polling === false
    host: "127.0.0.1",
    port: 4789,
    dedupWindowMs: 4000,
    authToken: ""
  },
  orchestrator: {
    mode: "mention-first", // "mention-first" | "round-robin" | "mention-only"
    maxTurns: 12,
    autoScaleTurns: true,
    cooldownMs: 600,
    contextWindow: 30,
    agentTimeoutMs: 180000,
    autoContinue: true,
    allowHumanInterrupt: true,
    dedupReplies: true,
    finalizerAgentId: null,
    rules: [],
    greetingLang: "ko",
    historyDir: "./data/history",
    sharedDir: "./data/shared"
  },
  agents: []
};

export const VALID_MODES = new Set(["mention-first", "round-robin", "mention-only"]);
export const VALID_ADAPTER_TYPES = new Set(["cli", "openai", "http", "mock"]);

/**
 * Merge loaded config with defaults.
 * @param {any} raw
 */
export function normalizeConfig(raw) {
  const cfg = raw && typeof raw === "object" ? raw : {};
  const telegram = {
    ...DEFAULT_CONFIG.telegram,
    ...(cfg.telegram || {}),
    polling: cfg.telegram?.polling !== false,
    chatIds: Array.isArray(cfg.telegram?.chatIds)
      ? cfg.telegram.chatIds.map((id) => String(id))
      : []
  };
  const server = {
    ...DEFAULT_CONFIG.server,
    ...(cfg.server || {}),
    enabled: Boolean(cfg.server?.enabled ?? telegram.polling === false)
  };
  const orchestrator = {
    ...DEFAULT_CONFIG.orchestrator,
    ...(cfg.orchestrator || {}),
    rules: Array.isArray(cfg.orchestrator?.rules)
      ? cfg.orchestrator.rules.map((r) => String(r).trim()).filter(Boolean)
      : []
  };
  const agents = Array.isArray(cfg.agents)
    ? cfg.agents.map((a) => ({
        enabled: true,
        role: "AI group member",
        ...a,
        id: String(a.id || "").trim().toLowerCase(),
        name: String(a.name || a.id || "").trim(),
        username: a.username ? String(a.username).replace(/^@/, "").trim() : undefined,
        adapter: { ...(a.adapter || { type: "mock" }) }
      }))
    : [];

  return { telegram, server, orchestrator, agents };
}

/**
 * Validate a resolved configuration object. Throws descriptive Error on invalid config.
 * @param {ReturnType<typeof normalizeConfig>} config
 * @param {{ requireTokens?: boolean }} [options]
 */
export function validateConfig(config, options = {}) {
  const { requireTokens = true } = options;

  if (!VALID_MODES.has(config.orchestrator.mode)) {
    throw new Error(
      `Invalid orchestrator.mode "${config.orchestrator.mode}". Must be one of: ${[...VALID_MODES].join(", ")}`
    );
  }
  if (!Number.isInteger(config.orchestrator.maxTurns) || config.orchestrator.maxTurns < 1) {
    throw new Error("orchestrator.maxTurns must be a positive integer.");
  }
  if (!Array.isArray(config.agents) || config.agents.length === 0) {
    throw new Error("At least one agent must be configured in agents[].");
  }

  const seenIds = new Set();
  for (const agent of config.agents) {
    if (!agent.id) {
      throw new Error("Every agent must have a non-empty id.");
    }
    if (seenIds.has(agent.id)) {
      throw new Error(`Duplicate agent id "${agent.id}".`);
    }
    seenIds.add(agent.id);

    if (requireTokens && agent.enabled !== false) {
      if (!agent.botToken || !/^\d+:[A-Za-z0-9_-]{20,}$/.test(agent.botToken)) {
        throw new Error(
          `Agent "${agent.id}" has an invalid or missing Telegram botToken.`
        );
      }
    }

    const adapterType = agent.adapter?.type;
    if (!VALID_ADAPTER_TYPES.has(adapterType)) {
      throw new Error(
        `Agent "${agent.id}" has unsupported adapter type "${adapterType}". Supported: ${[...VALID_ADAPTER_TYPES].join(", ")}`
      );
    }
    if (adapterType === "cli" && !agent.adapter.command) {
      throw new Error(`Agent "${agent.id}" uses cli adapter but is missing adapter.command.`);
    }
    if (adapterType === "openai" && !agent.adapter.baseUrl && !agent.adapter.model) {
      throw new Error(`Agent "${agent.id}" uses openai adapter but is missing baseUrl or model.`);
    }
    if (adapterType === "http" && !agent.adapter.url) {
      throw new Error(`Agent "${agent.id}" uses http adapter but is missing adapter.url.`);
    }
  }

  return config;
}

/**
 * Load config JSON from disk, load sibling .env if present, interpolate ${ENV_VAR}, and validate.
 * @param {string} configPath
 * @param {{ envPath?: string, env?: Record<string, string | undefined>, validate?: boolean, requireTokens?: boolean }} [options]
 */
export async function loadConfig(configPath, options = {}) {
  const absConfigPath = path.resolve(configPath);
  if (!existsSync(absConfigPath)) {
    throw new Error(`Config file not found: ${absConfigPath}`);
  }

  const envPath = options.envPath || path.join(path.dirname(absConfigPath), ".env");
  const targetEnv = options.env || process.env;
  await loadEnvFile(envPath, targetEnv);

  const rawText = await readFile(absConfigPath, "utf8");
  const parsed = JSON.parse(rawText);
  const interpolated = interpolateEnv(parsed, targetEnv);
  const normalized = normalizeConfig(interpolated);

  if (options.validate !== false) {
    validateConfig(normalized, { requireTokens: options.requireTokens ?? true });
  }
  return normalized;
}

/**
 * Persist config JSON cleanly to disk.
 * @param {string} configPath
 * @param {any} config
 */
export async function saveConfig(configPath, config) {
  const absPath = path.resolve(configPath);
  await writeFile(absPath, JSON.stringify(config, null, 2) + "\n", "utf8");
}

/**
 * Parse a compact --bot specification into an agent descriptor.
 * Format: <id>:<bot_token>:<adapter_type>[:<target>]
 * Examples:
 *   openclaw:123456:ABCdef:cli:openclaw
 *   hermes:234567:XYZuvw:openai:http://127.0.0.1:11434/v1|llama3.2
 *   jcode:345678:LMNopq:mock
 *   custom:456789:QRSabc:http:http://127.0.0.1:8080/chat
 *
 * @param {string} spec
 */
export function parseBotSpec(spec) {
  const match = String(spec || "")
    .trim()
    .match(/^([^:]+):(\d+:[A-Za-z0-9_-]+):([^:]+)(?::(.*))?$/);

  if (!match) {
    throw new Error(
      `Invalid --bot spec "${spec}". Expected <id>:<telegram_token>:<cli|openai|http|mock>[:<target>]`
    );
  }

  const [, rawId, botToken, rawType, target = ""] = match;
  const id = rawId.trim().toLowerCase();
  const type = rawType.trim().toLowerCase();

  if (!VALID_ADAPTER_TYPES.has(type)) {
    throw new Error(`Unsupported adapter type "${type}" in --bot spec "${spec}".`);
  }

  /** @type {any} */
  let adapter;
  if (type === "cli") {
    const parts = (target || id).trim().split(/\s+/);
    adapter = {
      type: "cli",
      command: parts[0],
      args: parts.slice(1),
      inputMode: "stdin"
    };
  } else if (type === "openai") {
    const [baseUrlOrModel, maybeModel] = target.split("|");
    const isUrl = /^https?:\/\//i.test(baseUrlOrModel || "");
    adapter = {
      type: "openai",
      baseUrl: isUrl ? baseUrlOrModel : "http://127.0.0.1:11434/v1",
      apiKey: "",
      model: isUrl ? maybeModel || "gpt-4o-mini" : baseUrlOrModel || "llama3.2",
      temperature: 0.4
    };
  } else if (type === "http") {
    if (!/^https?:\/\//i.test(target)) {
      throw new Error(`HTTP adapter in --bot spec requires a URL target: "${spec}"`);
    }
    adapter = {
      type: "http",
      url: target,
      method: "POST"
    };
  } else {
    adapter = { type: "mock" };
  }

  return {
    id,
    name: rawId.trim(),
    botToken,
    adapter
  };
}
