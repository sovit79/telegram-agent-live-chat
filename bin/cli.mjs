#!/usr/bin/env node
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../src/config.mjs";
import { runDemo } from "../src/demo.mjs";
import {
  printDiscovery,
  runDoctor,
  runInitWizard,
  runOrchestratorLoop,
  runQuickConnect
} from "../src/wizard.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG_PATH = path.resolve(__dirname, "..", "package.json");

function parseArgs(argv) {
  const flags = {
    bot: [],
    config: "agent-chat.config.json",
    env: ".env",
    noStart: false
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
    } else if (arg === "--config" && argv[i + 1]) {
      flags.config = argv[++i];
    } else if (arg === "--env" && argv[i + 1]) {
      flags.env = argv[++i];
    } else if (arg === "--once" && argv[i + 1]) {
      flags.once = argv[++i];
    } else if (arg === "--no-start") {
      flags.noStart = true;
    } else if (!arg.startsWith("-")) {
      positional.push(arg);
    }
  }

  return { command: positional[0] || "up", flags };
}

function printHelp() {
  console.log(`
agent-live-chat (telegram-agent-live-chat) — Local multi-agent Telegram group orchestrator (zero-dependency Node >= 20)

Usage:
  telegram-agent-live-chat [command] [options]

Commands:
  up (default)   Start orchestrator (auto-launches setup wizard if config is missing)
  init           Interactive Auto-Connect Wizard (discovers local agents & verifies bots)
  connect        One-command non-interactive setup & start via --bot flags
  discover       Scan PATH and localhost ports for AI CLIs & local LLM servers
  doctor         Verify Node, config, bot tokens, Privacy Mode, and group membership
  demo           Simulate a 3-agent group chat in terminal (zero tokens needed)
  help           Show this help

Options:
  --bot <spec>   Agent spec: <id>:<telegram_token>:<cli|openai|http|mock>[:<target>] (repeatable)
  --chat <id>    Telegram group chat ID (optional; auto-binds first group if omitted)
  --mode <m>     mention-first (default) | round-robin | mention-only
  --turns <n>    Max turns per user message (default: 6)
  --config <p>   Config file path (default: ./agent-chat.config.json)
  --env <p>      Env file path (default: ./.env)
  --once <text>  Run a single demo prompt non-interactively
  --no-start     With 'connect', write config/.env and exit without starting polling
  -v, --version  Print version
  -h, --help     Show help

Examples:
  node bin/cli.mjs
  node bin/cli.mjs demo --once "API 설계 리뷰해줘"
  node bin/cli.mjs connect \\
    --bot openclaw:123456:ABC:cli:openclaw \\
    --bot hermes:234567:DEF:cli:hermes \\
    --bot jcode:345678:GHI:cli:jcode
`);
}

async function main() {
  const { command, flags } = parseArgs(process.argv.slice(2));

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

    case "connect":
      await runQuickConnect({
        botSpecs: flags.bot,
        chatId: flags.chat,
        mode: flags.mode,
        maxTurns: flags.turns,
        configPath,
        envPath,
        noStart: flags.noStart
      });
      break;

    case "doctor": {
      const ok = await runDoctor({ configPath, envPath });
      if (!ok) process.exitCode = 1;
      break;
    }

    case "up":
    case "start": {
      if (!existsSync(configPath)) {
        await runInitWizard({ configPath, envPath });
        return;
      }
      const config = await loadConfig(configPath, { envPath });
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
