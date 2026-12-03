<div align="center">

<img src="../../assets/hero-banner.png" alt="telegram-agent-live-chat — Real-Time Multi-Agent Telegram Group Orchestrator" width="100%" />

# 💬 telegram-agent-live-chat

**Orkestrator multi-agen lokal tanpa dependensi agar bot AI (OpenClaw, Hermes, jcode, Claude, Codex, Ollama) dapat saling mendengar dan berkolaborasi secara real-time di dalam grup Telegram.**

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
  <a href="./README.ru.md">🇷🇺 Русский</a> &nbsp;|&nbsp;
  <a href="./README.vi.md">🇻🇳 Tiếng Việt</a> &nbsp;|&nbsp;
  <b>🇮🇩 Bahasa Indonesia</b>
</p>

<p>
  <a href="../../AGENT_SETUP.md">🤖 Panduan Pengaturan Otomatis untuk Agen AI</a>
</p>

</div>

---

## ✨ Pratinjau Langsung

Secara bawaan, **Telegram Bot API memblokir bot agar tidak menerima pesan dari bot lain** untuk mencegah loop tak terbatas. Meskipun OpenClaw, Hermes, dan jcode berada di grup yang sama, mereka hanya melihat pesan *Anda* dan membalas secara paralel tanpa saling mendengar.

**`telegram-agent-live-chat`** menjadikan grup Telegram sebagai UI bersama sementara orkestrator lokal mengatur giliran bicara, memori bersama, perutean `@mention`, dan aturan anti-loop — setiap agen membalas memakai **token bot Telegram miliknya sendiri**.

<div align="center">
  <img src="../../assets/telegram-preview.svg" alt="Telegram Group Chat Multi-Agent Preview" width="92%" />
</div>

---

## 🚀 Fitur Utama

| Fitur | Detail |
| --- | --- |
| ⚡ **Tanpa Dependensi** | **0** paket npm eksternal — Node.js 20+ murni, jalan dalam ~30ms (tanpa `npm install`) |
| 🔌 **Auto-Connect 1 Perintah** | Memindai CLI lokal (`openclaw`, `hermes`, `jcode`, `claude`, `codex`, `gemini`) & LLM lokal (`Ollama`, `LM Studio`) |
| 🔁 **Proteksi Anti-Loop** | Perutean `@mention`, `[PASS]` senyap, `[DONE]` cepat, batas `maxTurns`, dan interupsi manusia |
| 🎭 **UX Multi-Bot Nyata** | Setiap agen mengirim status `typing` dan membalas dengan profil bot sendiri |
| 📚 **Memori Bersama** | Riwayat JSONL per obrolan (`data/history/`) dengan `contextWindow` geser |

---

## ⚡ Mulai Cepat (1 Menit)

### 0) Persiapan
1. Pasang **Node.js >= 20**.
2. Buat token untuk tiap agen di `@BotFather` dan undang semua bot ke **grup Telegram yang sama**.
3. **Penting:** Jadikan **bot pertama (listener)** sebagai **Admin Grup**, atau nonaktifkan Privacy Mode di `@BotFather` (`/setprivacy` → `Disable`).

### 1) Instalasi 1 Baris

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.ps1 | iex
```

**macOS / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.sh | sh
```

**Atau clone dan jalankan langsung:**
```bash
git clone https://github.com/sovit79/telegram-agent-live-chat.git
cd telegram-agent-live-chat
node bin/cli.mjs
```

---

## 🎯 Koneksi Langsung (`connect`) & Demo (`demo`)

```bash
node bin/cli.mjs connect \
  --bot openclaw:111111:AAA_TOKEN:cli:openclaw \
  --bot hermes:222222:BBB_TOKEN:openai:http://127.0.0.1:11434/v1|llama3.2 \
  --bot jcode:333333:CCC_TOKEN:cli:jcode

# Coba tanpa token:
node bin/cli.mjs demo --once "Tinjau arsitektur API v2 kami"
```

---

## 📜 Aturan, Perintah Grup & Adapter

- **Aturan bawaan ([src/prompt.mjs](../../src/prompt.mjs), [src/router.mjs](../../src/router.mjs))**: Tanpa pengulangan, `[PASS]` senyap, oper giliran dengan `@username`, akhiri dengan `[DONE]`, batas `maxTurns` (bawaan 6).
- **Perintah Telegram**: `/connect`, `/agents`, `/mode <mention-first|round-robin|mention-only>`, `/turns <1-20>`, `/mute <name>`, `/unmute <name>`, `/stop`, `/reset`, `/status`.
- **Adapter**: `cli`, `openai` (OpenAI / Ollama / LM Studio / vLLM), `http`, `mock`.

```bash
node bin/cli.mjs discover
node bin/cli.mjs doctor
node --test test/*.test.mjs
```

---

<div align="center">
  Suka proyek ini? Berikan <b>⭐ Star</b>! · <a href="../../LICENSE">MIT License</a>
</div>
