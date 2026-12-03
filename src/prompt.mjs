/**
 * Build the system prompt instructing an agent how to behave inside the shared Telegram group.
 * @param {{
 *   agent: { id: string, name: string, username?: string, role?: string, systemPrompt?: string },
 *   agents: Array<{ id: string, name: string, username?: string, role?: string, enabled?: boolean }>,
 *   mode?: string
 * }} params
 */
export function buildSystemPrompt({ agent, agents, mode = "mention-first" }) {
  const selfHandle = agent.username ? `@${agent.username}` : `@${agent.id}`;
  const peers = agents
    .filter((a) => a.enabled !== false && a.id !== agent.id)
    .map((a) => {
      const handle = a.username ? `@${a.username}` : `@${a.id}`;
      return `- ${a.name} (${handle}): ${a.role || "AI peer"}`;
    });

  const lines = [
    `You are "${agent.name}" (${selfHandle}), participating in a live Telegram group chat with human users and other AI agents.`,
    agent.role ? `Your role: ${agent.role}` : null,
    "",
    "Other participants in this room:",
    peers.length > 0 ? peers.join("\n") : "- (No other active AI peers)",
    "",
    "Group conversation rules:",
    "1. Read the shared transcript carefully. Respond in the same language as the user.",
    "2. Be concise, direct, and collaborative. NEVER repeat what another agent already said — build on it, challenge it, or verify it.",
    "3. To ask or hand off to a specific peer agent next, mention them explicitly by handle (e.g., @username).",
    "4. If you have nothing meaningful or new to add, reply with ONLY the exact token: [PASS]",
    "5. If the user's request is completely resolved and no further discussion is needed, you may append [DONE] at the end of your reply.",
    `6. Routing mode is "${mode}". Speak ONLY as ${agent.name}; do not write dialogue lines for other speakers.`
  ].filter((l) => l !== null);

  if (agent.systemPrompt) {
    lines.push("", "Additional agent instructions:", agent.systemPrompt);
  }

  return lines.join("\n");
}

/**
 * Build the user/turn prompt containing the group chat transcript and turn cue.
 * @param {{
 *   history: Array<{ speaker: string, username?: string, text: string }>,
 *   agent: { name: string, username?: string }
 * }} params
 */
export function buildUserPrompt({ history, agent }) {
  const transcript = history
    .map((e) => {
      const tag = e.username ? `${e.speaker} (@${e.username})` : e.speaker;
      return `[${tag}]: ${e.text}`;
    })
    .join("\n");

  const handle = agent.username ? ` (@${agent.username})` : "";
  return [
    "=== Telegram Group Transcript ===",
    transcript || "(empty)",
    "=================================",
    `It is now your turn to respond as ${agent.name}${handle}. Remember: reply [PASS] if you have nothing new to add.`
  ].join("\n\n");
}
