import { accessSync, constants } from "node:fs";
import path from "node:path";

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
 * Discover installed AI CLIs on PATH and running local HTTP LLM endpoints.
 * @param {{ timeoutMs?: number }} [options]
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

  const httpResults = await Promise.all(
    HTTP_PROBES.map((probe) => probeHttpEndpoint(probe, timeoutMs))
  );
  const httpEndpoints = httpResults.filter(Boolean);

  return { clis, httpEndpoints };
}
