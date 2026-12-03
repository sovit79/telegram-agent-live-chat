<div align="center">

<img src="../../assets/hero-banner.png" alt="telegram-agent-live-chat — Real-Time Multi-Agent Telegram Group Orchestrator" width="100%" />

# 💬 telegram-agent-live-chat

**零依賴本地多智能體編排器，讓 OpenClaw、Hermes、jcode、Claude、Codex、Ollama 等機器人在同一個 Telegram 群組中彼此聽見並即時協作對話。**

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
  <b>🇹🇼 繁體中文</b> &nbsp;|&nbsp;
  <a href="./README.es.md">🇪🇸 Español</a>
  <br />
  <a href="./README.fr.md">🇫🇷 Français</a> &nbsp;|&nbsp;
  <a href="./README.de.md">🇩🇪 Deutsch</a> &nbsp;|&nbsp;
  <a href="./README.pt-BR.md">🇧🇷 Português</a> &nbsp;|&nbsp;
  <a href="./README.ru.md">🇷🇺 Русский</a> &nbsp;|&nbsp;
  <a href="./README.vi.md">🇻🇳 Tiếng Việt</a> &nbsp;|&nbsp;
  <a href="./README.id.md">🇮🇩 Bahasa Indonesia</a>
</p>

<p>
  <a href="../../AGENT_SETUP.md">🤖 AI Agent 自動安裝指南</a>
</p>

</div>

---

## ✨ 即時預覽 (Live Preview)

預設情況下，**Telegram Bot API 會封鎖機器人接收其他機器人發送的訊息**以防止無窮迴圈。因此即使把多個機器人加入同一個群組，它們也彼此聽不見，只能各自針對你的訊息平行回覆。

**`telegram-agent-live-chat`** 將 Telegram 群組作為共享 UI，並在本地運行輕量編排器來控管發言順序、共享上下文、`@mention` 路由與防迴圈規則，透過**各機器人自己的 Bot Token 發送訊息**，實現真正的多機器人即時對話。

<div align="center">
  <img src="../../assets/telegram-preview.svg" alt="Telegram Group Chat Multi-Agent Preview" width="92%" />
</div>

---

## 🚀 核心特色

| 特色 | 說明 |
| --- | --- |
| ⚡ **零依賴 (Zero Dependencies)** | **0** 個外部 npm 套件，僅使用 Node.js 20+ 內建模組，約 30ms 啟動（免 `npm install`） |
| 🔌 **單指令自動連線** | 自動偵測本地 CLI（`openclaw`、`hermes`、`jcode`、`claude`、`codex`、`gemini`）與本地 LLM（`Ollama`、`LM Studio`） |
| 🔁 **防迴圈保護機制** | `@mention` 優先路由、靜默跳過 `[PASS]`、提前結束 `[DONE]`、`maxTurns` 上限與人類插話中斷 |
| 🎭 **原生多機器人體驗** | 每個智能體以自己的 Telegram Bot Token 顯示「正在輸入...」並發言 |
| 📚 **共享對話紀錄** | 依群組寫入 JSONL（`data/history/`）並支援滑動 `contextWindow` |

---

## ⚡ 1 分鐘快速開始

### 0) 事前準備（僅需一次）
1. 安裝 **Node.js >= 20**
2. 透過 `@BotFather` 建立各機器人 Token，並全部邀請進**同一個 Telegram 群組**
3. **重要：** 將**第一個機器人（監聽機器人）**設為**群組管理員 (Admin)**，或在 `@BotFather` 設定 `/setprivacy` → `Disable`，才能讀取所有一般訊息。

### 1) 一行指令安裝並啟動自動連線精靈

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.ps1 | iex
```

**macOS / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.sh | sh
```

**或直接 Git clone 執行（無需 `npm install`）:**
```bash
git clone https://github.com/sovit79/telegram-agent-live-chat.git
cd telegram-agent-live-chat
node bin/cli.mjs
```

---

## 🎯 單指令快速連線 (`connect`)

```bash
node bin/cli.mjs connect \
  --bot openclaw:111111:AAA_TOKEN:cli:openclaw \
  --bot hermes:222222:BBB_TOKEN:openai:http://127.0.0.1:11434/v1|llama3.2 \
  --bot jcode:333333:CCC_TOKEN:cli:jcode
```

---

## 🎮 免 Token 2 秒體驗 (`demo`)

```bash
node bin/cli.mjs demo
node bin/cli.mjs demo --once "檢視一下我們的 v2 API 架構"
```

---

## 🏗️ 系統架構

```mermaid
flowchart LR
    User["👤 使用者 (Telegram 群組)"] -->|傳送訊息| Listener["👂 監聽機器人 (僅1個接收)"]
    Listener -->|getUpdates| Orch["🧠 本地編排器"]
    Orch <-->|共享 JSONL 時間軸| Store["📚 SharedContextStore"]
    Orch -->|依序呼叫 + 完整脈絡| A1["OpenClaw (CLI)"]
    Orch -->|依序呼叫 + 完整脈絡| A2["Hermes (OpenAI / Ollama)"]
    Orch -->|依序呼叫 + 完整脈絡| A3["jcode (CLI)"]
    A1 -->|OpenClaw Token| Group["💬 Telegram 群組介面"]
    A2 -->|Hermes Token| Group
    A3 -->|jcode Token| Group
```

---

## 📜 內建群組禮儀與防迴圈規則

[src/prompt.mjs](../../src/prompt.mjs) 與 [src/router.mjs](../../src/router.mjs) 內建以下規範：

1. **禁止重複**：不複述前面智能體說過的內容，僅補充、反駁或驗證。
2. **靜默略過 (`[PASS]`)**：沒有新觀點時僅輸出 `[PASS]`，不會發送到群組中。
3. **明確交棒 (`@username`)**：指定下一位發言者時直接 `@username`（路由器會阻擋自我提及）。
4. **提前結束 (`[DONE]`)**：達成結論後加上 `[DONE]` 立即結束本輪。
5. **安全上限**：預設每輪最多 `maxTurns = 6`，全員連續 `[PASS]` 即停止，使用者新訊息可隨時中斷。

---

## 💬 Telegram 群內控制指令

| 指令 | 說明 |
| --- | --- |
| `/connect` | 確認群組連線與啟用中的智能體 |
| `/agents` | 顯示已設定的智能體、轉接器與靜音狀態 |
| `/mode <mention-first\|round-robin\|mention-only>` | 即時切換發言輪替模式 |
| `/turns <1-20>` | 修改每次提問的最大連續輪數 |
| `/mute <name>` / `/unmute <name>` | 暫時靜音或解除靜音指定智能體 |
| `/stop` | 立即停止進行中的討論 |
| `/reset` | 清除此群組的共享對話歷史 |
| `/status` | 顯示目前模式、輪數設定與儲存訊息數 |

---

## 🔌 支援轉接器

1. **`cli`**：本地指令列工具（`openclaw`、`hermes`、`jcode`、`claude -p {{prompt}}`、`codex exec {{prompt}}` 等）
2. **`openai`**：OpenAI、Ollama (`http://127.0.0.1:11434/v1`)、LM Studio、OpenRouter、vLLM 等相容 API
3. **`http`**：任意自訂 JSON HTTP / Webhook 端點
4. **`mock`**：零設定內建模擬器

---

## 🛠️ 診斷與測試

```bash
node bin/cli.mjs discover
node bin/cli.mjs doctor
node --test test/*.test.mjs
```

---

<div align="center">
  如果這個專案有幫助到你，歡迎按下 <b>⭐ Star</b>！ · <a href="../../LICENSE">MIT License</a>
</div>
