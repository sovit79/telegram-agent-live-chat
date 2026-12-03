/**
 * Call an OpenAI-compatible /chat/completions endpoint (OpenAI, Ollama, LM Studio, vLLM, OpenRouter, etc.).
 *
 * @param {any} agent
 * @param {{ systemPrompt: string, userPrompt: string, history: Array<any>, timeoutMs?: number, signal?: AbortSignal }} ctx
 * @returns {Promise<string>}
 */
export async function runOpenAIAdapter(agent, ctx) {
  const adapter = agent.adapter || {};
  const baseUrl = String(adapter.baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "");
  const model = adapter.model || "gpt-4o-mini";
  const endpoint = baseUrl.endsWith("/chat/completions")
    ? baseUrl
    : `${baseUrl}/chat/completions`;

  /** @type {Record<string, string>} */
  const headers = {
    "Content-Type": "application/json",
    ...(adapter.headers || {})
  };
  if (adapter.apiKey) {
    headers.Authorization = `Bearer ${adapter.apiKey}`;
  }

  const messages = [
    { role: "system", content: ctx.systemPrompt },
    ...ctx.history.map((entry) => {
      const isSelf = entry.agentId === agent.id;
      if (isSelf) {
        return { role: "assistant", content: entry.text };
      }
      const label = entry.username ? `${entry.speaker} (@${entry.username})` : entry.speaker;
      return { role: "user", content: `[${label}]: ${entry.text}` };
    }),
    {
      role: "user",
      content: `It is now your turn to respond as ${agent.name}. Reply [PASS] if you have nothing new to add.`
    }
  ];

  const body = {
    model,
    messages,
    ...(adapter.temperature !== undefined ? { temperature: adapter.temperature } : {}),
    ...(adapter.maxTokens !== undefined ? { max_tokens: adapter.maxTokens } : {})
  };

  const timeoutMs = adapter.timeoutMs || ctx.timeoutMs || 60000;
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const signal = ctx.signal
    ? AbortSignal.any([ctx.signal, timeoutSignal])
    : timeoutSignal;

  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `OpenAI adapter "${agent.id}" HTTP ${res.status}: ${errText.slice(0, 300)}`
    );
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    throw new Error(`OpenAI adapter "${agent.id}" returned no text content.`);
  }
  return content.trim();
}
