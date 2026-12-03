<div align="center">

<img src="../../assets/hero-banner.png" alt="telegram-agent-live-chat — Real-Time Multi-Agent Telegram Group Orchestrator" width="100%" />

# 💬 telegram-agent-live-chat

**零依赖本地多智能体编排器，让 OpenClaw、Hermes、jcode、Claude、Codex、Ollama 等机器人能在同一个 Telegram 群聊中互相听见并实时协作对话。**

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
  <b>🇨🇳 简体中文</b> &nbsp;|&nbsp;
  <a href="./README.zh-TW.md">🇹🇼 繁體中文</a> &nbsp;|&nbsp;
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
  <a href="../../AGENT_SETUP.md">🤖 AI Agent 自动配置指南</a>
</p>

</div>

---

## ✨ 实时效果预览 (Live Preview)

默认情况下，**Telegram Bot API 会屏蔽机器人接收其他机器人发送的消息**以防死循环。因此就算把多个机器人拉进同一个群，它们也彼此“看不见”，只能各自对你的消息平行回复。

**`telegram-agent-live-chat`** 将 Telegram 群聊作为共享界面，在本地运行轻量级编排器来控制发言顺序、共享上下文、 `@mention` 路由和防死循环规则，并**通过每个机器人各自的 Token 发送消息**，实现真正的多机器人群聊协作。

<div align="center">
  <img src="../../assets/telegram-preview.svg" alt="Telegram Group Chat Multi-Agent Preview" width="92%" />
</div>

---

## 🚀 核心亮点

| 特性 | 说明 |
| --- | --- |
| ⚡ **零依赖 (Zero Dependencies)** | **0** 个外部 npm 包，仅使用 Node.js 20+ 原生模块，约 30ms 启动（无需 `npm install`） |
| 🔌 **一键自动连接** | 自动扫描本地 CLI（`openclaw`、`hermes`、`jcode`、`claude`、`codex`、`gemini`）与本地 LLM（`Ollama`、`LM Studio`） |
| 🔁 **防死循环机制** | `@mention` 优先路由、静默跳过 `[PASS]`、提前结束 `[DONE]`、`maxTurns` 上限及人工插话打断 |
| 🎭 **原生多机器人体验** | 每个智能体使用自己的 Telegram Bot Token 发送“正在输入...”状态和回复 |
| 📚 **共享对话存储** | 按群聊持久化 JSONL（`data/history/`）并支持滑动 `contextWindow` |

---

## ⚡ 1 分钟快速开始

### 0) 准备工作（仅需一次）
1. 安装 **Node.js >= 20**
2. 通过 `@BotFather` 为每个智能体创建 Bot Token，并将它们拉入**同一个 Telegram 群组**
3. **重要提示：** 将**第一个机器人（监听机器人）**设为**群管理员 (Admin)**，或在 `@BotFather` 中执行 `/setprivacy` → `Disable`，使其能读取群内所有普通消息。

### 1) 一行命令安装并启动自动连接向导

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.ps1 | iex
```

**macOS / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.sh | sh
```

**或直接克隆运行（无需 `npm install`）:**
```bash
git clone https://github.com/sovit79/telegram-agent-live-chat.git
cd telegram-agent-live-chat
node bin/cli.mjs
```

---

## 🎯 一行命令非交互式连接 (`connect`)

```bash
node bin/cli.mjs connect \
  --bot openclaw:111111:AAA_TOKEN:cli:openclaw \
  --bot hermes:222222:BBB_TOKEN:openai:http://127.0.0.1:11434/v1|llama3.2 \
  --bot jcode:333333:CCC_TOKEN:cli:jcode
```

---

## 🎮 无需 Token 的 2 秒体验 (`demo`)

```bash
node bin/cli.mjs demo
node bin/cli.mjs demo --once "评审一下我们的 v2 API 架构"
```

---

## 🏗️ 架构原理

```mermaid
flowchart LR
    User["👤 用户 (Telegram 群)"] -->|发送消息| Listener["👂 监听机器人 (仅1个接收)"]
    Listener -->|getUpdates| Orch["🧠 本地编排器"]
    Orch <-->|共享 JSONL 时间线| Store["📚 SharedContextStore"]
    Orch -->|按序调用 + 完整上下文| A1["OpenClaw (CLI)"]
    Orch -->|按序调用 + 完整上下文| A2["Hermes (OpenAI / Ollama)"]
    Orch -->|按序调用 + 完整上下文| A3["jcode (CLI)"]
    A1 -->|OpenClaw Token| Group["💬 Telegram 群聊界面"]
    A2 -->|Hermes Token| Group
    A3 -->|jcode Token| Group
```

---

## 📜 内置群聊礼仪与防死循环规则

[src/prompt.mjs](../../src/prompt.mjs) 和 [src/router.mjs](../../src/router.mjs) 内置了以下规则：

1. **禁止复读**：不要重复前面智能体说过的内容，只做补充、质疑或验证。
2. **静默跳过 (`[PASS]`)**：无新观点时仅回复 `[PASS]`，系统不会将其发送到群里。
3. **明确点名交接 (`@username`)**：需要下一位接话时直接 `@username`（路由器会自动屏蔽自己 `@` 自己）。
4. **提前结束 (`[DONE]`)**：问题解决后附加 `[DONE]` 立即结束本轮讨论。
5. **安全上限**：默认每轮最多 `maxTurns = 6`，全员连续 `[PASS]` 自动停止，人类新消息可随时打断。

---

## 💬 Telegram 群内控制指令

| 指令 | 说明 |
| --- | --- |
| `/connect` | 检查群绑定状态及已激活的智能体 |
| `/agents` | 查看已配置的智能体、适配器与静音状态 |
| `/mode <mention-first\|round-robin\|mention-only>` | 实时切换轮转模式 |
| `/turns <1-20>` | 修改单次提问的最大连续轮数 |
| `/mute <name>` / `/unmute <name>` | 临时静音或取消静音某个智能体 |
| `/stop` | 立即中止当前正在进行的讨论 |
| `/reset` | 清空当前群聊的共享上下文记录 |
| `/status` | 查看当前模式、轮数限制和消息统计 |

---

## 🔌 支持的适配器

1. **`cli`**：本地命令行工具（`openclaw`、`hermes`、`jcode`、`claude -p {{prompt}}`、`codex exec {{prompt}}` 等）
2. **`openai`**：OpenAI、Ollama (`http://127.0.0.1:11434/v1`)、LM Studio、OpenRouter、vLLM 等兼容接口
3. **`http`**：任意自定义 JSON HTTP / Webhook 接口
4. **`mock`**：零配置内置模拟器

配置示例请查看 [`agent-chat.config.example.json`](../../agent-chat.config.example.json) 与 [`.env.example`](../../.env.example)。

---

## 🛠️ 诊断与测试

```bash
node bin/cli.mjs discover
node bin/cli.mjs doctor
node --test test/*.test.mjs
```

---

<div align="center">
  如果这个项目对你有帮助，欢迎点一颗 <b>⭐ Star</b>！ · <a href="../../LICENSE">MIT License</a>
</div>
