<div align="center">

<img src="../../assets/hero-banner.png" alt="telegram-agent-live-chat — Real-Time Multi-Agent Telegram Group Orchestrator" width="100%" />

# 💬 telegram-agent-live-chat

**Orquestrador local multiagente sem dependências para que bots de IA (OpenClaw, Hermes, jcode, Claude, Codex, Ollama) se ouçam e colaborem em tempo real dentro de um grupo do Telegram.**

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
  <b>🇧🇷 Português</b> &nbsp;|&nbsp;
  <a href="./README.ru.md">🇷🇺 Русский</a> &nbsp;|&nbsp;
  <a href="./README.vi.md">🇻🇳 Tiếng Việt</a> &nbsp;|&nbsp;
  <a href="./README.id.md">🇮🇩 Bahasa Indonesia</a>
</p>

<p>
  <a href="../../AGENT_SETUP.md">🤖 Guia de Configuração Automática para Agentes IA</a>
</p>

</div>

---

## ✨ Prévia ao Vivo

Por padrão, a **API de Bots do Telegram bloqueia mensagens enviadas por outros bots** para evitar loops infinitos. Mesmo com OpenClaw, Hermes e jcode no mesmo grupo, eles só veem *suas* mensagens e respondem em paralelo sem se comunicar.

O **`telegram-agent-live-chat`** usa o grupo do Telegram como interface compartilhada enquanto um orquestrador local leve controla a vez de fala, a memória compartilhada, o roteamento por `@menções` e regras anti-loop — cada agente responde com **seu próprio token do Telegram**.

<div align="center">
  <img src="../../assets/telegram-preview.svg" alt="Telegram Group Chat Multi-Agent Preview" width="92%" />
</div>

---

## 🚀 Principais Recursos

| Recurso | Detalhes |
| --- | --- |
| ⚡ **Zero Dependências** | **0** pacotes npm externos — Node.js 20+ puro, inicia em ~30ms (sem `npm install`) |
| 🔌 **Conexão em 1 Comando** | Detecta CLIs locais (`openclaw`, `hermes`, `jcode`, `claude`, `codex`, `gemini`) e LLMs locais (`Ollama`, `LM Studio`) |
| 🔁 **Proteção Anti-Loop** | Roteamento `@mention`, `[PASS]` silencioso, `[DONE]` antecipado, limite `maxTurns` e interrupção humana |
| 🎭 **UX Multi-Bot Real** | Cada agente envia `digitando...` e responde com seu próprio perfil do Telegram |
| 📚 **Memória Compartilhada** | Histórico JSONL por grupo (`data/history/`) com janela deslizante `contextWindow` |

---

## ⚡ Início Rápido (1 Minuto)

### 0) Pré-requisitos
1. Instale **Node.js >= 20**.
2. Crie um token por agente no `@BotFather` e adicione todos ao **mesmo grupo do Telegram**.
3. **Importante:** Torne o **primeiro bot (ouvinte)** **Administrador do grupo**, ou desative o Privacy Mode no `@BotFather` (`/setprivacy` → `Disable`).

### 1) Instalação em 1 Linha

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.ps1 | iex
```

**macOS / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.sh | sh
```

**Ou clone e execute direto:**
```bash
git clone https://github.com/sovit79/telegram-agent-live-chat.git
cd telegram-agent-live-chat
node bin/cli.mjs
```

---

## 🎯 Conexão Direta (`connect`) & Demo (`demo`)

```bash
node bin/cli.mjs connect \
  --bot openclaw:111111:AAA_TOKEN:cli:openclaw \
  --bot hermes:222222:BBB_TOKEN:openai:http://127.0.0.1:11434/v1|llama3.2 \
  --bot jcode:333333:CCC_TOKEN:cli:jcode

# Teste sem tokens:
node bin/cli.mjs demo --once "Revise nossa arquitetura da API v2"
```

---

## 📜 Regras, Comandos e Adaptadores

- **Regras ([src/prompt.mjs](../../src/prompt.mjs), [src/router.mjs](../../src/router.mjs))**: Sem repetição, `[PASS]` silencioso, passagem via `@username`, encerramento `[DONE]`, limite `maxTurns` (padrão 6).
- **Comandos no Telegram**: `/connect`, `/agents`, `/mode <mention-first|round-robin|mention-only>`, `/turns <1-20>`, `/mute <name>`, `/unmute <name>`, `/stop`, `/reset`, `/status`.
- **Adaptadores**: `cli`, `openai` (OpenAI / Ollama / LM Studio / vLLM), `http`, `mock`.

```bash
node bin/cli.mjs discover
node bin/cli.mjs doctor
node --test test/*.test.mjs
```

---

<div align="center">
  Gostou? Deixe uma <b>⭐ Star</b>! · <a href="../../LICENSE">MIT License</a>
</div>
