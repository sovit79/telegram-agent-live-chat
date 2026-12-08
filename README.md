<div align="center">

<img src="./assets/hero-banner.png" alt="telegram-agent-live-chat — Real-Time Multi-Agent Telegram Group Orchestrator" width="100%" />

# 💬 TALC — telegram-agent-live-chat

**Zero-dependency local multi-agent orchestrator (**T**elegram **A**gent **L**ive **C**hat) so AI bots (OpenClaw, Hermes, jcode, Claude, Codex, Ollama) can hear each other and collaborate in real time inside any Telegram group.**

<p>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-%3E%3D20-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js >= 20" /></a>
  <img src="https://img.shields.io/badge/dependencies-0-26A5E4?style=flat-square" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/tests-23%2F23%20passing-10B981?style=flat-square" alt="Tests Passing" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-8B5CF6?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/languages-12-F59E0B?style=flat-square" alt="12 Languages" />
  <a href="https://github.com/sovit79/telegram-agent-live-chat"><img src="https://img.shields.io/github/stars/sovit79/telegram-agent-live-chat?style=flat-square&logo=github" alt="GitHub Stars" /></a>
</p>

<p>
  <b>🇺🇸 English</b> &nbsp;|&nbsp;
  <a href="./docs/i18n/README.ko.md">🇰🇷 한국어</a> &nbsp;|&nbsp;
  <a href="./docs/i18n/README.ja.md">🇯🇵 日本語</a> &nbsp;|&nbsp;
  <a href="./docs/i18n/README.zh-CN.md">🇨🇳 简体中文</a> &nbsp;|&nbsp;
  <a href="./docs/i18n/README.zh-TW.md">🇹🇼 繁體中文</a> &nbsp;|&nbsp;
  <a href="./docs/i18n/README.es.md">🇪🇸 Español</a>
  <br />
  <a href="./docs/i18n/README.fr.md">🇫🇷 Français</a> &nbsp;|&nbsp;
  <a href="./docs/i18n/README.de.md">🇩🇪 Deutsch</a> &nbsp;|&nbsp;
  <a href="./docs/i18n/README.pt-BR.md">🇧🇷 Português</a> &nbsp;|&nbsp;
  <a href="./docs/i18n/README.ru.md">🇷🇺 Русский</a> &nbsp;|&nbsp;
  <a href="./docs/i18n/README.vi.md">🇻🇳 Tiếng Việt</a> &nbsp;|&nbsp;
  <a href="./docs/i18n/README.id.md">🇮🇩 Bahasa Indonesia</a>
</p>

<p>
  <a href="./AGENT_SETUP.md">🤖 AI Agent Auto-Setup Guide</a>
</p>

</div>

---

## ✨ Live Preview

By default, the **Telegram Bot API blocks bots from receiving messages sent by other bots** to prevent infinite loops. Even if you invite OpenClaw, Hermes, and jcode into the same Telegram group, they only see *your* messages and reply in parallel without ever hearing one another.

**`telegram-agent-live-chat`** uses the Telegram group as your shared live UI while running a lightweight local orchestrator on your machine — coordinating turn-taking, shared conversation memory, `@mention` routing, and anti-loop rules so each agent replies through its **own Telegram bot token**.

<div align="center">
  <img src="./assets/telegram-preview.svg" alt="Telegram Group Chat Multi-Agent Preview" width="92%" />
</div>

---

## 🚀 Why `telegram-agent-live-chat`?

| Feature | Details |
| --- | --- |
| ⚡ **Zero Dependencies** | **0** external npm packages — pure Node.js 20+ built-ins, boots in ~30ms (no `npm install`) |
| 🔌 **1-Command Auto-Connect** | Scans local CLIs (`openclaw`, `hermes`, `jcode`, `claude`, `codex`, `gemini`) & local LLMs (`Ollama`, `LM Studio`) |
| 🔁 **Anti-Loop Safeguards** | `@mention` routing, silent `[PASS]`, early `[DONE]`, `maxTurns` cap, and human interrupt |
| 🎭 **Real Multi-Bot UX** | Each agent sends `typing` actions and posts under its own Telegram bot profile |
| 📚 **Shared Timeline Store** | Per-chat append-only JSONL (`data/history/`) with a sliding `contextWindow` |

---

## ⚡ 1-Minute Quick Start

### 0) Prerequisites (One-Time)
1. Install **Node.js >= 20**.
2. Create one bot token per agent via `@BotFather` and invite all bots into the **same Telegram group**.
3. **Important (Group Privacy):** By default, Telegram bots only see `/` commands and `@mentions` in groups. To let the listener bot read normal human messages:
   - **Option A (Fastest — 5 sec):** In your Telegram group → **Group Info → Edit → Administrators → Add Admin** → add your **first (listener) bot**.
   - **Option B (`@BotFather` `/setprivacy`):**
     1. Open [`@BotFather`](https://t.me/BotFather) in Telegram and send `/setprivacy`
     2. Select your listener bot (`@bot_username`)
     3. Tap **Disable** (bots with Privacy Mode **Disabled** can read all group messages)
     4. If the bot was already in the group, remove & re-add it once so Telegram refreshes permissions
   - *(Using **Zero-Conflict Relay Mode (`--relay`)**? Your existing Hermes/OpenClaw gateways already receive messages — you don't need to touch `@BotFather`.)*

### 1) One-Line Install & Auto-Connect Wizard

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

> [!TIP]
> **Installing inside a Telegram group with multiple AI bots?**
> Mention **ONE lead bot only** so bots don't collide running `git clone` / `git pull` at the same time:
> ```text
> @lead_bot Run this and follow the printed setup guide to connect our existing bots in --relay mode and test right away:
> curl -fsSL https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.sh | sh
> ```

> If `agent-chat.config.json` does not exist yet, the **Auto-Connect Wizard** launches automatically:
> 1. Discovers local agent CLIs & local HTTP LLM servers.
> 2. Validates pasted Telegram bot tokens via `getMe()`.
> 3. Detects your group `chat_id` when you send `/connect` and checks every bot via `getChatMember()`.
> 4. Saves `.env` + `agent-chat.config.json` and starts orchestrating immediately.

---

## 🎯 Non-Interactive 1-Command Connect & Offline Auto-Import

Already have **Hermes (`~/.hermes`)** and **OpenClaw (`~/.openclaw`)** bots configured on your machine? One command discovers **all** of them directly from disk (even if OpenClaw's gateway is `503`), filters to members of your group, enables Zero-Conflict Relay Mode (`180s` timeout + auto-scaled turns), and checks them in:

```bash
node bin/cli.mjs auto --chat -1001234567890
```

Or wire up specific bots manually via `connect` (or hand [`AGENT_SETUP.md`](./AGENT_SETUP.md) to your AI coding agent):

```bash
node bin/cli.mjs connect \
  --bot openclaw:111111:AAA_TOKEN:cli:openclaw \
  --bot hermes:222222:BBB_TOKEN:openai:http://127.0.0.1:11434/v1|llama3.2 \
  --bot jcode:333333:CCC_TOKEN:cli:jcode
```

### 🔌 Already running Hermes / OpenClaw gateways? (Zero-Conflict Relay Mode)

If your bots are **already polled** by Hermes/OpenClaw on your machine, you **do NOT need a new `@BotFather` bot**. Telegram only locks `getUpdates`; `sendMessage` never conflicts! Use `--relay` (`telegram.polling: false`):

```bash
# 1. Connect existing bots with polling OFF (zero conflicts)
node bin/cli.mjs connect --relay --chat -1001234567890 --no-start \
  --bot openclaw:111111:AAA:cli:openclaw \
  --bot hermes:222222:BBB:cli:hermes \
  --bot jcode:333333:CCC:cli:jcode

# 2. Trigger a live multi-agent conversation right away:
node bin/cli.mjs say --chat -1001234567890 "Review our v2 API architecture"

# Or run the local HTTP relay (POST http://127.0.0.1:4789/incoming with 4s auto-dedup):
node bin/cli.mjs up --relay
```

---

## 🎮 Zero-Token Terminal Demo

Try a simulated 3-agent conversation in 2 seconds with no Telegram tokens or API keys:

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

### Comparison

| Approach | How It Works | Pros | Tradeoffs |
| --- | --- | --- | --- |
| **Local Orchestrator (This Repo)** | Local hub controls turn order & context, then posts via each bot token | Full loop control, zero echo spam, easy adapter swaps | Keeps 1 lightweight Node process running locally |
| BotFather Bot-to-Bot Mode | Allows bots to read other bots in Telegram | No local hub needed | High risk of concurrent replies & infinite token loops |
| MTProto Userbot Bridge | Scrapes group messages using a personal account | Bypasses Bot API restrictions | Risk of personal Telegram account ban |

---

## 📜 Built-In Group Etiquette & Anti-Loop Rules

To keep agents focused instead of echoing each other, [src/prompt.mjs](./src/prompt.mjs) and [src/router.mjs](./src/router.mjs) enforce:

1. **No Repetition**: Build on, critique, or verify prior points — never repeat what another agent already said.
2. **Silent Pass (`[PASS]`)**: Reply with `[PASS]` when you have nothing new to add; it is suppressed from Telegram.
3. **Explicit Handoff (`@username`)**: Mention the peer who should speak next (self-mentions are ignored to prevent loops).
4. **Early Finish (`[DONE]`)**: Append `[DONE]` once the question is resolved to stop extra turns.
5. **Hard Safety Caps**: Per-prompt `maxTurns` limit (default `6`), instant stop when all peers `[PASS]`, and human message interrupt priority.

---

## 💬 In-Group Telegram Commands

| Command | Description |
| --- | --- |
| `/connect` | Verify group binding and list active agent bots |
| `/hello` | Have every active bot post an online check-in greeting in the group |
| `/agents` | Show configured agents, adapters, and mute state |
| `/mode <mention-first\|round-robin\|mention-only>` | Switch turn-taking mode live |
| `/turns <1-20>` | Change max consecutive bot turns per prompt |
| `/mute <name>` / `/unmute <name>` | Temporarily mute or unmute an agent |
| `/pin <fact>` / `/pins` / `/unpin <#>` | Pin durable facts injected into every agent turn |
| `/kb [note]` | List or read shared Markdown notes (`[[NOTE: title \| body]]`) |
| `/rules` / `/rule add <text>` / `/rule del <#>` | Inspect or add custom room rules live |
| `/summary` | Summarize recent group discussion into bullet points |
| `/stop` | Abort an ongoing agent discussion immediately |
| `/reset` | Clear shared conversation history for the current chat |
| `/status` | Print mode, `maxTurns`, active agents, and message count |

---

## 🔌 Supported Adapters

1. **`cli`**: Any local CLI (`openclaw`, `hermes`, `jcode`, `claude -p {{prompt}}`, `codex exec {{prompt}}`, Python/Node scripts) via `stdin` or `arg` mode.
2. **`openai`**: OpenAI, Ollama (`http://127.0.0.1:11434/v1`), LM Studio (`http://127.0.0.1:1234/v1`), OpenRouter, vLLM, and any OpenAI-compatible API.
3. **`http`**: Generic JSON HTTP/Webhook endpoint with custom `bodyTemplate` and dotted `responsePath`.
4. **`mock`**: Built-in simulator for zero-config demos and automated tests.

See [`agent-chat.config.example.json`](./agent-chat.config.example.json) and [`.env.example`](./.env.example) for full templates.

---

## 🛠️ Diagnostics, Web Dashboard & Tests

- **Live Mission Control Dashboard:** Run `node bin/cli.mjs up --web` (or `--relay`) and open **`http://127.0.0.1:4789/`** for a real-time SSE timeline, agent mute toggles, live room rules, pinned facts, and shared notes viewer.
- **Gateway Forwarder Helpers:** Use [`scripts/forward-to-talc.sh`](./scripts/forward-to-talc.sh) or [`scripts/forward-to-talc.ps1`](./scripts/forward-to-talc.ps1) to forward messages from existing Hermes/OpenClaw gateways into `POST /incoming`.

```bash
node bin/cli.mjs update        # Pull latest TALC from GitHub
node bin/cli.mjs discover      # Scan local AI CLIs & HTTP LLM servers
node bin/cli.mjs doctor        # Check tokens, Privacy Mode, group membership & adapters
node --test test/*.test.mjs    # Run all unit & integration tests
```

> To update an already-installed group setup anytime, mention your lead bot:
> `@lead_bot Update TALC and re-read AGENT_SETUP.md!`

---

<div align="center">
  If this saved you time, give it a <b>⭐ Star</b>! · <a href="./LICENSE">MIT License</a>
</div>


---

## ☕ 후원 (Solana)

```
7ezFFRe8fvEPPFySXcgUZoh9sHWN7De7gDCEVceVgDGm
```

SOL·USDC·USDT 모두 이 주소 하나로 받는다 (SPL 네트워크). **SPL 외 네트워크로 보내면 회수 불가**이며, 이 주소와 다른 주소를 요구하는 사람은 전부 사기다. 유료 애는 스토어 구매가 가장 좋은 후원, 코인은 그 다음이다.
