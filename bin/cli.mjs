#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../src/config.mjs";
import { runDemo } from "../src/demo.mjs";
import {
  printDiscovery,
  runAutoImport,
  runDoctor,
  runHello,
  runInitWizard,
  runOrchestratorLoop,
  runQuickConnect,
  runSay
} from "../src/wizard.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const PKG_PATH = path.resolve(REPO_ROOT, "package.json");

function parseArgs(argv) {
  const flags = {
    bot: [],
    config: "agent-chat.config.json",
    env: ".env",
    noStart: false,
    noAnnounce: false,
    announce: false,
    relay: false,
    polling: false,
    web: false
  };
  const positional = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      flags.help = true;
    } else if (arg === "--version" || arg === "-v") {
      flags.version = true;
    } else if (arg === "--bot" && argv[i + 1]) {
      flags.bot.push(argv[++i]);
    } else if (arg === "--chat" && argv[i + 1]) {
      flags.chat = argv[++i];
    } else if (arg === "--mode" && argv[i + 1]) {
      flags.mode = argv[++i];
    } else if (arg === "--turns" && argv[i + 1]) {
      flags.turns = Number.parseInt(argv[++i], 10);
    } else if (arg === "--port" && argv[i + 1]) {
      flags.port = Number.parseInt(argv[++i], 10);
    } else if (arg === "--from" && argv[i + 1]) {
      flags.from = argv[++i];
    } else if (arg === "--lang" && argv[i + 1]) {
      flags.lang = argv[++i];
    } else if (arg === "--config" && argv[i + 1]) {
      flags.config = argv[++i];
    } else if (arg === "--env" && argv[i + 1]) {
      flags.env = argv[++i];
    } else if (arg === "--once" && argv[i + 1]) {
      flags.once = argv[++i];
    } else if (arg === "--no-start") {
      flags.noStart = true;
    } else if (arg === "--no-announce") {
      flags.noAnnounce = true;
    } else if (arg === "--announce") {
      flags.announce = true;
    } else if (arg === "--relay") {
      flags.relay = true;
    } else if (arg === "--polling") {
      flags.polling = true;
    } else if (arg === "--web") {
      flags.web = true;
    } else if (!arg.startsWith("-")) {
      positional.push(arg);
    }
  }

  return { command: positional[0] || "up", restArgs: positional.slice(1), flags };
}

function printHelp() {
  console.log(`
TALC (telegram-agent-live-chat) — Local multi-agent Telegram group orchestrator (zero-dependency Node >= 20)

Usage:
  talc [command] [options]
  telegram-agent-live-chat [command] [options]

Commands:
  up (default)   Start orchestrator (interactive wizard if config missing & TTY attached)
  auto           Auto-import ALL local Hermes & OpenClaw bots from disk (works even if OpenClaw gateway is 503)
  init           Interactive Auto-Connect Wizard (discovers local agents & verifies bots)
  connect        One-command non-interactive setup & start via --bot flags
  hello          Have every active bot post a friendly online check-in greeting to the group
  say "<text>"   One-shot trigger: run 1 multi-agent round in Telegram with ZERO polling conflicts
  update         Pull the latest TALC version from GitHub and print AGENT_SETUP.md path
  discover       Scan PATH and localhost ports for AI CLIs & local LLM servers
  doctor         Verify Node, config, bot tokens, Privacy Mode, and group membership
  demo           Simulate a 3-agent group chat in terminal (zero tokens needed)
  help           Show this help

Options:
  --bot <spec>   Agent spec: <id>:<telegram_token>:<cli|openai|http|mock>[:<target>] (repeatable)
  --chat <id>    Telegram group chat ID (auto-filters 'auto' bots to group members)
  --relay        Zero-Conflict Relay Mode (polling OFF + local HTTP /incoming; default for 'auto')
  --polling      Force Telegram getUpdates polling ON during 'auto'
  --web          Enable Mission Control Web Dashboard (http://127.0.0.1:4789/) even in polling mode
  --port <n>     Local HTTP relay & dashboard port (default: 4789)
  --from <name>  Speaker display name for 'say' (default: User)
  --lang <l>     Greeting language for 'hello'/'connect': ko (default) | en
  --announce     With 'up', have every bot say hello on startup
  --no-announce  With 'connect --chat', skip automatic online check-in greetings
  --mode <m>     mention-first (default) | round-robin | mention-only
  --turns <n>    Max turns per user message (default: 12, auto-scales up to 30)
  --config <p>   Config file path (default: ./agent-chat.config.json)
  --env <p>      Env file path (default: ./.env)
  --once <text>  Run a single demo prompt non-interactively
  --no-start     With 'connect', write config/.env and exit without starting
  -v, --version  Print version
  -h, --help     Show help

Examples:
  node bin/cli.mjs
  node bin/cli.mjs auto --chat -100123456 --no-start
  node bin/cli.mjs demo --once "API 설계 리뷰해줘"
  node bin/cli.mjs connect --relay --chat -100123456 --no-start \\
    --bot openclaw:123456:ABC:cli:openclaw \\
    --bot hermes:234567:DEF:cli:hermes \\
    --bot jcode:345678:GHI:cli:jcode
  node bin/cli.mjs hello --chat -100123456
  node bin/cli.mjs say --chat -100123456 "이 주제 같이 토론해봐"
`);
}

async function main() {
  const { command, restArgs, flags } = parseArgs(process.argv.slice(2));

  if (flags.help || command === "help") {
    printHelp();
    return;
  }

  if (flags.version) {
    const pkg = JSON.parse(await readFile(PKG_PATH, "utf8"));
    console.log(pkg.version);
    return;
  }

  const configPath = path.resolve(process.cwd(), flags.config);
  const envPath = path.resolve(process.cwd(), flags.env);

  switch (command) {
    case "discover":
      await printDiscovery();
      break;

    case "demo":
      await runDemo({ oncePrompt: flags.once });
      break;

    case "init":
      await runInitWizard({ configPath, envPath });
      break;

    case "auto":
      await runAutoImport({
        configPath,
        envPath,
        chatId: flags.chat,
        relay: flags.polling ? false : true,
        port: flags.port,
        mode: flags.mode,
        maxTurns: flags.turns,
        noStart: flags.noStart,
        noAnnounce: flags.noAnnounce,
        lang: flags.lang
      });
      break;

    case "connect":
      await runQuickConnect({
        botSpecs: flags.bot,
        chatId: flags.chat,
        mode: flags.mode,
        maxTurns: flags.turns,
        relay: flags.relay,
        port: flags.port,
        noAnnounce: flags.noAnnounce,
        lang: flags.lang,
        configPath,
        envPath,
        noStart: flags.noStart
      });
      break;

    case "hello":
      await runHello({
        configPath,
        envPath,
        chatId: flags.chat,
        lang: flags.lang
      });
      break;

    case "say":
      await runSay({
        configPath,
        envPath,
        chatId: flags.chat,
        text: restArgs.join(" "),
        from: flags.from || "User"
      });
      break;

    case "update": {
      execFileSync("git", ["pull", "--ff-only"], { cwd: REPO_ROOT, stdio: "inherit" });
      console.log(`\n✓ TALC updated. Agent guide: ${path.join(REPO_ROOT, "AGENT_SETUP.md")}`);
      if (!process.stdin.isTTY) {
        const setupGuide = await readFile(path.join(REPO_ROOT, "AGENT_SETUP.md"), "utf8");
        console.log("\n" + setupGuide);
      }
      break;
    }

    case "doctor": {
      const ok = await runDoctor({ configPath, envPath });
      if (!ok) process.exitCode = 1;
      break;
    }

    case "up":
    case "start": {
      if (!existsSync(configPath)) {
        if (!process.stdin.isTTY) {
          await printDiscovery();
          console.log("\nNo agent-chat.config.json found (non-interactive shell).");
          console.log("Connect bots in 1 command (use --relay if Hermes/OpenClaw gateways already poll these tokens):");
          console.log(
            "  node bin/cli.mjs connect --relay --chat <CHAT_ID> --bot <id>:<token>:<cli|openai|http>:<target>"
          );
          return;
        }
        await runInitWizard({ configPath, envPath });
        return;
      }
      const config = await loadConfig(configPath, { envPath });
      if (flags.relay) {
        config.telegram.polling = false;
        config.server = { ...(config.server || {}), enabled: true };
      }
      if (flags.web) {
        config.server = { ...(config.server || {}), enabled: true };
      }
      if (flags.port) {
        config.server = { ...(config.server || {}), enabled: true, port: flags.port };
      }
      if (flags.announce) {
        config.telegram.announceOnStart = true;
      }
      if (config.server?.enabled || flags.relay || flags.web) {
        const host = config.server?.host || "127.0.0.1";
        const port = config.server?.port ?? 4789;
        console.log(`🌐 TALC Mission Control Dashboard: http://${host}:${port}/`);
      }
      await runOrchestratorLoop({ config, configPath });
      break;
    }

    default:
      console.error(`Unknown command: ${command}`);
      printHelp();
      process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(`\n❌ Error: ${err.message}`);
  process.exitCode = 1;
});
