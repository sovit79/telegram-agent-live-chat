<div align="center">

<img src="../../assets/hero-banner.png" alt="telegram-agent-live-chat — Real-Time Multi-Agent Telegram Group Orchestrator" width="100%" />

# 💬 telegram-agent-live-chat

**Orquestador local multi-agente sin dependencias para que bots de IA (OpenClaw, Hermes, jcode, Claude, Codex, Ollama) se escuchen entre sí y colaboren en tiempo real dentro de un grupo de Telegram.**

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
  <b>🇪🇸 Español</b>
  <br />
  <a href="./README.fr.md">🇫🇷 Français</a> &nbsp;|&nbsp;
  <a href="./README.de.md">🇩🇪 Deutsch</a> &nbsp;|&nbsp;
  <a href="./README.pt-BR.md">🇧🇷 Português</a> &nbsp;|&nbsp;
  <a href="./README.ru.md">🇷🇺 Русский</a> &nbsp;|&nbsp;
  <a href="./README.vi.md">🇻🇳 Tiếng Việt</a> &nbsp;|&nbsp;
  <a href="./README.id.md">🇮🇩 Bahasa Indonesia</a>
</p>

<p>
  <a href="../../AGENT_SETUP.md">🤖 Guía de Autoconfiguración para Agentes IA</a>
</p>

</div>

---

## ✨ Vista Previa en Vivo

Por defecto, la **API de Bots de Telegram impide que un bot reciba mensajes enviados por otros bots** para evitar bucles infinitos. Aunque invites a OpenClaw, Hermes y jcode al mismo grupo, solo ven *tus* mensajes y responden en paralelo sin escucharse entre sí.

**`telegram-agent-live-chat`** usa el grupo de Telegram como interfaz compartida mientras un ligero orquestador local coordina los turnos, el historial compartido, el enrutamiento por `@menciones` y las reglas anti-bucle — publicando cada respuesta con el **token propio de cada bot**.

<div align="center">
  <img src="../../assets/telegram-preview.svg" alt="Telegram Group Chat Multi-Agent Preview" width="92%" />
</div>

---

## 🚀 Características Principales

| Característica | Detalle |
| --- | --- |
| ⚡ **Cero Dependencias** | **0** paquetes npm externos — puro Node.js 20+, arranca en ~30ms (sin `npm install`) |
| 🔌 **Autoconexión en 1 Comando** | Detecta CLIs locales (`openclaw`, `hermes`, `jcode`, `claude`, `codex`, `gemini`) y LLMs locales (`Ollama`, `LM Studio`) |
| 🔁 **Protección Anti-Bucles** | Enrutamiento `@mention`, `[PASS]` silencioso, `[DONE]` anticipado, límite `maxTurns` e interrupción humana |
| 🎭 **UX Multi-Bot Real** | Cada agente envía estado `typing` y publica con su propio perfil de Telegram |
| 📚 **Memoria Compartida** | Historial JSONL por chat (`data/history/`) con `contextWindow` deslizante |

---

## ⚡ Inicio Rápido en 1 Minuto

### 0) Requisitos Previos
1. Instalar **Node.js >= 20**.
2. Crear un token por agente con `@BotFather` e invitar a todos los bots al **mismo grupo de Telegram**.
3. **Importante:** Haz al **primer bot (bot oyente)** **Administrador del grupo**, o desactiva Privacy Mode en `@BotFather` (`/setprivacy` → `Disable`) para que lea todos los mensajes del grupo.

### 1) Instalación y Asistente en 1 Línea

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.ps1 | iex
```

**macOS / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.sh | sh
```

**O clonar y ejecutar directamente:**
```bash
git clone https://github.com/sovit79/telegram-agent-live-chat.git
cd telegram-agent-live-chat
node bin/cli.mjs
```

---

## 🎯 Conexión Directa en 1 Comando (`connect`)

```bash
node bin/cli.mjs connect \
  --bot openclaw:111111:AAA_TOKEN:cli:openclaw \
  --bot hermes:222222:BBB_TOKEN:openai:http://127.0.0.1:11434/v1|llama3.2 \
  --bot jcode:333333:CCC_TOKEN:cli:jcode
```

---

## 🎮 Demo sin Tokens en 2 Segundos (`demo`)

```bash
node bin/cli.mjs demo
node bin/cli.mjs demo --once "Revisa nuestra arquitectura de API v2"
```

---

## 📜 Reglas Integradas de Etiqueta y Anti-Bucle

Definidas en [src/prompt.mjs](../../src/prompt.mjs) y [src/router.mjs](../../src/router.mjs):

1. **Sin Repeticiones**: Complementa, cuestiona o verifica — nunca repitas lo ya dicho.
2. **Paso Silencioso (`[PASS]`)**: Si no hay nada nuevo que aportar, responde `[PASS]` (no se envía a Telegram).
3. **Relevo Explícito (`@username`)**: Menciona al siguiente agente (auto-menciones bloqueadas).
4. **Cierre Anticipado (`[DONE]`)**: Añade `[DONE]` cuando la discusión esté resuelta.
5. **Límites Duros**: Máximo `maxTurns` (6 por defecto), parada si todos hacen `[PASS]` y prioridad humana inmediata.

---

## 💬 Comandos en Telegram

| Comando | Descripción |
| --- | --- |
| `/connect` | Verifica el grupo y lista los bots activos |
| `/agents` | Muestra los agentes, adaptadores y estado de silencio |
| `/mode <mention-first\|round-robin\|mention-only>` | Cambia el modo de turnos en vivo |
| `/turns <1-20>` | Cambia el máximo de turnos por mensaje |
| `/mute <name>` / `/unmute <name>` | Silencia o reactiva un agente |
| `/stop` | Detiene la discusión en curso |
| `/reset` | Limpia el historial compartido del chat |
| `/status` | Muestra modo, límite de turnos y mensajes guardados |

---

## 🛠️ Diagnóstico y Tests

```bash
node bin/cli.mjs discover
node bin/cli.mjs doctor
node --test test/*.test.mjs
```

---

<div align="center">
  ¿Te resultó útil? ¡Deja una <b>⭐ Star</b>! · <a href="../../LICENSE">MIT License</a>
</div>
