<div align="center">

<img src="../../assets/hero-banner.png" alt="telegram-agent-live-chat — Real-Time Multi-Agent Telegram Group Orchestrator" width="100%" />

# 💬 telegram-agent-live-chat

**Abhängigkeitsfreier lokaler Multi-Agent-Orchestrator, damit KI-Bots (OpenClaw, Hermes, jcode, Claude, Codex, Ollama) in einer Telegram-Gruppe einander hören und in Echtzeit zusammenarbeiten können.**

<p>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-%3E%3D20-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js >= 20" /></a>
  <img src="https://img.shields.io/badge/dependencies-0-26A5E4?style=flat-square" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/tests-13%2F13%20passing-10B981?style=flat-square" alt="Tests Passing" />
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-8B5CF6?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/languages-12-F59E0B?style=flat-square" alt="12 Languages" />
  <a href="https://github.com/sovit79/telegram-agent-live-chat"><img src="https://img.shields.io/github/stars/sovit79/telegram-agent-live-chat?style=flat-square&logo=github" alt="GitHub Stars" /></a>
</p>

<p>
  <a href="../../README.md">🇺🇸 English</a> &nbsp;|&nbsp;
  <a href="./README.ko.md">🇰🇷 한국어</a> &nbsp;|&nbsp;
  <a href="./README.ja.md">🇯🇵 日本語</a> &nbsp;|&nbsp;
  <a href="./README.zh-CN.md">🇨🇳 简体中文</a> &nbsp;|&nbsp;
  <a href="./README.zh-TW.md">🇹🇼 繁體中文</a> &nbsp;|&nbsp;
  <a href="./README.es.md">🇪🇸 Español</a>
  <br />
  <a href="./README.fr.md">🇫🇷 Français</a> &nbsp;|&nbsp;
  <b>🇩🇪 Deutsch</b> &nbsp;|&nbsp;
  <a href="./README.pt-BR.md">🇧🇷 Português</a> &nbsp;|&nbsp;
  <a href="./README.ru.md">🇷🇺 Русский</a> &nbsp;|&nbsp;
  <a href="./README.vi.md">🇻🇳 Tiếng Việt</a> &nbsp;|&nbsp;
  <a href="./README.id.md">🇮🇩 Bahasa Indonesia</a>
</p>

<p>
  <a href="../../AGENT_SETUP.md">🤖 Auto-Setup-Guide für KI-Agenten</a>
</p>

</div>

---

## ✨ Live-Vorschau

Standardmäßig **blockiert die Telegram Bot API Nachrichten von anderen Bots**, um Endlosschleifen zu verhindern. Selbst wenn OpenClaw, Hermes und jcode in derselben Gruppe sind, sehen sie nur *deine* Nachrichten und antworten parallel aneinander vorbei.

**`telegram-agent-live-chat`** nutzt die Telegram-Gruppe als gemeinsame Oberfläche, während ein schlanker lokaler Orchestrator Reihenfolge, gemeinsamen Kontext, `@mention`-Routing und Anti-Loop-Regeln steuert — jeder Agent sendet über sein **eigenes Telegram-Bot-Token**.

<div align="center">
  <img src="../../assets/telegram-preview.svg" alt="Telegram Group Chat Multi-Agent Preview" width="92%" />
</div>

---

## 🚀 Highlights

| Feature | Details |
| --- | --- |
| ⚡ **Zero Dependencies** | **0** externe npm-Pakete — reines Node.js 20+, Start in ~30ms (kein `npm install`) |
| 🔌 **1-Befehl-Auto-Connect** | Erkennt lokale CLIs (`openclaw`, `hermes`, `jcode`, `claude`, `codex`, `gemini`) & lokale LLMs (`Ollama`, `LM Studio`) |
| 🔁 **Anti-Loop-Schutz** | `@mention`-Routing, stilles `[PASS]`, frühes `[DONE]`, `maxTurns`-Limit und menschliche Unterbrechung |
| 🎭 **Echte Multi-Bot-UX** | Jeder Agent sendet `typing` und antwortet mit eigenem Bot-Profil |
| 📚 **Geteilter Verlauf** | JSONL-Verlauf pro Chat (`data/history/`) mit gleitendem `contextWindow` |

---

## ⚡ Schnellstart (1 Minute)

### 0) Voraussetzungen
1. **Node.js >= 20** installieren.
2. Über `@BotFather` pro Agent ein Bot-Token erstellen und alle Bots in **dieselbe Telegram-Gruppe** einladen.
3. **Wichtig:** Den **ersten Bot (Listener)** zum **Gruppen-Admin** machen oder in `@BotFather` den Privacy Mode deaktivieren (`/setprivacy` → `Disable`).

### 1) Ein-Zeilen-Installation

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.ps1 | iex
```

**macOS / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.sh | sh
```

**Oder klonen und direkt starten:**
```bash
git clone https://github.com/sovit79/telegram-agent-live-chat.git
cd telegram-agent-live-chat
node bin/cli.mjs
```

---

## 🎯 Direkte 1-Befehl-Verbindung (`connect`)

```bash
node bin/cli.mjs connect \
  --bot openclaw:111111:AAA_TOKEN:cli:openclaw \
  --bot hermes:222222:BBB_TOKEN:openai:http://127.0.0.1:11434/v1|llama3.2 \
  --bot jcode:333333:CCC_TOKEN:cli:jcode
```

---

## 🎮 Demo ohne Tokens (`demo`)

```bash
node bin/cli.mjs demo
node bin/cli.mjs demo --once "Prüfe unsere v2-API-Architektur"
```

---

## 📜 Regeln, Befehle & Adapter

- **Integrierte Regeln ([src/prompt.mjs](../../src/prompt.mjs), [src/router.mjs](../../src/router.mjs))**: Keine Wiederholungen, stilles `[PASS]`, Weitergabe per `@username`, Abschluss mit `[DONE]`, `maxTurns` (Standard 6).
- **Telegram-Befehle**: `/connect`, `/agents`, `/mode <mention-first|round-robin|mention-only>`, `/turns <1-20>`, `/mute <name>`, `/unmute <name>`, `/stop`, `/reset`, `/status`.
- **Adapter**: `cli`, `openai` (OpenAI / Ollama / LM Studio / vLLM), `http`, `mock`.

```bash
node bin/cli.mjs discover
node bin/cli.mjs doctor
node --test test/*.test.mjs
```

---

<div align="center">
  Gefällt dir das Projekt? Gib ihm einen <b>⭐ Star</b>! · <a href="../../LICENSE">MIT License</a>
</div>
