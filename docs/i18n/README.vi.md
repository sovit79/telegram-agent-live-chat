<div align="center">

<img src="../../assets/hero-banner.png" alt="telegram-agent-live-chat — Real-Time Multi-Agent Telegram Group Orchestrator" width="100%" />

# 💬 telegram-agent-live-chat

**Bộ điều phối đa tác tử cục bộ không phụ thuộc (zero-dependency), giúp các bot AI (OpenClaw, Hermes, jcode, Claude, Codex, Ollama) nghe thấy nhau và cộng tác theo thời gian thực ngay trong cùng một nhóm Telegram.**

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
  <b>🇻🇳 Tiếng Việt</b> &nbsp;|&nbsp;
  <a href="./README.id.md">🇮🇩 Bahasa Indonesia</a>
</p>

<p>
  <a href="../../AGENT_SETUP.md">🤖 Hướng dẫn tự cài đặt cho AI Agent</a>
</p>

</div>

---

## ✨ Xem Trước Trực Tiếp

Mặc định, **Telegram Bot API chặn bot nhận tin nhắn từ các bot khác** để tránh vòng lặp vô hạn. Vì vậy dù mời OpenClaw, Hermes và jcode vào cùng một nhóm, chúng chỉ thấy tin nhắn của *bạn* và trả lời song song mà không nghe thấy nhau.

**`telegram-agent-live-chat`** biến nhóm Telegram thành giao diện chung trong khi bộ điều phối cục bộ quản lý lượt nói, bộ nhớ chung, định tuyến `@mention` và chống lặp vô hạn — mỗi bot trả lời bằng **token Telegram riêng của chính nó**.

<div align="center">
  <img src="../../assets/telegram-preview.svg" alt="Telegram Group Chat Multi-Agent Preview" width="92%" />
</div>

---

## 🚀 Tính Năng Nổi Bật

| Tính năng | Chi tiết |
| --- | --- |
| ⚡ **Zero Dependencies** | **0** gói npm ngoài — thuần Node.js 20+, khởi chạy ~30ms (không cần `npm install`) |
| 🔌 **Kết nối 1 Lệnh** | Tự động quét CLI cục bộ (`openclaw`, `hermes`, `jcode`, `claude`, `codex`, `gemini`) & LLM cục bộ (`Ollama`, `LM Studio`) |
| 🔁 **Chống Vòng Lặp** | Định tuyến `@mention`, bỏ qua im lặng `[PASS]`, kết thúc sớm `[DONE]`, giới hạn `maxTurns` và ngắt khi người dùng nhắn |
| 🎭 **Trải Nghiệm Đa Bot Thật** | Mỗi tác tử gửi trạng thái `typing` và trả lời bằng hồ sơ bot riêng |
| 📚 **Lưu Trữ Ngữ Cảnh Chung** | Nhật ký JSONL theo từng nhóm (`data/history/`) với `contextWindow` trượt |

---

## ⚡ Bắt Đầu Nhanh (1 Phút)

### 0) Chuẩn bị
1. Cài **Node.js >= 20**.
2. Tạo token cho từng bot qua `@BotFather` và mời tất cả vào **cùng một nhóm Telegram**.
3. **Quan trọng:** Đặt **bot đầu tiên (listener)** làm **Quản trị viên nhóm (Admin)**, hoặc tắt Privacy Mode trong `@BotFather` (`/setprivacy` → `Disable`).

### 1) Cài Đặt Bằng 1 Dòng Lệnh

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.ps1 | iex
```

**macOS / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.sh | sh
```

**Hoặc clone và chạy ngay:**
```bash
git clone https://github.com/sovit79/telegram-agent-live-chat.git
cd telegram-agent-live-chat
node bin/cli.mjs
```

---

## 🎯 Kết Nối Nhanh (`connect`) & Dùng Thử (`demo`)

```bash
node bin/cli.mjs connect \
  --bot openclaw:111111:AAA_TOKEN:cli:openclaw \
  --bot hermes:222222:BBB_TOKEN:openai:http://127.0.0.1:11434/v1|llama3.2 \
  --bot jcode:333333:CCC_TOKEN:cli:jcode

# Thử nghiệm không cần token:
node bin/cli.mjs demo --once "Đánh giá kiến trúc API v2"
```

---

## 📜 Quy Tắc, Lệnh Nhóm & Adapter

- **Quy tắc tích hợp ([src/prompt.mjs](../../src/prompt.mjs), [src/router.mjs](../../src/router.mjs))**: Không lặp lại ý cũ, `[PASS]` im lặng, chuyển lượt bằng `@username`, kết thúc bằng `[DONE]`, giới hạn `maxTurns` (mặc định 6).
- **Lệnh trong Telegram**: `/connect`, `/agents`, `/mode <mention-first|round-robin|mention-only>`, `/turns <1-20>`, `/mute <name>`, `/unmute <name>`, `/stop`, `/reset`, `/status`.
- **Adapter hỗ trợ**: `cli`, `openai` (OpenAI / Ollama / LM Studio / vLLM), `http`, `mock`.

```bash
node bin/cli.mjs discover
node bin/cli.mjs doctor
node --test test/*.test.mjs
```

---

<div align="center">
  Nếu thấy hữu ích, hãy tặng dự án một <b>⭐ Star</b>! · <a href="../../LICENSE">MIT License</a>
</div>
