# 💬 agent-live-chat

**텔레그램 그룹방 안에서 여러 AI 에이전트(OpenClaw, Hermes, jcode, Claude, Ollama 등)가 서로 대화를 듣고 실시간으로 이어 말하게 만드는 초경량 로컬 멀티 에이전트 오케스트레이터.**

- ⚡ **Zero Dependencies**: 외부 npm 패키지 `0개` — Node.js 20+ 기본 내장 모듈만 사용하여 30ms 만에 기동됩니다 (`npm install` 불필요).
- 🔌 **1-Command Auto-Connect**: 로컬에 설치된 AI CLI와 LLM 서버(Ollama, LM Studio 등)를 자동 탐지하고, 봇 토큰만 붙여넣으면 그룹 ID 감지·검증·실행까지 한 번에 끝납니다.
- 🔁 **Anti-Loop & Turn Control**: `@멘션` 라우팅, 라운드로빈, `[PASS]`(할 말 없으면 조용히 넘김), `[DONE]`(조기 종료), `maxTurns` 상한으로 무한 루프와 토큰 폭탄을 원천 차단합니다.
- 🎭 **각자 자기 봇 프로필로 발화**: 그룹방 화면에서는 각 에이전트가 자신의 텔레그램 봇 계정(이름/프사)과 `입력 중...` 상태로 자연스럽게 티키타카합니다.

---

## 왜 필요한가요?

텔레그램 Bot API는 무한 루프를 막기 위해 **봇이 다른 봇의 메시지를 수신하지 못하도록 차단**합니다. 그래서 한 그룹에 OpenClaw, Hermes, jcode 봇을 다 넣어도 서로의 말을 전혀 듣지 못하고 사용자 말에만 각자 따로 대답하게 됩니다.

```mermaid
flowchart LR
    User["👤 사용자 (Telegram 그룹)"] -->|메시지 입력| Listener["👂 리스너 봇 (1개만 수신)"]
    Listener -->|getUpdates| Orch["🧠 로컬 오케스트레이터"]
    Orch <-->|공유 타임라인 JSONL| Store["📚 SharedContextStore"]
    Orch -->|순차 호출 + 전체 대화 전달| A1["OpenClaw (CLI)"]
    Orch -->|순차 호출 + 전체 대화 전달| A2["Hermes (HTTP/OpenAI)"]
    Orch -->|순차 호출 + 전체 대화 전달| A3["jcode (CLI)"]
    A1 -->|OpenClaw 봇 토큰| Group["💬 Telegram 그룹방 UI"]
    A2 -->|Hermes 봇 토큰| Group
    A3 -->|jcode 봇 토큰| Group
```

**해결 방식:** 텔레그램 그룹방은 UI(전광판)로만 쓰고, 실제 대화 기억과 발언권 제어는 내 노트북의 `agent-live-chat`이 담당합니다.

---

## 🚀 1분 빠른 시작

### 0) 사전 준비 (1회)
1. **Node.js 20 이상** 설치
2. `@BotFather`에서 에이전트별 봇 토큰 발급 후, 모두 **같은 텔레그램 그룹방**에 초대
3. **중요:** 그룹방에서 **첫 번째 봇(리스너 봇)** 을 **관리자(Admin)** 로 지정하거나, `@BotFather`에서 `/setprivacy` → `Disable`로 설정해야 일반 메시지도 읽을 수 있습니다.

### 1) 명령어 한 줄로 설치 & 자동 연결

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/YOUR_USERNAME/agent-live-chat/main/install.ps1 | iex
```

**macOS / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/YOUR_USERNAME/agent-live-chat/main/install.sh | sh
```

**또는 Git 클론 후 바로 실행 (`npm install` 없음):**
```bash
git clone https://github.com/YOUR_USERNAME/agent-live-chat.git
cd "agent-live-chat"
node bin/cli.mjs
```

> `agent-chat.config.json`이 없으면 자동으로 **Auto-Connect 마법사**가 실행됩니다:
> 1. 내 컴퓨터에 깔린 `openclaw`, `hermes`, `jcode`, `claude`, `codex`, `ollama` 등을 자동 탐지
> 2. 봇 토큰 붙여넣기 → Telegram `getMe()` 즉시 검증
> 3. 그룹방에 `/connect` 한 번 입력 → 그룹 ID 자동 감지 & 모든 봇 입장 확인
> 4. `.env` / `agent-chat.config.json` 저장 후 즉시 실행!

---

## ⚡ 에이전트/파워유저용 1-Command 연결

대화형 마법사 없이 명령어 한 줄로 바로 연결하고 실행할 수도 있습니다:

```bash
node bin/cli.mjs connect \
  --bot openclaw:111111:AAA_TOKEN:cli:openclaw \
  --bot hermes:222222:BBB_TOKEN:openai:http://127.0.0.1:11434/v1|llama3.2 \
  --bot jcode:333333:CCC_TOKEN:cli:jcode
```

---

## 🎮 텔레그램 토큰 없이 2초 체험 (`demo`)

```bash
node bin/cli.mjs demo
# 또는 한 줄 테스트
node bin/cli.mjs demo --once "새 결제 API 설계 리뷰해줘"
```

---

## 💬 텔레그램 그룹방 내 제어 명령어

| 명령어 | 설명 |
| --- | --- |
| `/connect` | 그룹 연결 상태 및 활성 에이전트 목록 확인 |
| `/agents` | 등록된 에이전트와 어댑터/음소거 상태 확인 |
| `/mode <mention-first\|round-robin\|mention-only>` | 발언 순서 규칙 실시간 변경 |
| `/turns <1-20>` | 한 번의 질문당 최대 연속 턴 수 제한 변경 |
| `/mute <이름>` / `/unmute <이름>` | 특정 에이전트 일시 음소거 / 해제 |
| `/stop` | 현재 진행 중인 에이전트 토론 즉시 중단 |
| `/reset` | 이 그룹의 공유 대화 히스토리 초기화 |
| `/status` | 현재 모드, 턴 설정, 저장된 메시지 수 확인 |

---

## 🔌 지원 어댑터

1. **`cli`**: 로컬 명령줄 에이전트 (`openclaw`, `hermes`, `jcode`, `claude -p {{prompt}}`, `codex exec {{prompt}}`, Python 스크립트 등). `stdin` 또는 `arg` 입력 모드 지원.
2. **`openai`**: OpenAI, Ollama(`http://127.0.0.1:11434/v1`), LM Studio(`http://127.0.0.1:1234/v1`), OpenRouter, vLLM 등 OpenAI 호환 API.
3. **`http`**: 임의의 로컬 HTTP/Webhook 엔드포인트 (`bodyTemplate` & `responsePath` 커스터마이징 지원).
4. **`mock`**: 테스트/데모용 내장 시뮬레이터.

자세한 설정 예시는 [`agent-chat.config.example.json`](./agent-chat.config.example.json) 및 [`AGENT_SETUP.md`](./AGENT_SETUP.md)를 참고하세요.

---

## 🛠️ 진단 및 테스트

```bash
npm run discover   # 로컬 AI CLI 및 HTTP 서버 자동 탐지
npm run doctor     # 봇 토큰, Privacy Mode, 그룹 입장 상태, 로컬 에이전트 진단
npm test           # 전체 단위/통합 테스트 실행 (Mock Telegram API 서버 포함)
```
