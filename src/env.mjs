import { chmod, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

/**
 * Parse a .env file string into a plain key-value object.
 * @param {string} content
 * @returns {Record<string, string>}
 */
export function parseEnv(content) {
  const result = {};
  if (!content) return result;

  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const line = trimmed.startsWith("export ") ? trimmed.slice(7).trim() : trimmed;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    let value = line.slice(eqIndex + 1).trim();
    const quote = value[0];
    if ((quote === '"' || quote === "'") && value.endsWith(quote) && value.length >= 2) {
      value = value.slice(1, -1);
      if (quote === '"') {
        value = value
          .replace(/\\n/g, "\n")
          .replace(/\\r/g, "\r")
          .replace(/\\t/g, "\t")
          .replace(/\\"/g, '"');
      }
    } else {
      const hashIdx = value.indexOf(" #");
      if (hashIdx !== -1) value = value.slice(0, hashIdx).trim();
    }

    result[key] = value;
  }

  return result;
}

/**
 * Load environment variables from a .env file if it exists.
 * Does not overwrite already-set variables unless override is true.
 * @param {string} filePath
 * @param {Record<string, string | undefined>} [targetEnv]
 * @param {{ override?: boolean }} [options]
 * @returns {Promise<Record<string, string>>}
 */
export async function loadEnvFile(filePath, targetEnv = process.env, options = {}) {
  if (!existsSync(filePath)) return {};
  const content = await readFile(filePath, "utf8");
  const parsed = parseEnv(content);
  for (const [k, v] of Object.entries(parsed)) {
    if (options.override || targetEnv[k] === undefined || targetEnv[k] === "") {
      targetEnv[k] = v;
    }
  }
  return parsed;
}

/**
 * Format a single .env value safely.
 * @param {string} value
 * @returns {string}
 */
function formatEnvValue(value) {
  const str = String(value ?? "");
  if (str === "" || /[\s#"']/.test(str)) {
    return `"${str.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n")}"`;
  }
  return str;
}

/**
 * Write or merge entries into a .env file, preserving existing unrelated keys and comments.
 * @param {string} filePath
 * @param {Record<string, string>} entries
 * @returns {Promise<void>}
 */
export async function saveEnvFile(filePath, entries) {
  const existingContent = existsSync(filePath) ? await readFile(filePath, "utf8") : "";
  const lines = existingContent ? existingContent.split(/\r?\n/) : ["# agent-live-chat environment secrets"];
  const remaining = { ...entries };
  const out = [];

  for (const line of lines) {
    const trimmed = line.trim();
    const eqIndex = trimmed.indexOf("=");
    if (!trimmed.startsWith("#") && eqIndex > 0) {
      const key = trimmed.slice(0, eqIndex).trim();
      if (Object.prototype.hasOwnProperty.call(remaining, key)) {
        out.push(`${key}=${formatEnvValue(remaining[key])}`);
        delete remaining[key];
        continue;
      }
    }
    out.push(line);
  }

  // Remove trailing empty lines before appending new keys
  while (out.length > 0 && out[out.length - 1] === "") {
    out.pop();
  }

  for (const [key, val] of Object.entries(remaining)) {
    out.push(`${key}=${formatEnvValue(val)}`);
  }

  await writeFile(filePath, out.join("\n") + "\n", "utf8");

  if (process.platform !== "win32") {
    await chmod(filePath, 0o600).catch(() => {});
  }
}

/**
 * Recursively interpolate ${VAR_NAME} placeholders in strings, arrays, and objects.
 * Throws when a referenced variable is missing unless allowMissing is true.
 * @template T
 * @param {T} value
 * @param {Record<string, string | undefined>} [env]
 * @param {{ allowMissing?: boolean }} [options]
 * @returns {T}
 */
export function interpolateEnv(value, env = process.env, options = {}) {
  if (typeof value === "string") {
    return /** @type {T} */ (
      value.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-([^}]*))?\}/g, (match, name, fallback) => {
        const resolved = env[name];
        if (resolved !== undefined && resolved !== "") return resolved;
        if (fallback !== undefined) return fallback;
        if (options.allowMissing) return match;
        throw new Error(`Missing required environment variable: ${name}`);
      })
    );
  }
  if (Array.isArray(value)) {
    return /** @type {T} */ (value.map((item) => interpolateEnv(item, env, options)));
  }
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = interpolateEnv(v, env, options);
    }
    return /** @type {T} */ (out);
  }
  return value;
}

/**
 * Convert an agent ID or name into a TELEGRAM_TOKEN_<UPPER_SNAKE> env key.
 * @param {string} name
 * @returns {string}
 */
export function toEnvKey(name) {
  const normalized = String(name || "agent")
    .trim()
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase();
  return `TELEGRAM_TOKEN_${normalized || "AGENT"}`;
}
