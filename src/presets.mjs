import { accessSync, constants, existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { interpolateEnv, parseEnv } from "./env.mjs";

const BOT_TOKEN_RE = /^\d+:[A-Za-z0-9_-]{20,}$/;

/**
 * Known local CLI and HTTP presets for quick auto-discovery & auto-connect.
 */
export const AGENT_PRESETS = {
  openclaw: {
    id: "openclaw",
    name: "OpenClaw",
    role: "General coordinator and task planner",
    command: "openclaw",
    args: [],
    inputMode: "stdin"
  },
  hermes: {
    id: "hermes",
    name: "Hermes",
    role: "Fast researcher, devil's advocate, and verifier",
    command: "hermes",
    args: [],
    inputMode: "stdin"
  },
  jcode: {
    id: "jcode",
    name: "jcode",
    role: "Implementation engineer and code reviewer",
    command: "jcode",
    args: [],
    inputMode: "stdin"
  },
  claude: {
    id: "claude",
    name: "Claude",
    role: "Deep reasoning and architecture reviewer",
    command: "claude",
    args: ["-p", "{{prompt}}"],
    inputMode: "arg"
  },
  codex: {
    id: "codex",
    name: "Codex",
    role: "Code generation and refactoring specialist",
    command: "codex",
    args: ["exec", "{{prompt}}"],
    inputMode: "arg"
  },
  gemini: {
    id: "gemini",
    name: "Gemini",
    role: "Multimodal analyst and synthesizer",
    command: "gemini",
    args: ["-p", "{{prompt}}"],
    inputMode: "arg"
  },
  aider: {
    id: "aider",
    name: "Aider",
    role: "Repo-aware coding assistant",
    command: "aider",
    args: ["--message", "{{prompt}}"],
    inputMode: "arg"
  },
  ollama: {
    id: "ollama",
    name: "Ollama",
    role: "Local LLM participant",
    command: "ollama",
    baseUrl: "http://127.0.0.1:11434/v1"
  }
};

const HTTP_PROBES = [
  {
    id: "ollama",
    name: "Ollama",
    url: "http://127.0.0.1:11434/api/tags",
    baseUrl: "http://127.0.0.1:11434/v1",
    extractModels: (data) =>
      Array.isArray(data?.models) ? data.models.map((m) => m.name).filter(Boolean) : []
  },
  {
    id: "lmstudio",
    name: "LM Studio",
    url: "http://127.0.0.1:1234/v1/models",
    baseUrl: "http://127.0.0.1:1234/v1",
    extractModels: (data) =>
      Array.isArray(data?.data) ? data.data.map((m) => m.id).filter(Boolean) : []
  },
  {
    id: "openclaw-gw",
    name: "OpenClaw Gateway",
    url: "http://127.0.0.1:18789/v1/models",
    baseUrl: "http://127.0.0.1:18789/v1",
    extractModels: (data) =>
      Array.isArray(data?.data) ? data.data.map((m) => m.id).filter(Boolean) : []
  },
  {
    id: "local-8000",
    name: "Local OpenAI API (:8000)",
    url: "http://127.0.0.1:8000/v1/models",
    baseUrl: "http://127.0.0.1:8000/v1",
    extractModels: (data) =>
      Array.isArray(data?.data) ? data.data.map((m) => m.id).filter(Boolean) : []
  },
  {
    id: "local-8080",
    name: "Local OpenAI API (:8080)",
    url: "http://127.0.0.1:8080/v1/models",
    baseUrl: "http://127.0.0.1:8080/v1",
    extractModels: (data) =>
      Array.isArray(data?.data) ? data.data.map((m) => m.id).filter(Boolean) : []
  }
];

/**
 * Pure-JS PATH executable lookup (cross-platform, zero subprocess overhead).
 * @param {string} cmd
 * @returns {string | null}
 */
export function findInPath(cmd) {
  if (!cmd) return null;
  const isWin = process.platform === "win32";
  const accessMode = isWin ? constants.F_OK : constants.X_OK;

  if (cmd.includes("/") || cmd.includes("\\") || path.isAbsolute(cmd)) {
    const resolved = path.resolve(cmd);
    try {
      accessSync(resolved, accessMode);
      return resolved;
    } catch {
      return null;
    }
  }

  const pathEnv = process.env.PATH || process.env.Path || "";
  const dirs = pathEnv.split(path.delimiter).filter(Boolean);
  const exts = isWin
    ? (process.env.PATHEXT || ".EXE;.CMD;.BAT;.COM")
        .split(";")
        .filter(Boolean)
    : [""];

  const hasExt = isWin && /\.[A-Za-z0-9]+$/.test(cmd);
  const candidates = hasExt ? [cmd] : exts.map((ext) => `${cmd}${ext}`);

  for (const dir of dirs) {
    for (const candidate of candidates) {
      const fullPath = path.join(dir, candidate);
      try {
        accessSync(fullPath, accessMode);
        return fullPath;
      } catch {
        // continue
      }
    }
  }
  return null;
}

/**
 * Probe a single HTTP endpoint quickly with a short timeout.
 * @param {typeof HTTP_PROBES[number]} probe
 * @param {number} timeoutMs
 */
async function probeHttpEndpoint(probe, timeoutMs = 400) {
  try {
    const res = await fetch(probe.url, {
      method: "GET",
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return {
      kind: "openai",
      id: probe.id,
      name: probe.name,
      baseUrl: probe.baseUrl,
      models: probe.extractModels(data)
    };
  } catch {
    return null;
  }
}

/**
 * Mask a Telegram bot token safely for logs/CLI output (never exposes secret).
 * @param {string} token
 * @returns {string}
 */
export function maskToken(token) {
  const s = String(token || "");
  const colonIdx = s.indexOf(":");
  if (colonIdx <= 0) return "***";
  const prefix = s.slice(0, colonIdx);
  const tail = s.slice(-4);
  return `${prefix}:***${tail}`;
}

/**
 * Best-effort extraction of an agent display name from a Hermes SOUL.md file.
 * @param {string} soulPath
 */
async function readSoulName(soulPath) {
  if (!existsSync(soulPath)) return null;
  try {
    const txt = await readFile(soulPath, "utf8");
    const m =
      txt.match(/(?:이름|name)\s*[:：]\s*([^\n\r(#]+)/i) ||
      txt.match(/^#\s+([^\n\r]+)/m);
    return m ? m[1].trim().slice(0, 40) : null;
  } catch {
    return null;
  }
}

/**
 * Offline scanner for local Hermes (~/.hermes) and OpenClaw (~/.openclaw) Telegram bot profiles.
 * Reads directly from disk so it works even when gateways (like OpenClaw 503) are down.
 *
 * @param {{ homeDir?: string }} [options]
 * @returns {Promise<{ profiles: Array<{ id: string, name: string, source: "hermes" | "openclaw", profileName: string, botToken: string, role: string, adapter: any }> }>}
 */
export async function scanLocalBotProfiles(options = {}) {
  const homeDir = options.homeDir || os.homedir();
  const seenTokens = new Set();
  const profiles = [];

  const pushProfile = (entry) => {
    if (!entry?.botToken || !BOT_TOKEN_RE.test(entry.botToken)) return;
    if (seenTokens.has(entry.botToken)) return;
    seenTokens.add(entry.botToken);
    profiles.push(entry);
  };

  // 1. Scan Hermes (~/.hermes/.env + ~/.hermes/profiles/<name>/.env)
  const hermesRoot = path.join(homeDir, ".hermes");
  const hermesCandidates = [{ name: "default", dir: hermesRoot }];
  const hermesProfilesDir = path.join(hermesRoot, "profiles");
  if (existsSync(hermesProfilesDir)) {
    try {
      const entries = await readdir(hermesProfilesDir, { withFileTypes: true });
      for (const ent of entries) {
        if (ent.isDirectory()) {
          hermesCandidates.push({ name: ent.name, dir: path.join(hermesProfilesDir, ent.name) });
        }
      }
    } catch {
      // ignore
    }
  }

  for (const cand of hermesCandidates) {
    const envFile = path.join(cand.dir, ".env");
    if (!existsSync(envFile)) continue;
    try {
      const parsed = parseEnv(await readFile(envFile, "utf8"));
      const token = parsed.TELEGRAM_BOT_TOKEN || parsed.TELEGRAM_TOKEN || "";
      if (!BOT_TOKEN_RE.test(token)) continue;
      const soulName = await readSoulName(path.join(cand.dir, "SOUL.md"));
      const safeId = `hermes-${cand.name.toLowerCase().replace(/[^a-z0-9_-]/g, "_")}`;
      pushProfile({
        id: safeId,
        name: soulName || (cand.name === "default" ? "Hermes" : cand.name),
        source: "hermes",
        profileName: cand.name,
        botToken: token,
        role: `Hermes (${cand.name}) agent`,
        adapter: {
          type: "cli",
          command: "hermes",
          args: [],
          inputMode: "stdin",
          ...(cand.name === "default" ? {} : { env: { HERMES_PROFILE: cand.name } })
        }
      });
    } catch {
      // skip unreadable profile
    }
  }

  // 2. Scan OpenClaw (~/.openclaw/openclaw.json + ~/.openclaw/.env)
  const openclawDir = path.join(homeDir, ".openclaw");
  let openclawEnv = { ...process.env };
  const openclawEnvFile = path.join(openclawDir, ".env");
  if (existsSync(openclawEnvFile)) {
    try {
      const parsedOcEnv = parseEnv(await readFile(openclawEnvFile, "utf8"));
      openclawEnv = { ...parsedOcEnv, ...openclawEnv };
    } catch {
      // ignore
    }
  }

  for (const cfgName of ["openclaw.json", "config.json"]) {
    const cfgPath = path.join(openclawDir, cfgName);
    if (!existsSync(cfgPath)) continue;
    try {
      const rawCfg = JSON.parse(await readFile(cfgPath, "utf8"));
      const cfg = interpolateEnv(rawCfg, openclawEnv, { allowMissing: true });
      const agentMeta = new Map();
      if (Array.isArray(cfg?.agents?.list)) {
        for (const a of cfg.agents.list) {
          if (a?.id) agentMeta.set(String(a.id), a);
        }
      }

      const tg = cfg?.channels?.telegram || {};
      const accounts = tg.accounts && typeof tg.accounts === "object" ? { ...tg.accounts } : {};
      if (tg.botToken && !accounts.default && !accounts.main) {
        accounts.main = { botToken: tg.botToken };
      }

      for (const [acctId, acct] of Object.entries(accounts)) {
        const token = acct?.botToken || acct?.token || "";
        if (!BOT_TOKEN_RE.test(token)) continue;
        const meta = agentMeta.get(acctId) || {};
        const displayName = meta.name || acct?.name || acctId;
        const safeId = `openclaw-${acctId.toLowerCase().replace(/[^a-z0-9_-]/g, "_")}`;
        pushProfile({
          id: safeId,
          name: String(displayName),
          source: "openclaw",
          profileName: acctId,
          botToken: token,
          role: meta.role || `OpenClaw (${acctId}) agent`,
          adapter: {
            type: "cli",
            command: "openclaw",
            args: ["agent", "--agent", acctId, "--message", "{{prompt}}"],
            inputMode: "arg"
          }
        });
      }
    } catch {
      // skip invalid config
    }
  }

  return { profiles };
}

/**
 * Discover installed AI CLIs on PATH, running local HTTP LLM endpoints, and local Hermes/OpenClaw bot profiles.
 * @param {{ timeoutMs?: number, homeDir?: string }} [options]
 */
export async function discoverLocalAgents(options = {}) {
  const timeoutMs = options.timeoutMs ?? 450;

  /** @type {Array<{ kind: "cli", id: string, name: string, command: string, path: string, preset: any }>} */
  const clis = [];
  for (const preset of Object.values(AGENT_PRESETS)) {
    const binPath = findInPath(preset.command);
    if (binPath) {
      clis.push({
        kind: "cli",
        id: preset.id,
        name: preset.name,
        command: preset.command,
        path: binPath,
        preset
      });
    }
  }

  const [httpResults, scanned] = await Promise.all([
    Promise.all(HTTP_PROBES.map((probe) => probeHttpEndpoint(probe, timeoutMs))),
    scanLocalBotProfiles({ homeDir: options.homeDir })
  ]);
  const httpEndpoints = httpResults.filter(Boolean);

  return { clis, httpEndpoints, profiles: scanned.profiles };
}
