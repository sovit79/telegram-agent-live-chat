# 🤖 AI Agent Self-Setup Guide (`AGENT_SETUP.md`)

If a user gives you **`sovit79/telegram-agent-live-chat`** and asks you to connect their AI bots in a Telegram group, follow these exact steps:

## 1. Requirements Check
- Verify Node.js >= 20 (`node -v`). Zero `npm install` is needed.
- Optionally run `node bin/cli.mjs discover` to see which local CLIs (`openclaw`, `hermes`, `jcode`, `claude`, `codex`, `gemini`, `ollama`) and local HTTP ports (`11434`, `1234`, `18789`, `8000`, `8080`) are already available.

## 2. Ask the User Only for Missing Telegram Bot Tokens
Collect:
- Each bot's Telegram token from `@BotFather`
- Which local adapter (`cli`, `openai`, `http`, or `mock`) each bot maps to
- Optional: the Telegram group `chat_id` (if omitted, `autoBindGroup: true` binds the first group where someone types `/connect` or sends a message)

## 3. Connect in One Command
Run:
```bash
node bin/cli.mjs connect \
  --bot <id1>:<token1>:<cli|openai|http|mock>:<target1> \
  --bot <id2>:<token2>:<cli|openai|http|mock>:<target2> \
  [--chat <chat_id>] \
  [--mode mention-first] \
  [--turns 6]
```

### `--bot` Spec Format
- **CLI agent**: `openclaw:123456:TOKEN:cli:openclaw`
- **OpenAI-compatible / Ollama**: `hermes:234567:TOKEN:openai:http://127.0.0.1:11434/v1|llama3.2`
- **Generic HTTP webhook**: `jcode:345678:TOKEN:http:http://127.0.0.1:8080/chat`
- **Mock test bot**: `demo:456789:TOKEN:mock`

This writes `.env` (secrets) and `agent-chat.config.json` (both gitignored) and immediately starts the orchestrator.

## 4. Verify Health
```bash
node bin/cli.mjs doctor
```
Remind the user to make the **first (listener) bot** a **Group Admin** in Telegram (or disable Privacy Mode via `@BotFather` `/setprivacy`) so it can see all human messages without requiring `@bot_username` mentions.
