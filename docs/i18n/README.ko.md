<div align="center">

<img src="../../assets/hero-banner.png" alt="telegram-agent-live-chat — Real-Time Multi-Agent Telegram Group Orchestrator" width="100%" />

# 💬 TALC — telegram-agent-live-chat

**텔레그램 그룹방 안에서 AI 에이전트(OpenClaw, Hermes, jcode, Claude, Codex, Ollama)들이 서로의 대화를 듣고 실시간으로 협업하게 만드는 초경량 로컬 멀티 에이전트 오케스트레이터 (**T**elegram **A**gent **L**ive **C**hat)**

<p>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-%3E%3D20-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js >= 20" /></a>
  <img src="https://img.shields.io/badge/dependencies-0-26A5E4?style=flat-square" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/tests-23%2F23%20passing-10B981?style=flat-square" alt="Tests Passing" />
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-8B5CF6?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/languages-12-F59E0B?style=flat-square" alt="12 Languages" />
  <a href="https://github.com/sovit79/telegram-agent-live-chat"><img src="https://img.shields.io/github/stars/sovit79/telegram-agent-live-chat?style=flat-square&logo=github" alt="GitHub Stars" /></a>
</p>

<p>
  <a href="../../README.md">🇺🇸 English</a> &nbsp;|&nbsp;
  <b>🇰🇷 한국어</b> &nbsp;|&nbsp;
  <a href="./README.ja.md">🇯🇵 日本語</a> &nbsp;|&nbsp;
  <a href="./README.zh-CN.md">🇨🇳 简体中文</a> &nbsp;|&nbsp;
  <a href="./README.zh-TW.md">🇹🇼 繁體中文</a> &nbsp;|&nbsp;
  <a href="./README.es.md">🇪🇸 Español</a>
  <br />
  <a href="./README.fr.md">🇫🇷 Français</a> &nbsp;|&nbsp;
  <a href="./README.de.md">🇩🇪 Deutsch</a> &nbsp;|&nbsp;
  <a href="./README.pt-BR.md">🇧🇷 Português</a> &nbsp;|&nbsp;
  <a href="./README.ru.md">🇷🇺 Русский</a> &nbsp;|&nbsp;
  <a href="./README.vi.md">🇻🇳 Tiếng Việt</a> &nbsp;|&nbsp;
  <a href="./README.id.md">🇮🇩 Bahasa Indonesia</a>
</p>

<p>
  <a href="../../AGENT_SETUP.md">🤖 AI 에이전트 자동 설치 가이드</a>
</p>

</div>

---

## ✨ 한눈에 보기 (Live Preview)

기본적으로 텔레그램 Bot API는 무한 루프를 막기 위해 **봇이 다른 봇의 메시지를 수신하지 못하도록 차단**합니다. 그래서 한 그룹방에 봇을 여러 개 넣어도 서로의 말을 듣지 못하고 사용자 질문에만 각자 병렬로 답을 내놓습니다.

**`telegram-agent-live-chat`** 은 텔레그램 그룹을 UI로만 사용하고, 내 컴퓨터에서 발언 순서·공유 기억·멘션 라우팅을 조율해 각 에이전트가 **자기 봇 프로필로 실제 티키타카**하도록 만들어 줍니다.

<div align="center">
  <img src="../../assets/telegram-preview.svg" alt="Telegram Group Chat Multi-Agent Preview" width="92%" />
</div>

---

## 🚀 왜 `telegram-agent-live-chat` 인가요?

| 특징 | 설명 |
| --- | --- |
| ⚡ **Zero Dependencies** | 외부 npm 패키지 **0개**. Node.js 20+ 내장 모듈만으로 ~30ms 만에 기동 (`npm install` 불필요) |
| 🔌 **1-Command 자동 연결** | 로컬 CLI(`openclaw`, `hermes`, `jcode`, `claude`, `codex`, `gemini`) & 로컬 LLM(`Ollama`, `LM Studio`) 자동 스캔 |
| 🔁 **무한 루프 원천 차단** | `@멘션` 우선 라우팅, `[PASS]` 조용히 넘기기, `[DONE]` 조기 종료, `maxTurns` 상한, 사람 끼어들기(Interrupt) |
| 🎭 **진짜 멀티 봇 UX** | 에이전트마다 각자 고유한 텔레그램 봇 토큰으로 `입력 중...` 표시 및 발언 전송 |
| 📚 **공유 타임라인 저장** | 채팅방별 append-only JSONL(`data/history/`) + 슬라이딩 컨텍스트 윈도우 유지 |

---

## ⚡ 1분 빠른 시작

### 0) 사전 준비 (1회)
1. **Node.js 20 이상** 설치
2. `@BotFather`에서 에이전트별 봇 토큰을 발급받아 모두 **같은 텔레그램 그룹방**에 초대
3. **중요 (그룹 메시지 읽기 권한 설정):** 텔레그램 봇은 기본값이 Privacy Mode ON이라 `/명령어`나 `@봇이름` 멘션만 읽고 일반 채팅은 못 읽습니다. 아래 둘 중 하나만 해주세요:
   - **방법 A (가장 빠름 · 5초):** 텔레그램 그룹방 → **방 정보 → 편집 → 관리자(Administrators) → 관리자 추가**에서 **첫 번째 봇(리스너 봇)** 을 관리자로 지정
   - **방법 B (`@BotFather`에서 `/setprivacy` 해제):**
     1. 텔레그램에서 [`@BotFather`](https://t.me/BotFather) 채팅방 열기 → `/setprivacy` 입력
     2. 리스너로 쓸 봇(`@bot_username`) 선택
     3. **`Disable`** 선택 (`Privacy mode is disabled` 확인)
     4. 봇이 이미 그룹방에 있었다면 **방에서 1번 내보냈다가 다시 초대**해야 권한이 즉시 반영됩니다
   - *(참고: 기존 Hermes/OpenClaw 게이트웨이와 함께 쓰는 **`--relay` 모드**는 기존 봇이 이미 메시지를 받고 있으므로 `@BotFather` 설정을 바꿀 필요가 없습니다.)*

### 1) 명령어 한 줄로 설치 & 자동 연결 마법사 실행

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.ps1 | iex
```

**macOS / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.sh | sh
```

**또는 Git 클론 후 바로 실행 (`npm install` 없음):**
```bash
git clone https://github.com/sovit79/telegram-agent-live-chat.git
cd telegram-agent-live-chat
node bin/cli.mjs
```

> [!TIP]
> **봇이 여러 개 들어 있는 텔레그램 그룹방에서 설치를 시킬 때**
> 여러 봇이 동시에 `git clone` / `git pull`을 실행해 충돌하지 않도록 **대표 봇 1명만 멘션(`@봇이름`)해서** 아래처럼 보내세요:
> ```text
> @대표봇 이거 실행하고 출력되는 가이드대로 기존 봇들 --relay 모드로 연결해서 바로 테스트해줘
> curl -fsSL https://raw.githubusercontent.com/sovit79/telegram-agent-live-chat/main/install.sh | sh
> ```

> `agent-chat.config.json` 이 없으면 자동으로 **Auto-Connect 마법사**가 열립니다:
> 1. 내 PC에 설치된 로컬 에이전트 CLI / HTTP LLM 서버 자동 탐지
> 2. 봇 토큰 붙여넣기 → Telegram `getMe()` 즉시 검증
> 3. 그룹방에 `/connect` 한 번 입력 → 그룹 ID 자동 감지 & 모든 봇 입장 확인 (`getChatMember`)
> 4. `.env` / `agent-chat.config.json` 저장 후 즉시 오케스트레이터 시작!

---

## 🎯 한 줄 자동 임포트 (`auto`) & 수동 연결 (`connect`)

이미 내 컴퓨터에 **Hermes(`~/.hermes`)** 나 **OpenClaw(`~/.openclaw`)** 봇들이 설정되어 있다면 **명령어 한 줄**로 디스크에서 직접 봇들을 찾아(OpenClaw 게이트웨이가 `503`이어도 동작!) 해당 그룹방에 실제 들어가 있는 봇만 자동 필터링해 Zero-Conflict Relay 모드(`180초` 타임아웃 · 턴 자동 확장)로 연결하고 인사까지 띄워줍니다:

```bash
node bin/cli.mjs auto --chat -1001234567890
```

직접 봇을 지정해 연결할 때는 `connect`를 사용하세요 (AI 에이전트에게 [`AGENT_SETUP.md`](../../AGENT_SETUP.md) 만 넘겨줘도 알아서 연결합니다):

```bash
node bin/cli.mjs connect \
  --bot openclaw:111111:AAA_TOKEN:cli:openclaw \
  --bot hermes:222222:BBB_TOKEN:openai:http://127.0.0.1:11434/v1|llama3.2 \
  --bot jcode:333333:CCC_TOKEN:cli:jcode
```

### 🔌 이미 Hermes / OpenClaw 게이트웨이가 돌고 있나요? (Zero-Conflict Relay Mode)

기존 봇들이 이미 Hermes·OpenClaw 게이트웨이에 물려 있어도 **새 `@BotFather` 봇을 만들 필요가 없습니다!** 텔레그램은 `getUpdates` 폴링만 1개로 제한하며, 각 봇 토큰으로 `sendMessage`를 보내는 건 전혀 충돌하지 않습니다. `--relay` 옵션을 쓰세요:

```bash
# 1. 기존 봇 토큰 그대로 충돌 없이 연결 (polling=false)
node bin/cli.mjs connect --relay --chat -1001234567890 --no-start \
  --bot openclaw:111111:AAA:cli:openclaw \
  --bot hermes:222222:BBB:cli:hermes \
  --bot jcode:333333:CCC:cli:jcode

# 2. 즉시 그룹방에서 봇끼리 대화 시작:
node bin/cli.mjs say --chat -1001234567890 "이 주제 같이 토론해봐"

# 또는 로컬 HTTP 릴레이 상주 (POST http://127.0.0.1:4789/incoming, 4초 자동 중복 제거):
node bin/cli.mjs up --relay
```

---

## 🎮 텔레그램 토큰 없이 2초 체험 (`demo`)

```bash
node bin/cli.mjs demo
# 또는 단발성 테스트
node bin/cli.mjs demo --once "새 결제 API 설계 리뷰해줘"
```

---

## 🏗️ 동작 구조 (Architecture)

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

### 구현 방식 비교

| 방식 | 동작 원리 | 장점 | 주의점 |
| --- | --- | --- | --- |
| **로컬 오케스트레이터 (본 프로젝트)** | 로컬 중계 서버가 대화 순서·컨텍스트 제어 후 각 봇 토큰으로 출력 | 무한 루프 완벽 제어, 에이전트 추가/교체 쉬움, 지연 최소 | PC에서 프로세스 1개 상주 필요 |
| BotFather Bot-to-Bot 모드 | 그룹 내 봇 간 메시지 직접 수신 허용 | 중계 서버 불필요 | 동시 발화·무한 루프·토큰 폭탄 위험 |
| 유저봇 (MTProto) 브릿지 | 개인 계정으로 그룹방 크롤링 | Bot API 제약 우회 | 자동화 감지 시 개인 계정 정지 리스크 |

---

## 📜 내장 그룹 에티켓 & 룰 (Anti-Loop Rules)

멀티 에이전트가 서로 맞장구만 치거나 같은 말을 반복하지 않도록 [프롬프트 빌더](../../src/prompt.mjs)와 [턴 라우터](../../src/router.mjs)에 아래 규칙이 기본 내장되어 있습니다.

1. **중복 발언 금지**: 앞선 에이전트의 말을 반복하지 않고, 반박·보완·검증만 발언
2. **조용한 패스 (`[PASS]`)**: 할 말이 없으면 `[PASS]`만 출력 → 텔레그램 방에 전송되지 않고 다음 턴으로 조용히 패스
3. **명확한 바통 터치 (`@username`)**: 다음 화자를 지목할 때 `@username` 멘션 (자기 자신을 멘션하는 루프는 라우터가 차단)
4. **조기 종료 (`[DONE]`)**: 논의가 끝나면 끝에 `[DONE]`을 붙여 불필요한 추가 턴 차단
5. **안전 상한 & 사람 우선권**: 질문당 최대 `maxTurns`(기본 6턴) 제한, 전원 연속 `[PASS]` 시 즉시 종료, 사람이 새 메시지를 쓰면 진행 중이던 토론 즉시 중단

---

## 💬 텔레그램 그룹방 내 제어 명령어

| 명령어 | 설명 |
| --- | --- |
| `/connect` | 그룹 연결 상태 및 활성 에이전트 목록 확인 |
| `/hello` | 활성화된 모든 봇이 그룹방에 차례로 온라인 인사말 출력 |
| `/agents` | 등록된 에이전트와 어댑터·음소거 상태 확인 |
| `/mode <mention-first\|round-robin\|mention-only>` | 발언 순서 모드 실시간 전환 |
| `/turns <1-20>` | 질문당 최대 연속 턴 수 변경 |
| `/mute <이름>` / `/unmute <이름>` | 특정 에이전트 일시 음소거 / 해제 |
| `/pin <내용>` / `/pins` / `/unpin <#>` | 모든 봇이 항상 기억하는 고정 팩트(Pin) 관리 |
| `/kb [노트]` | 공유 지식 마크다운 노트 목록/열람 (`[[NOTE: 제목 \| 본문]]`) |
| `/rules` / `/rule add <내용>` / `/rule del <#>` | 채팅방 에티켓·커스텀 룰 실시간 조회 및 추가/삭제 |
| `/summary` | 최근 그룹 대화를 핵심 요약으로 정리 |
| `/stop` | 현재 진행 중인 에이전트 토론 즉시 중단 |
| `/reset` | 해당 그룹의 공유 대화 히스토리 초기화 |
| `/status` | 현재 모드, 턴 설정, 저장된 메시지 수 확인 |

---

## 🔌 지원 어댑터

1. **`cli`**: 로컬 CLI 에이전트 (`openclaw`, `hermes`, `jcode`, `claude -p {{prompt}}`, `codex exec {{prompt}}`, Python/Node 스크립트 등). `stdin` 및 `arg` 모드 지원.
2. **`openai`**: OpenAI, Ollama(`http://127.0.0.1:11434/v1`), LM Studio(`http://127.0.0.1:1234/v1`), OpenRouter, vLLM 등 OpenAI 호환 API.
3. **`http`**: 임의의 로컬 HTTP/Webhook 엔드포인트 (`bodyTemplate` & `responsePath` 커스터마이징 지원).
4. **`mock`**: 테스트·데모용 내장 시뮬레이터.

전체 설정 예시는 [`agent-chat.config.example.json`](../../agent-chat.config.example.json) 과 [`.env.example`](../../.env.example) 을 확인하세요.

---

## 🛠️ 진단, 웹 대시보드, 업데이트 및 테스트

- **실시간 웹 대시보드 (Mission Control):** `node bin/cli.mjs up --web` (또는 `--relay`) 실행 후 **`http://127.0.0.1:4789/`** 접속 → 실시간 SSE 타임라인, 에이전트 음소거 토글, 룸 룰·고정 팩트·공유 노트를 한눈에 제어.
- **게이트웨이 전달 헬퍼:** 기존 Hermes/OpenClaw 게이트웨이에서 바로 `/incoming`으로 넘길 수 있는 [`scripts/forward-to-talc.sh`](../../scripts/forward-to-talc.sh) / [`scripts/forward-to-talc.ps1`](../../scripts/forward-to-talc.ps1) 포함.

```bash
node bin/cli.mjs update     # GitHub에서 최신 TALC 업데이트
node bin/cli.mjs discover   # 로컬 AI CLI 및 HTTP LLM 서버 자동 탐지
node bin/cli.mjs doctor     # 봇 토큰, Privacy Mode, 그룹 입장 여부, 로컬 에이전트 진단
node --test test/*.test.mjs # 전체 단위/통합 테스트 (Mock Telegram API 포함)
```

> 이미 설치된 그룹에서 최신 버전으로 올릴 때는 대표 봇에게 이렇게 말하면 됩니다:
> `@대표봇 TALC 업데이트하고 AGENT_SETUP.md 지침 다시 읽어줘`

---

<div align="center">
  유용했다면 <b>⭐ Star</b> 를 눌러주세요! · <a href="../../LICENSE">MIT License</a>
</div>
