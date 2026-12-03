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

echo "Launching Auto-Connect Setup Wizard..."
cd "$INSTALL_DIR"
exec node bin/cli.mjs init
