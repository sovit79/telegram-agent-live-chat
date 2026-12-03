import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { extractKnowledgeTags, SharedKnowledgeStore } from "../src/knowledge.mjs";

test("extractKnowledgeTags parses [[PIN:...]] and [[NOTE: title | content]] cleanly", () => {
  const raw = [
    "Here is the deployment plan.",
    "[[PIN: Always run npm test before git push]]",
    "[[NOTE: Deploy Checklist | 1. Run tests\n2. Tag release\n3. Push main]]"
  ].join("\n");

  const parsed = extractKnowledgeTags(raw);
  assert.equal(parsed.cleanText, "Here is the deployment plan.");
  assert.deepEqual(parsed.pins, ["Always run npm test before git push"]);
  assert.equal(parsed.notes.length, 1);
  assert.equal(parsed.notes[0].title, "Deploy Checklist");
  assert.match(parsed.notes[0].content, /2\. Tag release/);

  // Tag-only reply yields a crisp confirmation fallback
  const tagOnly = extractKnowledgeTags("[[PIN: Port is 4789]]");
  assert.match(tagOnly.cleanText, /Pinned: Port is 4789/);
});

test("SharedKnowledgeStore persists pins and markdown notes across restarts", async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "alc-kb-"));
  try {
    const kb1 = new SharedKnowledgeStore({ sharedDir: tmpDir });
    await kb1.addPin("-5001", "Use --relay with existing gateways", "OpenClaw");
    await kb1.addPin("-5001", "Use --relay with existing gateways", "OpenClaw"); // dedup
    await kb1.addPin("-5001", "Main branch is protected", "Hermes");
    await kb1.saveNote("-5001", {
      title: "API v2 Spec",
      content: "Stateless JWT + HMAC webhook signatures.",
      author: "jcode"
    });

    const kb2 = new SharedKnowledgeStore({ sharedDir: tmpDir });
    const pins = await kb2.listPins("-5001");
    assert.equal(pins.length, 2);
    assert.equal(pins[0].text, "Use --relay with existing gateways");

    const removed = await kb2.removePin("-5001", 1);
    assert.equal(removed.text, "Use --relay with existing gateways");
    assert.equal((await kb2.listPins("-5001")).length, 1);

    const notes = await kb2.listNotes("-5001");
    assert.equal(notes.length, 1);
    assert.equal(notes[0].title, "API v2 Spec");

    const md = await kb2.readNote("-5001", "API v2 Spec");
    assert.match(md, /Stateless JWT \+ HMAC webhook signatures/);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});
