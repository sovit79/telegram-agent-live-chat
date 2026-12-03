$ErrorActionPreference = "Stop"

$RepoUrl = if ($env:AGENT_LIVE_CHAT_REPO) { $env:AGENT_LIVE_CHAT_REPO } else { "https://github.com/YOUR_USERNAME/agent-live-chat.git" }
$InstallDir = if ($env:AGENT_LIVE_CHAT_DIR) { $env:AGENT_LIVE_CHAT_DIR } else { Join-Path $HOME ".agent-live-chat" }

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
  Write-Host "Updating agent-live-chat in $InstallDir..."
  git -C $InstallDir pull --ff-only
} else {
  Write-Host "Cloning agent-live-chat into $InstallDir..."
  git clone --depth 1 $RepoUrl $InstallDir
}

Write-Host "Launching Auto-Connect Setup Wizard..."
Set-Location $InstallDir
node bin/cli.mjs init
