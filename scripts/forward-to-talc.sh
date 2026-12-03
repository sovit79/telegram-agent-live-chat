#!/usr/bin/env sh
# Forward a Telegram group message to the local TALC HTTP relay (127.0.0.1:4789).
# Usage: ./scripts/forward-to-talc.sh <chat_id> <speaker_name> <message_text>
set -eu

CHAT_ID="${1:?Usage: $0 <chat_id> <speaker> <message>}"
FROM="${2:-User}"
shift 2 || true
TEXT="$*"
TALC_URL="${TALC_URL:-http://127.0.0.1:4789/incoming}"

node -e '
const [url, chatId, from, text] = process.argv.slice(1);
fetch(url, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ chatId, from, text })
}).then(async (r) => {
  const out = await r.text();
  if (!r.ok) { console.error(out); process.exit(1); }
  console.log(out);
}).catch((e) => { console.error(e.message); process.exit(1); });
' "$TALC_URL" "$CHAT_ID" "$FROM" "$TEXT"
