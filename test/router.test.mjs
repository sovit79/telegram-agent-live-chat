import test from "node:test";
import assert from "node:assert/strict";
import { extractMentions, parseControlTokens, TurnRouter } from "../src/router.mjs";

const AGENTS = [
  { id: "openclaw", name: "OpenClaw", username: "openclaw_bot", enabled: true },
  { id: "hermes", name: "Hermes", username: "hermes_bot", enabled: true },
  { id: "jcode", name: "jcode", username: "jcode_bot", enabled: true },
  { id: "muted", name: "Muted", username: "muted_bot", enabled: false }
];

test("extractMentions matches @username, @id, and @name in order and skips disabled agents", () => {
  const hits = extractMentions(
    "Hey @jcode_bot and @OpenClaw, ignore @muted_bot and check @jcode again",
    AGENTS
  );
  assert.deepEqual(hits, ["jcode", "openclaw"]);
});

test("parseControlTokens recognizes PASS, DONE with text, and normal replies", () => {
  assert.deepEqual(parseControlTokens("  [PASS] "), { action: "pass", text: "" });
  assert.deepEqual(parseControlTokens("PASS."), { action: "pass", text: "" });
  assert.deepEqual(parseControlTokens(""), { action: "pass", text: "" });
  assert.deepEqual(parseControlTokens("All clear! [DONE]"), {
    action: "done",
    text: "All clear!"
  });
  assert.deepEqual(parseControlTokens("[DONE]"), { action: "done", text: "" });
  assert.deepEqual(parseControlTokens("Let us refactor the router."), {
    action: "reply",
    text: "Let us refactor the router."
  });
});

test("TurnRouter mention-first prioritizes mentioned peer and prevents self-loop", () => {
  const router = new TurnRouter({ mode: "mention-first", maxTurns: 6, autoContinue: true });
  router.initRound({ triggerText: "Let's design the API", agents: AGENTS });

  const first = router.nextSpeaker(AGENTS);
  assert.equal(first.id, "openclaw");
  // OpenClaw mentions itself and @jcode_bot — self must be ignored, jcode must jump ahead of hermes
  router.recordOutcome({
    speakerId: "openclaw",
    outcome: { action: "reply", text: "@openclaw_bot thinks @jcode_bot should check this" },
    agents: AGENTS
  });

  const second = router.nextSpeaker(AGENTS);
  assert.equal(second.id, "jcode");
  router.recordOutcome({
    speakerId: "jcode",
    outcome: { action: "pass", text: "" },
    agents: AGENTS
  });

  const third = router.nextSpeaker(AGENTS);
  assert.equal(third.id, "hermes");
});

test("TurnRouter stops on consecutive PASSes and respects maxTurns", () => {
  const router = new TurnRouter({ mode: "round-robin", maxTurns: 2 });
  router.initRound({ triggerText: "hi", agents: AGENTS });

  const s1 = router.nextSpeaker(AGENTS);
  assert.equal(s1.id, "openclaw");
  router.recordOutcome({
    speakerId: "openclaw",
    outcome: { action: "reply", text: "one" },
    agents: AGENTS
  });

  const s2 = router.nextSpeaker(AGENTS);
  assert.equal(s2.id, "hermes");
  router.recordOutcome({
    speakerId: "hermes",
    outcome: { action: "reply", text: "two" },
    agents: AGENTS
  });

  assert.equal(router.nextSpeaker(AGENTS), null);
});

test("TurnRouter mention-only stays silent unless user mentions an agent", () => {
  const router = new TurnRouter({ mode: "mention-only", maxTurns: 6 });
  router.initRound({ triggerText: "just chatting", agents: AGENTS });
  assert.equal(router.nextSpeaker(AGENTS), null);

  router.initRound({ triggerText: "hey @hermes help", agents: AGENTS });
  assert.equal(router.nextSpeaker(AGENTS)?.id, "hermes");
});

test("TurnRouter autoScaleTurns scales effectiveMaxTurns when enabled agents exceed maxTurns", () => {
  const manyAgents = Array.from({ length: 8 }, (_, i) => ({
    id: `bot${i + 1}`,
    name: `Bot${i + 1}`,
    username: `bot${i + 1}_bot`,
    enabled: true
  }));

  const router = new TurnRouter({ mode: "mention-first", maxTurns: 6, autoScaleTurns: true });
  router.initRound({ triggerText: "Roll call everyone", agents: manyAgents });
  assert.equal(router.effectiveMaxTurns, 9);

  const spoken = [];
  while (true) {
    const next = router.nextSpeaker(manyAgents);
    if (!next) break;
    spoken.push(next.id);
    router.recordOutcome({
      speakerId: next.id,
      outcome: { action: "reply", text: `hi from ${next.id}` },
      agents: manyAgents
    });
  }
  assert.equal(spoken.length, 8);
});
