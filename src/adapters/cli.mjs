import { spawn } from "node:child_process";
import { stripAnsi } from "../router.mjs";

/**
 * Execute a local CLI command as an agent turn.
 * Supports inputMode: "stdin" (default) or "arg" (with {{prompt}} / {{system}} placeholders).
 *
 * @param {any} agent
 * @param {{ systemPrompt: string, userPrompt: string, timeoutMs?: number, signal?: AbortSignal }} ctx
 * @returns {Promise<string>}
 */
export async function runCliAdapter(agent, ctx) {
  const adapter = agent.adapter || {};
  const command = adapter.command;
  if (!command) {
    throw new Error(`CLI adapter for "${agent.id}" requires adapter.command`);
  }

  const inputMode = adapter.inputMode || "stdin";
  const combinedPrompt = `${ctx.systemPrompt}\n\n${ctx.userPrompt}`;
  const rawArgs = Array.isArray(adapter.args) ? adapter.args : [];

  const args = rawArgs.map((arg) =>
    String(arg)
      .replace(/\{\{prompt\}\}/g, combinedPrompt)
      .replace(/\{\{userPrompt\}\}/g, ctx.userPrompt)
      .replace(/\{\{system\}\}/g, ctx.systemPrompt)
      .replace(/\{\{agentId\}\}/g, agent.id)
      .replace(/\{\{agentName\}\}/g, agent.name)
  );

  const hasPlaceholder = rawArgs.some(
    (a) => typeof a === "string" && (a.includes("{{prompt}}") || a.includes("{{userPrompt}}"))
  );

  const timeoutMs = adapter.timeoutMs || ctx.timeoutMs || 60000;
  const isWin = process.platform === "win32";

  return new Promise((resolve, reject) => {
    let settled = false;
    let stdout = "";
    let stderr = "";

    const child = spawn(command, args, {
      cwd: adapter.cwd || process.cwd(),
      env: { ...process.env, ...(adapter.env || {}) },
      shell: adapter.shell ?? isWin,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"]
    });

    const cleanup = () => {
      clearTimeout(timer);
      if (ctx.signal) {
        ctx.signal.removeEventListener("abort", onAbort);
      }
    };

    const killChild = () => {
      try {
        child.kill("SIGTERM");
        setTimeout(() => {
          if (!child.killed) {
            try {
              child.kill("SIGKILL");
            } catch {
              // ignore
            }
          }
        }, 1500).unref();
      } catch {
        // ignore
      }
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const onAbort = () => {
      killChild();
      fail(new Error(`CLI adapter "${agent.id}" aborted`));
    };

    if (ctx.signal) {
      if (ctx.signal.aborted) {
        killChild();
        fail(new Error(`CLI adapter "${agent.id}" aborted`));
        return;
      }
      ctx.signal.addEventListener("abort", onAbort, { once: true });
    }

    const timer = setTimeout(() => {
      killChild();
      fail(new Error(`CLI adapter "${agent.id}" timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    timer.unref();

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");

    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });

    child.on("error", (err) => {
      fail(new Error(`Failed to spawn CLI "${command}" for "${agent.id}": ${err.message}`));
    });

    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      cleanup();

      const out = stripAnsi(stdout).trim();
      if (code !== 0) {
        const errMsg = stripAnsi(stderr).trim() || out || `exit code ${code}`;
        reject(new Error(`CLI "${command}" exited with ${code}: ${errMsg.slice(0, 400)}`));
        return;
      }
      resolve(out);
    });

    if (inputMode === "stdin" || !hasPlaceholder) {
      child.stdin.on("error", () => {});
      child.stdin.end(combinedPrompt, "utf8");
    } else {
      child.stdin.end();
    }
  });
}
