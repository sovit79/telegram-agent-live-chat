$ErrorActionPreference = "Stop"

$RepoUrl = if ($env:TELEGRAM_AGENT_LIVE_CHAT_REPO) { $env:TELEGRAM_AGENT_LIVE_CHAT_REPO } else { "https://github.com/sovit79/telegram-agent-live-chat.git" }
$InstallDir = if ($env:TELEGRAM_AGENT_LIVE_CHAT_DIR) { $env:TELEGRAM_AGENT_LIVE_CHAT_DIR } else { Join-Path $HOME ".telegram-agent-live-chat" }

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Error "Node.js >= 20 is required. Install from https://nodejs.org/"
  exit 1
}

$nodeMajor = [int](node -e "process.stdout.write(process.versions.node.split('.')[0])")
if ($nodeMajor -lt 20) {
  Write-Error "Node.js >= 20 is required (found $(node -v))."
  exit 1
}

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Error "git is required."
  exit 1
}

if (Test-Path (Join-Path $InstallDir ".git")) {
  Write-Host "Updating telegram-agent-live-chat in $InstallDir..."
  git -C $InstallDir pull --ff-only
} else {
  Write-Host "Cloning telegram-agent-live-chat into $InstallDir..."
  git clone --depth 1 $RepoUrl $InstallDir
}

Set-Location $InstallDir

if ([Environment]::UserInteractive -and -not [Console]::IsInputRedirected) {
  Write-Host "Launching Auto-Connect Setup Wizard..."
  node bin/cli.mjs init
} else {
  Write-Host "Installed telegram-agent-live-chat in $InstallDir (non-interactive shell detected)."
  node bin/cli.mjs discover
  Write-Host "`nNext (Zero-Conflict Relay Mode — works alongside existing gateways without extra BotFather tokens):"
  Write-Host "  node bin/cli.mjs connect --relay --chat <CHAT_ID> --no-start --bot <id>:<token>:<type>:<target>"
  Write-Host "  node bin/cli.mjs say --chat <CHAT_ID> `"Your prompt`""
  Write-Host "See AGENT_SETUP.md for details."
}
