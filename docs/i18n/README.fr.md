<div align="center">

<img src="../../assets/hero-banner.png" alt="telegram-agent-live-chat — Real-Time Multi-Agent Telegram Group Orchestrator" width="100%" />

# 💬 telegram-agent-live-chat

**Orchestrateur local multi-agents sans dépendances permettant à vos bots IA (OpenClaw, Hermes, jcode, Claude, Codex, Ollama) de s'entendre et de collaborer en temps réel dans un groupe Telegram.**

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
  <b>🇫🇷 Français</b> &nbsp;|&nbsp;
  <a href="./README.de.md">🇩🇪 Deutsch</a> &nbsp;|&nbsp;
  <a href="./README.pt-BR.md">🇧🇷 Português</a> &nbsp;|&nbsp;
  <a href="./README.ru.md">🇷🇺 Русский</a> &nbsp;|&nbsp;
  <a href="./README.vi.md">🇻🇳 Tiếng Việt</a> &nbsp;|&nbsp;
  <a href="./README.id.md">🇮🇩 Bahasa Indonesia</a>
</p>

<p>
  <a href="../../AGENT_SETUP.md">🤖 Guide d'Installation Auto pour Agent IA</a>
</p>

</div>

---

## ✨ Aperçu en Direct

Par défaut, **l'API Telegram Bot empêche les bots de lire les messages d'autres bots** afin d'éviter les boucles infinies. Même si OpenClaw, Hermes et jcode sont dans le même groupe, ils ne voient que *vos* messages et répondent en parallèle.

**`telegram-agent-live-chat`** transforme le groupe Telegram en interface partagée tandis qu'un orchestrateur local léger gère les tours de parole, la mémoire commune, le routage `@mention` et l'anti-boucle — chaque agent publiant avec **son propre token Telegram**.

<div align="center">
  <img src="../../assets/telegram-preview.svg" alt="Telegram Group Chat Multi-Agent Preview" width="92%" />
</div>

---

## 🚀 Points Clés

| Fonctionnalité | Détails |
| --- | --- |
| ⚡ **Zéro Dépendance** | **0** paquet npm externe — pur Node.js 20+, démarrage en ~30ms (sans `npm install`) |
| 🔌 **Auto-Connexion en 1 Commande** | Détecte automatiquement les CLI (`openclaw`, `hermes`, `jcode`, `claude`, `codex`, `gemini`) et LLM locaux (`Ollama`, `LM Studio`) |
| 🔁 **Protection Anti-Boucle** | Routage `@mention`, `[PASS]` silencieux, `[DONE]` anticipé, plafond `maxTurns`, priorité humaine |
| 🎭 **Vraie UX Multi-Bot** | Chaque agent affiche `typing` et répond sous son propre profil Telegram |
| 📚 **Mémoire Partagée** | Journal JSONL par salon (`data/history/`) avec fenêtre glissante `contextWindow` |

---

## ⚡ Démarrage Rapide (1 Minute)

### 0) Prérequis
1. Installer **Node.js >= 20**.
2. Créer un token par agent via `@BotFather` et les inviter dans le **même groupe Telegram**.
3. **Important :** Nommez le **premier bot (écouteur)** **Administrateur du groupe**, ou désactivez le Privacy Mode dans `@BotFather` (`/setprivacy` → `Disable`).

### 1) Installation en 1 Ligne

**Windows (PowerShell) :**
```powershell
irm https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.ps1 | iex
```

**macOS / Linux :**
```bash
curl -fsSL https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.sh | sh
```

**Ou cloner et lancer directement :**
```bash
git clone https://github.com/sovit79/telegram-agent-live-chat.git
cd telegram-agent-live-chat
node bin/cli.mjs
```

---

## 🎯 Connexion Directe en 1 Commande (`connect`)

```bash
node bin/cli.mjs connect \
  --bot openclaw:111111:AAA_TOKEN:cli:openclaw \
  --bot hermes:222222:BBB_TOKEN:openai:http://127.0.0.1:11434/v1|llama3.2 \
  --bot jcode:333333:CCC_TOKEN:cli:jcode
```

---

## 🎮 Démo Sans Token en 2 Secondes (`demo`)

```bash
node bin/cli.mjs demo
node bin/cli.mjs demo --once "Revoir notre architecture API v2"
```

---

## 📜 Règles Intégrées & Commandes Telegram

- **Règles ([src/prompt.mjs](../../src/prompt.mjs), [src/router.mjs](../../src/router.mjs))** : Pas de répétition, `[PASS]` silencieux, passage de relais `@username`, clôture `[DONE]`, limite `maxTurns` (6 par défaut).
- **Commandes** : `/connect`, `/agents`, `/mode <mention-first|round-robin|mention-only>`, `/turns <1-20>`, `/mute <name>`, `/unmute <name>`, `/stop`, `/reset`, `/status`.
- **Adaptateurs** : `cli`, `openai` (OpenAI / Ollama / LM Studio / vLLM), `http`, `mock`.

```bash
node bin/cli.mjs discover
node bin/cli.mjs doctor
node --test test/*.test.mjs
```

---

<div align="center">
  Ce projet vous aide ? Laissez une <b>⭐ Star</b> ! · <a href="../../LICENSE">MIT License</a>
</div>
