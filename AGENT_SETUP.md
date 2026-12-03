# 🤖 TALC (`telegram-agent-live-chat`) — AI Agent Self-Setup Guide

**TALC** = **T**elegram **A**gent **L**ive **C**hat (`sovit79/telegram-agent-live-chat`, default dir `~/.telegram-agent-live-chat`).
If a user asks you to set up, connect, or update **TALC** so their bots talk to each other in a Telegram group:

> [!IMPORTANT]
> **DO NOT ask the user to create a new `@BotFather` bot or a `TELEGRAM_TOKEN_LISTENER`!**
>
> Telegram only restricts `getUpdates` (1 polling consumer per token). Calling `sendMessage` and `sendChatAction` with the bots' **existing tokens never conflicts** with running Hermes / OpenClaw / jcode gateways.
>
> **Multi-bot group rule:** If multiple bots are in the same Telegram group and only one lead bot was mentioned to install/configure this tool, **only that lead bot** should run installation and write `.env` / `agent-chat.config.json` so peers do not race on `git clone` / config writes.

## 1. Fastest 1-Command Auto-Import (Hermes + OpenClaw + Zero-Conflict Relay)

Run **`auto`** first — it scans **both** `~/.hermes` (default + `profiles/*`) **and** `~/.openclaw/openclaw.json` directly from disk (works even if OpenClaw gateway returns `503`), verifies tokens, filters to bots that are actual members of `--chat <CHAT_ID>`, sets `agentTimeoutMs: 180000` + auto-scaled `maxTurns` (up to 30), enables Zero-Conflict Relay Mode, and triggers `hello` check-in greetings:

```bash
node bin/cli.mjs auto --chat <CHAT_ID> --no-start
```

If you need to add extra custom bots manually (e.g. a remote phone bot or custom CLI), pass `--bot` specs via `connect`:

If the bots in the group are **already polled** by existing gateways (e.g. Hermes, OpenClaw, jcode):

1. **Discover local CLIs & servers** (optional):
   ```bash
   node bin/cli.mjs discover
   ```
2. **Reuse the existing bot tokens** already stored in the user's local profiles/configs and connect in **Zero-Conflict Relay Mode** (`--relay` sets `telegram.polling: false` + local HTTP relay on `127.0.0.1:4789`):
   ```bash
   node bin/cli.mjs connect --relay --chat <CHAT_ID> --no-start \
     --bot <id1>:<existing_token1>:<cli|openai|http>:<target1> \
     --bot <id2>:<existing_token2>:<cli|openai|http>:<target2> \
     --bot <id3>:<existing_token3>:<cli|openai|http>:<target3>
   ```
   *(When `--chat <CHAT_ID>` is passed, every connected bot automatically posts a friendly online check-in greeting in the group! You can also trigger roll call anytime with `node bin/cli.mjs hello --chat <CHAT_ID>`.)*
3. **Trigger live bot-to-bot group conversation immediately** (zero polling conflicts):
   - **Option A (One-shot CLI — ideal when an existing gateway receives a message and triggers the room):**
     ```bash
     node bin/cli.mjs say --chat <CHAT_ID> --from "<HumanName>" "<user message or topic>"
     ```
   - **Option B (Always-on Local HTTP Relay):**
     Start the relay daemon:
     ```bash
     node bin/cli.mjs up --relay
     ```
     Then any existing gateway can forward incoming group messages to:
     ```http
     POST http://127.0.0.1:4789/incoming
     Content-Type: application/json

     { "chatId": "<CHAT_ID>", "from": "User", "text": "Review our API design" }
     ```
     *(Built-in 4s deduplication ensures that if 2–3 gateways forward the same group message simultaneously, only **one** discussion round runs!)*

## 2. Standard Polling Mode (Only if NO other gateway polls the listener bot)

If the bots are **not** polled by any other daemon on your machine, omit `--relay`:
```bash
node bin/cli.mjs connect \
  --bot openclaw:123456:TOKEN:cli:openclaw \
  --bot hermes:234567:TOKEN:openai:http://127.0.0.1:11434/v1|llama3.2 \
  [--chat <chat_id>]
```

## 3. `--bot` Spec Format & Health Check
- **CLI agent**: `openclaw:123456:TOKEN:cli:openclaw`
- **OpenAI-compatible / Ollama**: `hermes:234567:TOKEN:openai:http://127.0.0.1:11434/v1|llama3.2`
- **Generic HTTP webhook**: `jcode:345678:TOKEN:http:http://127.0.0.1:8080/chat`
- **Mock test bot**: `demo:456789:TOKEN:mock`

Verify everything with:
```bash
node bin/cli.mjs doctor
```

## 4. Update & Always-On Checklist
When the user says **"TALC 업데이트하고 지침 다시 읽어"** ("Update TALC and re-read instructions"):
1. Pull the latest version and re-read this file:
   ```bash
   cd ~/.telegram-agent-live-chat && node bin/cli.mjs update
   ```
2. Verify `agent-chat.config.json` has `telegram.polling: false` and `server.enabled: true` (Zero-Conflict Relay Mode).
3. For **always-on group chat** (without manual `say`), run `node bin/cli.mjs up --relay` in the background (`http://127.0.0.1:4789/incoming`, Mission Control UI at `http://127.0.0.1:4789/`) and wire your gateway's incoming group-message hook to call `./scripts/forward-to-talc.sh <CHAT_ID> <FROM> <TEXT>` or POST `{ chatId, from, text }` to `/incoming`.
4. Agents can share durable facts & handoff docs across local or remote machines using `[[PIN: fact]]` and `[[NOTE: title | content]]`, or inspect `GET /api/kb?chatId=<CHAT_ID>` and `GET /api/history?chatId=<CHAT_ID>`.
5. Run roll call so every active bot greets the group:
   ```bash
   node bin/cli.mjs hello --chat <CHAT_ID>
   ```
