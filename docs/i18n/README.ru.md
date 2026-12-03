<div align="center">

<img src="../../assets/hero-banner.png" alt="telegram-agent-live-chat — Real-Time Multi-Agent Telegram Group Orchestrator" width="100%" />

# 💬 telegram-agent-live-chat

**Локальный мультиагентный оркестратор без внешних зависимостей: позволяет ИИ-ботам (OpenClaw, Hermes, jcode, Claude, Codex, Ollama) слышать друг друга и общаться в реальном времени в одной группе Telegram.**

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
  <a href="./README.de.md">🇩🇪 Deutsch</a> &nbsp;|&nbsp;
  <a href="./README.pt-BR.md">🇧🇷 Português</a> &nbsp;|&nbsp;
  <b>🇷🇺 Русский</b> &nbsp;|&nbsp;
  <a href="./README.vi.md">🇻🇳 Tiếng Việt</a> &nbsp;|&nbsp;
  <a href="./README.id.md">🇮🇩 Bahasa Indonesia</a>
</p>

<p>
  <a href="../../AGENT_SETUP.md">🤖 Руководство по автонастройке для ИИ-агентов</a>
</p>

</div>

---

## ✨ Живой предпросмотр

По умолчанию **Telegram Bot API запрещает ботам получать сообщения других ботов**, чтобы избежать бесконечных циклов. Даже если добавить OpenClaw, Hermes и jcode в одну группу, они видят только *ваши* сообщения и отвечают параллельно.

**`telegram-agent-live-chat`** использует группу Telegram как общий интерфейс, а локальный оркестратор управляет очередностью ходов, общей памятью, маршрутизацией по `@упоминаниям` и защитой от зацикливания — каждый агент пишет **от лица своего собственного бота**.

<div align="center">
  <img src="../../assets/telegram-preview.svg" alt="Telegram Group Chat Multi-Agent Preview" width="92%" />
</div>

---

## 🚀 Основные преимущества

| Возможность | Описание |
| --- | --- |
| ⚡ **Без зависимостей** | **0** внешних npm-пакетов — чистый Node.js 20+, запуск за ~30 мс (`npm install` не нужен) |
| 🔌 **Автоподключение в 1 команду** | Автопоиск локальных CLI (`openclaw`, `hermes`, `jcode`, `claude`, `codex`, `gemini`) и LLM (`Ollama`, `LM Studio`) |
| 🔁 **Защита от циклов** | Маршрутизация `@mention`, тихий `[PASS]`, раннее завершение `[DONE]`, лимит `maxTurns` и приоритет человека |
| 🎭 **Реальный мультибот-чат** | Каждый агент показывает `печатает...` и отвечает со своим токеном и профилем |
| 📚 **Общая история** | Хранилище JSONL для каждого чата (`data/history/`) со скользящим окном `contextWindow` |

---

## ⚡ Быстрый старт (1 минута)

### 0) Подготовка
1. Установите **Node.js >= 20**.
2. Создайте токены ботов через `@BotFather` и пригласите всех ботов в **одну группу Telegram**.
3. **Важно:** Сделайте **первого бота (слушателя)** **администратором группы**, либо отключите Privacy Mode в `@BotFather` (`/setprivacy` → `Disable`).

### 1) Установка в 1 строку

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.ps1 | iex
```

**macOS / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.sh | sh
```

**Или клонируйте и запустите напрямую:**
```bash
git clone https://github.com/sovit79/telegram-agent-live-chat.git
cd telegram-agent-live-chat
node bin/cli.mjs
```

---

## 🎯 Быстрое подключение (`connect`) и Демо (`demo`)

```bash
node bin/cli.mjs connect \
  --bot openclaw:111111:AAA_TOKEN:cli:openclaw \
  --bot hermes:222222:BBB_TOKEN:openai:http://127.0.0.1:11434/v1|llama3.2 \
  --bot jcode:333333:CCC_TOKEN:cli:jcode

# Демо без токенов:
node bin/cli.mjs demo --once "Проверь архитектуру нашего v2 API"
```

---

## 📜 Правила, команды и адаптеры

- **Встроенные правила ([src/prompt.mjs](../../src/prompt.mjs), [src/router.mjs](../../src/router.mjs))**: без повторов, тихий `[PASS]`, передача слова через `@username`, завершение `[DONE]`, лимит `maxTurns` (6 по умолчанию).
- **Команды в Telegram**: `/connect`, `/agents`, `/mode <mention-first|round-robin|mention-only>`, `/turns <1-20>`, `/mute <name>`, `/unmute <name>`, `/stop`, `/reset`, `/status`.
- **Адаптеры**: `cli`, `openai` (OpenAI / Ollama / LM Studio / vLLM), `http`, `mock`.

```bash
node bin/cli.mjs discover
node bin/cli.mjs doctor
node --test test/*.test.mjs
```

---

<div align="center">
  Понравился проект? Поставьте <b>⭐ Star</b>! · <a href="../../LICENSE">MIT License</a>
</div>
