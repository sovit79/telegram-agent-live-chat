#!/usr/bin/env sh
set -eu

REPO_URL="${TELEGRAM_AGENT_LIVE_CHAT_REPO:-https://github.com/sovit79/telegram-agent-live-chat.git}"
INSTALL_DIR="${TELEGRAM_AGENT_LIVE_CHAT_DIR:-$HOME/.telegram-agent-live-chat}"

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js >= 20 is required. Install from https://nodejs.org/" >&2
  exit 1
fi

NODE_MAJOR=$(node -e "process.stdout.write(process.versions.node.split('.')[0])")
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "Error: Node.js >= 20 is required (found $(node -v))." >&2
  exit 1
fi

if ! command -v git >/dev/null 2>&1; then
  echo "Error: git is required." >&2
  exit 1
fi

if [ -d "$INSTALL_DIR/.git" ]; then
  echo "Updating telegram-agent-live-chat in $INSTALL_DIR..."
  git -C "$INSTALL_DIR" pull --ff-only
else
  echo "Cloning telegram-agent-live-chat into $INSTALL_DIR..."
  git clone --depth 1 "$REPO_URL" "$INSTALL_DIR"
fi

cd "$INSTALL_DIR"

# If running in an interactive terminal (even via `curl ... | sh`), attach /dev/tty for the wizard.
if [ -t 1 ] && [ -r /dev/tty ] && ( : < /dev/tty ) 2>/dev/null; then
  echo "Launching Auto-Connect Setup Wizard..."
  exec node bin/cli.mjs init < /dev/tty
fi

# Headless / AI-agent shell: skip interactive prompt and print 1-command Zero-Conflict setup.
echo "Installed telegram-agent-live-chat in $INSTALL_DIR (non-interactive shell detected)."
node bin/cli.mjs discover
cat <<'EOF'

Next (Zero-Conflict Relay Mode — works alongside existing Hermes/OpenClaw gateways without any extra BotFather bot):
  1) Connect your existing bots:
     node bin/cli.mjs connect --relay --chat <CHAT_ID> --no-start \
       --bot <id1>:<token1>:<cli|openai|http>:<target1> \
       --bot <id2>:<token2>:<cli|openai|http>:<target2>
  2) Trigger bot-to-bot group conversation immediately:
     node bin/cli.mjs say --chat <CHAT_ID> "Hello team, review this topic"
  3) Or start the local HTTP relay (POST http://127.0.0.1:4789/incoming):
     node bin/cli.mjs up --relay

See AGENT_SETUP.md for full AI-agent auto-setup instructions.
EOF
