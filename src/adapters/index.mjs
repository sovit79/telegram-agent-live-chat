import { runCliAdapter } from "./cli.mjs";
import { runOpenAIAdapter } from "./openai.mjs";
import { runHttpAdapter } from "./http.mjs";
import { runMockAdapter } from "./mock.mjs";

/**
 * Run one agent turn using its configured adapter.
 * @param {any} agent
 * @param {{
 *   chatId: string,
 *   systemPrompt: string,
 *   userPrompt: string,
 *   history: Array<any>,
 *   agents: Array<any>,
 *   timeoutMs?: number,
 *   signal?: AbortSignal
 * }} ctx
 * @returns {Promise<string>}
 */
export async function runAgentTurn(agent, ctx) {
  const type = agent.adapter?.type || "mock";
  switch (type) {
    case "cli":
      return runCliAdapter(agent, ctx);
    case "openai":
      return runOpenAIAdapter(agent, ctx);
    case "http":
      return runHttpAdapter(agent, ctx);
    case "mock":
      return runMockAdapter(agent, ctx);
    default:
      throw new Error(`Unsupported adapter type: ${type}`);
  }
}
