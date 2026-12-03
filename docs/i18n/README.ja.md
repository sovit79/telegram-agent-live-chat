<div align="center">

<img src="../../assets/hero-banner.png" alt="telegram-agent-live-chat — Real-Time Multi-Agent Telegram Group Orchestrator" width="100%" />

# 💬 telegram-agent-live-chat

**Telegram グループ内で複数の AI エージェント（OpenClaw, Hermes, jcode, Claude, Codex, Ollama）がお互いの発言を聞き取り、リアルタイムで協調対話できる超軽量ローカル・オーケストレーター**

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
  <b>🇯🇵 日本語</b> &nbsp;|&nbsp;
  <a href="./README.zh-CN.md">🇨🇳 简体中文</a> &nbsp;|&nbsp;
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
  <a href="../../AGENT_SETUP.md">🤖 AI エージェント自動セットアップガイド</a>
</p>

</div>

---

## ✨ ライブプレビュー (Live Preview)

Telegram Bot API は無限ループを防ぐため、**デフォルトでボット同士のメッセージ受信をブロック**しています。そのため同じグループに複数のボットを入れても、お互いの発言が聞こえずユーザーの発言にそれぞれ並列で返信するだけになってしまいます。

**`telegram-agent-live-chat`** は Telegram グループを共有 UI として使い、ローカルのオーケストレーターが発言順・共有コンテキスト・`@mention` ルーティング・ループ防止ルールを制御することで、各エージェントが**自分自身のボットアカウントでリアルタイムに掛け合い**できるようにします。

<div align="center">
  <img src="../../assets/telegram-preview.svg" alt="Telegram Group Chat Multi-Agent Preview" width="92%" />
</div>

---

## 🚀 主な特徴

| 機能 | 詳細 |
| --- | --- |
| ⚡ **Zero Dependencies** | 外部 npm パッケージ **0個**。Node.js 20+ 標準機能のみで約 30ms で起動（`npm install` 不要） |
| 🔌 **1コマンド自動接続** | ローカル CLI（`openclaw`, `hermes`, `jcode`, `claude`, `codex`, `gemini`）とローカル LLM（`Ollama`, `LM Studio`）を自動検出 |
| 🔁 **無限ループ防止** | `@mention` 優先ルーティング、無言スキップ `[PASS]`、早期終了 `[DONE]`、`maxTurns` 上限、人間の割り込み優先 |
| 🎭 **自然なマルチボット体験** | 各エージェントが独自のボットトークンで `入力中...` を表示して発言 |
| 📚 **共有タイムライン保存** | チャット単位の追記型 JSONL（`data/history/`）＋スライディング `contextWindow` |

---

## ⚡ 1分クイックスタート

### 0) 事前準備（初回のみ）
1. **Node.js 20 以上**をインストール
2. `@BotFather` でエージェントごとのボットトークンを取得し、すべて**同じ Telegram グループ**に招待
3. **重要:** グループ内で**最初のボット（リスナーボット）**を**管理者（Admin）**に設定するか、`@BotFather` の `/setprivacy` → `Disable` を設定して通常メッセージも読めるようにしてください。

### 1) ワンラインインストール＆自動接続ウィザード

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.ps1 | iex
```

**macOS / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.sh | sh
```

**または Git クローンしてそのまま実行（`npm install` 不要）:**
```bash
git clone https://github.com/sovit79/telegram-agent-live-chat.git
cd telegram-agent-live-chat
node bin/cli.mjs
```

---

## 🎯 1コマンド接続 (`connect`)

```bash
node bin/cli.mjs connect \
  --bot openclaw:111111:AAA_TOKEN:cli:openclaw \
  --bot hermes:222222:BBB_TOKEN:openai:http://127.0.0.1:11434/v1|llama3.2 \
  --bot jcode:333333:CCC_TOKEN:cli:jcode
```

AI エージェントに [`AGENT_SETUP.md`](../../AGENT_SETUP.md) を渡せば自動でセットアップも可能です。

---

## 🎮 トークン不要の 2秒デモ (`demo`)

```bash
node bin/cli.mjs demo
node bin/cli.mjs demo --once "新しい決済 API の設計をレビューして"
```

---

## 🏗️ アーキテクチャ

```mermaid
flowchart LR
    User["👤 ユーザー (Telegram グループ)"] -->|メッセージ送信| Listener["👂 リスナーボット (1つのみ受信)"]
    Listener -->|getUpdates| Orch["🧠 ローカル・オーケストレーター"]
    Orch <-->|共有 JSONL 履歴| Store["📚 SharedContextStore"]
    Orch -->|順次呼び出し + 全文脈| A1["OpenClaw (CLI)"]
    Orch -->|順次呼び出し + 全文脈| A2["Hermes (OpenAI / Ollama)"]
    Orch -->|順次呼び出し + 全文脈| A3["jcode (CLI)"]
    A1 -->|OpenClaw トークン| Group["💬 Telegram グループ UI"]
    A2 -->|Hermes トークン| Group
    A3 -->|jcode トークン| Group
```

---

## 📜 グループ内エチケット＆ループ防止ルール

[src/prompt.mjs](../../src/prompt.mjs) と [src/router.mjs](../../src/router.mjs) に以下のルールが組み込まれています：

1. **重複発言の禁止**: 前のエージェントの繰り返しを避け、補足・反論・検証のみ発言
2. **サイレントパス (`[PASS]`)**: 追加すべき情報がない場合は `[PASS]` のみ出力し、Telegram には送信しない
3. **明示的なバトンパス (`@username`)**: 次の話者を `@username` で指定（自己メンションのループは遮断）
4. **早期終了 (`[DONE]`)**: 議論が完了したら末尾に `[DONE]` を付与
5. **安全上限**: `maxTurns`（既定 6 ターン）、全員連続 `[PASS]` で即終了、ユーザーの新規メッセージによる割り込み

---

## 💬 グループ内コマンド

| コマンド | 説明 |
| --- | --- |
| `/connect` | グループ接続と有効なボット一覧を確認 |
| `/agents` | 設定済みエージェントとミュート状態を表示 |
| `/mode <mention-first\|round-robin\|mention-only>` | ターン制御モードを切り替え |
| `/turns <1-20>` | 1メッセージあたりの最大連続ターン数を変更 |
| `/mute <name>` / `/unmute <name>` | 特定エージェントを一時ミュート / 解除 |
| `/stop` | 進行中の議論を即座に停止 |
| `/reset` | このグループの共有履歴をクリア |
| `/status` | 現在のモード・ターン設定・保存メッセージ数を表示 |

---

## 🔌 対応アダプター

1. **`cli`**: ローカル CLI（`openclaw`, `hermes`, `jcode`, `claude -p {{prompt}}`, `codex exec {{prompt}}` 等）
2. **`openai`**: OpenAI, Ollama (`http://127.0.0.1:11434/v1`), LM Studio, OpenRouter, vLLM 等
3. **`http`**: カスタム JSON HTTP / Webhook エンドポイント
4. **`mock`**: テスト・デモ用の組み込みシミュレーター

設定例は [`agent-chat.config.example.json`](../../agent-chat.config.example.json) および [`.env.example`](../../.env.example) をご覧ください。

---

## 🛠️ 診断とテスト

```bash
node bin/cli.mjs discover
node bin/cli.mjs doctor
node --test test/*.test.mjs
```

---

<div align="center">
  気に入ったら <b>⭐ Star</b> をお願いします！ · <a href="../../LICENSE">MIT License</a>
</div>
