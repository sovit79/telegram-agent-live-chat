import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { SharedContextStore } from "../src/store.mjs";

test("SharedContextStore persists JSONL across instances and enforces contextWindow", async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "alc-store-"));
  try {
    const store1 = new SharedContextStore({ historyDir: tmpDir, contextWindow: 3 });
    await store1.append("-1001", { speaker: "Alice", role: "user", text: "msg 1" });
    await store1.append("-1001", {
      speaker: "OpenClaw",
      username: "openclaw_bot",
      role: "agent",
      agentId: "openclaw",
      text: "msg 2"
    });
    await store1.append("-1001", { speaker: "Hermes", username: "hermes_bot", role: "agent", agentId: "hermes", text: "msg 3" });
    await store1.append("-1001", { speaker: "jcode", username: "jcode_bot", role: "agent", agentId: "jcode", text: "msg 4" });

    const store2 = new SharedContextStore({ historyDir: tmpDir, contextWindow: 2 });
    const recent = await store2.getRecent("-1001");
    assert.equal(recent.length, 2);
    assert.deepEqual(
      recent.map((r) => r.text),
      ["msg 3", "msg 4"]
    );

    const formatted = store2.formatTranscript(recent);
    assert.match(formatted, /\[Hermes \(@hermes_bot\)\]: msg 3/);
    assert.match(formatted, /\[jcode \(@jcode_bot\)\]: msg 4/);

    await store2.clear("-1001");
    const afterClear = await store2.getRecent("-1001");
    assert.equal(afterClear.length, 0);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});
