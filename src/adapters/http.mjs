/**
 * Extract a nested dotted property from a JSON response object.
 * @param {any} obj
 * @param {string} dottedPath
 * @returns {any}
 */
function getByPath(obj, dottedPath) {
  let cur = obj;
  for (const part of dottedPath.split(".")) {
    if (cur == null) return undefined;
    cur = cur[part];
  }
  return cur;
}

/**
 * Recursively render string placeholders inside an object/array/string template.
 * @param {any} template
 * @param {Record<string, string>} vars
 * @returns {any}
 */
function renderTemplate(template, vars) {
  if (typeof template === "string") {
    return template.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? "");
  }
  if (Array.isArray(template)) {
    return template.map((v) => renderTemplate(v, vars));
  }
  if (template && typeof template === "object") {
    const out = {};
    for (const [k, v] of Object.entries(template)) {
      out[k] = renderTemplate(v, vars);
    }
    return out;
  }
  return template;
}

/**
 * Generic HTTP/Webhook adapter for any local agent HTTP server.
 *
 * @param {any} agent
 * @param {{ chatId: string, systemPrompt: string, userPrompt: string, history: Array<any>, timeoutMs?: number, signal?: AbortSignal }} ctx
 * @returns {Promise<string>}
 */
export async function runHttpAdapter(agent, ctx) {
  const adapter = agent.adapter || {};
  const url = adapter.url;
  if (!url) {
    throw new Error(`HTTP adapter for "${agent.id}" requires adapter.url`);
  }

  const method = String(adapter.method || "POST").toUpperCase();
  const vars = {
    prompt: `${ctx.systemPrompt}\n\n${ctx.userPrompt}`,
    userPrompt: ctx.userPrompt,
    system: ctx.systemPrompt,
    agentId: agent.id,
    agentName: agent.name,
    chatId: String(ctx.chatId || "")
  };

  const payload = adapter.bodyTemplate
    ? renderTemplate(adapter.bodyTemplate, vars)
    : {
        agentId: agent.id,
        agentName: agent.name,
        chatId: String(ctx.chatId || ""),
        systemPrompt: ctx.systemPrompt,
        prompt: ctx.userPrompt,
        history: ctx.history
      };

  const timeoutMs = adapter.timeoutMs || ctx.timeoutMs || 60000;
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const signal = ctx.signal
    ? AbortSignal.any([ctx.signal, timeoutSignal])
    : timeoutSignal;

  const res = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(adapter.headers || {})
    },
    body: method === "GET" ? undefined : JSON.stringify(payload),
    signal
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `HTTP adapter "${agent.id}" returned ${res.status}: ${errText.slice(0, 300)}`
    );
  }

  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return (await res.text()).trim();
  }

  const data = await res.json();
  if (adapter.responsePath) {
    const extracted = getByPath(data, adapter.responsePath);
    if (typeof extracted === "string") return extracted.trim();
  }

  for (const key of ["reply", "text", "content", "message", "output", "response"]) {
    if (typeof data?.[key] === "string") return data[key].trim();
  }
  if (typeof data?.choices?.[0]?.message?.content === "string") {
    return data.choices[0].message.content.trim();
  }

  throw new Error(`HTTP adapter "${agent.id}" could not extract reply text from JSON response.`);
}
