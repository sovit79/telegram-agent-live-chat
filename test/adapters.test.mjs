import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { runAgentTurn } from "../src/adapters/index.mjs";
import { findInPath } from "../src/presets.mjs";

test("CLI adapter executes process, pipes UTF-8 stdin, and captures stdout", async () => {
  const script = `
    let d = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", c => d += c);
    process.stdin.on("end", () => {
      const ok = d.includes("안녕하세요");
      process.stdout.write(ok ? "CLI 응답 완료" : "FAIL");
    });
  `;
  const reply = await runAgentTurn(
    {
      id: "cli-test",
      name: "CliTest",
      adapter: {
        type: "cli",
        command: process.execPath,
        args: ["-e", script],
        inputMode: "stdin",
        shell: false
      }
    },
    {
      chatId: "1",
      systemPrompt: "System",
      userPrompt: "안녕하세요",
      history: [],
      agents: []
    }
  );
  assert.equal(reply, "CLI 응답 완료");
});

test("OpenAI and generic HTTP adapters talk to HTTP servers cleanly", async () => {
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const parsed = JSON.parse(body || "{}");
      res.setHeader("Content-Type", "application/json");
      if (req.url === "/v1/chat/completions") {
        res.end(
          JSON.stringify({
            choices: [
              { message: { content: `openai:${parsed.model}:${parsed.messages.length}` } }
            ]
          })
        );
      } else if (req.url === "/webhook") {
        res.end(JSON.stringify({ data: { answer: `hook:${parsed.agentId}` } }));
      } else {
        res.statusCode = 404;
        res.end("{}");
      }
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    const oaiReply = await runAgentTurn(
      {
        id: "hermes",
        name: "Hermes",
        adapter: { type: "openai", baseUrl: `${base}/v1`, model: "test-model" }
      },
      {
        chatId: "1",
        systemPrompt: "sys",
        userPrompt: "hi",
        history: [{ speaker: "User", role: "user", agentId: null, text: "hello" }],
        agents: []
      }
    );
    assert.equal(oaiReply, "openai:test-model:3");

    const httpReply = await runAgentTurn(
      {
        id: "jcode",
        name: "jcode",
        adapter: {
          type: "http",
          url: `${base}/webhook`,
          responsePath: "data.answer"
        }
      },
      {
        chatId: "1",
        systemPrompt: "sys",
        userPrompt: "hi",
        history: [],
        agents: []
      }
    );
    assert.equal(httpReply, "hook:jcode");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Mock adapter produces meaningful response", async () => {
  const reply = await runAgentTurn(
    {
      id: "openclaw",
      name: "OpenClaw",
      username: "openclaw_bot",
      adapter: { type: "mock", delayMs: 0 }
    },
    {
      chatId: "1",
      systemPrompt: "sys",
      userPrompt: "hi",
      history: [{ speaker: "User", role: "user", agentId: null, text: "Review auth design" }],
      agents: [
        { id: "openclaw", name: "OpenClaw", username: "openclaw_bot", enabled: true },
        { id: "hermes", name: "Hermes", username: "hermes_bot", enabled: true }
      ]
    }
  );
  assert.match(reply, /@hermes_bot/);
});

test("findInPath resolves absolute executable paths directly", () => {
  assert.equal(findInPath(process.execPath), process.execPath);
  assert.equal(findInPath("/definitely/not/a/real/binary/talc_missing"), null);
});
