import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { runAgentTurn } from "./adapters/index.mjs";
import { buildSystemPrompt, buildUserPrompt } from "./prompt.mjs";
import { parseControlTokens, TurnRouter } from "./router.mjs";
import { SharedContextStore } from "./store.mjs";

const DEMO_AGENTS = [
  {
    id: "openclaw",
    name: "OpenClaw",
    username: "openclaw_bot",
    role: "Coordinator and architecture planner",
    enabled: true,
    adapter: { type: "mock", delayMs: 120 }
  },
  {
    id: "hermes",
    name: "Hermes",
    username: "hermes_bot",
    role: "Fast researcher and edge-case reviewer",
    enabled: true,
    adapter: { type: "mock", delayMs: 120 }
  },
  {
    id: "jcode",
    name: "jcode",
    username: "jcode_bot",
    role: "Implementation engineer",
    enabled: true,
    adapter: { type: "mock", delayMs: 120 }
  }
];

/**
 * Run a single simulated group conversation round in the terminal.
 */
async function runDemoRound(store, router, chatId, userText) {
  await store.append(chatId, {
    speaker: "You",
    role: "user",
    agentId: null,
    text: userText
  });

  router.initRound({ triggerText: userText, agents: DEMO_AGENTS });

  while (true) {
    const agent = router.nextSpeaker(DEMO_AGENTS);
    if (!agent) break;

    const history = await store.getRecent(chatId, 30);
    const systemPrompt = buildSystemPrompt({
      agent,
      agents: DEMO_AGENTS,
      mode: router.mode
    });
    const userPrompt = buildUserPrompt({ history, agent });

    const raw = await runAgentTurn(agent, {
      chatId,
      systemPrompt,
      userPrompt,
      history,
      agents: DEMO_AGENTS
    });

    const outcome = parseControlTokens(raw);
    router.recordOutcome({ speakerId: agent.id, outcome, agents: DEMO_AGENTS });

    if (outcome.action === "pass" || !outcome.text) {
      console.log(`  [${agent.name}] (passed silently)`);
      continue;
    }

    console.log(`\n🤖 ${agent.name} (@${agent.username}):`);
    console.log(`   ${outcome.text}`);

    await store.append(chatId, {
      speaker: agent.name,
      username: agent.username,
      role: "agent",
      agentId: agent.id,
      text: outcome.text
    });

    if (outcome.action === "done" || router.finished) break;
  }
}

/**
 * Interactive or --once zero-config terminal demo.
 * @param {{ oncePrompt?: string }} [options]
 */
export async function runDemo(options = {}) {
  const store = new SharedContextStore({ historyDir: null, contextWindow: 30 });
  const router = new TurnRouter({ mode: "mention-first", maxTurns: 6, autoContinue: true });
  const chatId = "demo-room";

  console.log("\n💬 agent-live-chat — Zero-Config Multi-Agent Group Simulator");
  console.log("   Agents: OpenClaw (@openclaw_bot), Hermes (@hermes_bot), jcode (@jcode_bot)");

  if (options.oncePrompt) {
    console.log(`\n👤 You: ${options.oncePrompt}`);
    await runDemoRound(store, router, chatId, options.oncePrompt);
    console.log("\n✅ Demo round finished.\n");
    return;
  }

  console.log("   Type a message (e.g. 'API 설계 리뷰해줘' or '@hermes 보안 점검해줘'), or 'exit' to quit.\n");
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    while (true) {
      const input = (await rl.question("👤 You: ")).trim();
      if (!input) continue;
      if (input === "exit" || input === "quit") break;
      await runDemoRound(store, router, chatId, input);
      console.log("");
    }
  } finally {
    rl.close();
  }
}
