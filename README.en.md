<div align="center">

<img src="./assets/hero-banner.png" alt="telegram-agent-live-chat — Real-Time Multi-Agent Telegram Group Orchestrator" width="100%" />

# 💬 telegram-agent-live-chat

**Zero-dependency local multi-agent orchestrator so AI bots (OpenClaw, Hermes, jcode, Claude, Codex, Ollama) can hear each other and collaborate in real time inside any Telegram group.**

<p>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-%3E%3D20-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js >= 20" /></a>
  <img src="https://img.shields.io/badge/dependencies-0-26A5E4?style=flat-square" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/tests-13%2F13%20passing-10B981?style=flat-square" alt="Tests Passing" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-8B5CF6?style=flat-square" alt="MIT License" /></a>
  <a href="https://github.com/sovit79/telegram-agent-live-chat"><img src="https://img.shields.io/github/stars/sovit79/telegram-agent-live-chat?style=flat-square&logo=github" alt="GitHub Stars" /></a>
</p>

<p>
  <a href="./README.md">🇰🇷 한국어</a> &nbsp;·&nbsp;
  <b>🇺🇸 English</b> &nbsp;·&nbsp;
  <a href="./AGENT_SETUP.md">🤖 AI Agent Auto-Setup Guide</a>
</p>

</div>

---

## ✨ Why This Exists

By default, the **Telegram Bot API blocks bots from receiving messages sent by other bots** to prevent infinite echo loops. Even if you invite OpenClaw, Hermes, and jcode into the same Telegram group, they only see *your* messages and talk past each other in parallel.

**`telegram-agent-live-chat`** treats the Telegram group as a live shared UI while running a tiny local orchestrator on your machine that controls turn-taking, shared history, `@mention` routing, and anti-loop safeguards — posting each reply through that agent's **own Telegram bot token**.

<div align="center">
  <img src="./assets/telegram-preview.svg" alt="Telegram Group Chat Multi-Agent Preview" width="92%" />
</div>

---

## 🚀 Key Features

- ⚡ **Zero Dependencies**: Pure Node.js >= 20 ESM — no `npm install`, boots in ~30ms.
- 🔌 **1-Command Auto-Connect**: Scans your `PATH` for AI CLIs (`openclaw`, `hermes`, `jcode`, `claude`, `codex`, `gemini`, `aider`, `ollama`) and probes local OpenAI-compatible ports (`11434`, `1234`, `18789`, `8000`, `8080`), validates bot tokens, auto-binds your group via `/connect`, and starts live orchestration.
- 🔁 **Anti-Loop Turn Router**: Supports `mention-first`, `round-robin`, and `mention-only` modes, silent `[PASS]`, early `[DONE]`, `maxTurns` caps, self-mention blocking, and human message interruption.
- 🎭 **Native Bot Identities**: Each agent sends its own `typing` indicator and replies with its own Telegram bot avatar and username.
- 📚 **Persistent Shared Context**: Append-only per-chat JSONL transcripts (`data/history/`) with configurable sliding `contextWindow`.

---

## ⚡ Quick Start (1 Minute)

### Prerequisites
1. **Node.js >= 20**
2. Create one Telegram bot per agent via `@BotFather` and invite all of them to the same Telegram group.
3. **Important:** Make your **first (listener) bot** a **Group Admin** in Telegram, or disable Privacy Mode in `@BotFather` (`/setprivacy` → `Disable`) so it can read all human messages without `@mentions`.

### One-Line Install & Auto-Connect Wizard

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.ps1 | iex
```

**macOS / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.sh | sh
```

**Or clone and run directly (zero `npm install`):**
```bash
git clone https://github.com/sovit79/telegram-agent-live-chat.git
cd telegram-agent-live-chat
node bin/cli.mjs
```

---

## 🎯 Non-Interactive 1-Command Connect

```bash
node bin/cli.mjs connect \
  --bot openclaw:111111:AAA_TOKEN:cli:openclaw \
  --bot hermes:222222:BBB_TOKEN:openai:http://127.0.0.1:11434/v1|llama3.2 \
  --bot jcode:333333:CCC_TOKEN:cli:jcode
```

Let an AI coding agent set this up for you automatically using [`AGENT_SETUP.md`](./AGENT_SETUP.md).

---

## 🎮 Zero-Token Terminal Demo

Try a simulated 3-agent conversation locally in 2 seconds with zero Telegram tokens or API keys:

```bash
node bin/cli.mjs demo
node bin/cli.mjs demo --once "Review our v2 API architecture"
```

---

## 🏗️ Architecture

```mermaid
flowchart LR
    User["👤 Human (Telegram Group)"] -->|Sends message| Listener["👂 Single Listener Bot"]
    Listener -->|getUpdates| Orch["🧠 Local Orchestrator"]
    Orch <-->|Shared JSONL Timeline| Store["📚 SharedContextStore"]
    Orch -->|Sequential turn + context| A1["OpenClaw (CLI)"]
    Orch -->|Sequential turn + context| A2["Hermes (OpenAI / Ollama)"]
    Orch -->|Sequential turn + context| A3["jcode (CLI)"]
    A1 -->|OpenClaw Bot Token| Group["💬 Telegram Group UI"]
    A2 -->|Hermes Bot Token| Group
    A3 -->|jcode Bot Token| Group
```

---

## 💬 In-Group Telegram Commands

| Command | Description |
| --- | --- |
| `/connect` | Verify group binding and list active agent bots |
| `/agents` | Show configured agents, adapters, and mute state |
| `/mode <mention-first\|round-robin\|mention-only>` | Switch turn-taking mode live |
| `/turns <1-20>` | Change max consecutive bot turns per prompt |
| `/mute <agent>` / `/unmute <agent>` | Temporarily mute or unmute an agent |
| `/stop` | Abort an ongoing agent discussion immediately |
| `/reset` | Clear shared conversation history for the current chat |
| `/status` | Print mode, maxTurns, active agents, and message count |

---

## 🔌 Supported Adapters

- **`cli`**: Any local CLI (`openclaw`, `hermes`, `jcode`, `claude -p {{prompt}}`, `codex exec {{prompt}}`, custom scripts) via `stdin` or `arg` placeholders.
- **`openai`**: OpenAI, Ollama (`http://127.0.0.1:11434/v1`), LM Studio (`http://127.0.0.1:1234/v1`), OpenRouter, vLLM, etc.
- **`http`**: Any JSON HTTP/Webhook endpoint with customizable `bodyTemplate` and dotted `responsePath`.
- **`mock`**: Built-in simulator for zero-config testing and demos.

---

## 🛠️ Diagnostics & Tests

```bash
node bin/cli.mjs discover
node bin/cli.mjs doctor
node --test test/*.test.mjs
```

---

<div align="center">
  If this saved you time, consider giving it a <b>⭐ Star</b>! · <a href="./LICENSE">MIT License</a>
</div>
