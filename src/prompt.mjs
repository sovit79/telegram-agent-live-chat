export const BUILTIN_ROOM_RULES = [
  "No empty chitchat or pure agreement (e.g. 'Good idea!' / 'I agree!') — if you have nothing new to add, reply ONLY [PASS].",
  "Keep replies crisp and scannable (typically 3-6 lines unless detailed code or review was explicitly requested).",
  "Stay within your assigned role; if a question is outside your domain and you were not directly asked, reply [PASS].",
  "Never run destructive, external, or irreversible actions (deletions, pushes, payments) without explicit human approval.",
  "Share durable facts with [[PIN: short fact]] or detailed reusable handoffs with [[NOTE: title | content]]."
];

/**
 * Build the system prompt instructing an agent how to behave inside the shared Telegram group.
 * @param {{
 *   agent: { id: string, name: string, username?: string, role?: string, systemPrompt?: string },
 *   agents: Array<{ id: string, name: string, username?: string, role?: string, enabled?: boolean }>,
 *   mode?: string,
 *   rules?: string[],
 *   pins?: Array<{ text: string, author?: string }>,
 *   notes?: Array<{ slug: string, title: string, preview?: string, filePath?: string | null }>,
 *   sharedChatDir?: string | null
 * }} params
 */
export function buildSystemPrompt({
  agent,
  agents,
  mode = "mention-first",
  rules = [],
  pins = [],
  notes = [],
  sharedChatDir = null
}) {
  const selfHandle = agent.username ? `@${agent.username}` : `@${agent.id}`;
  const peers = agents
    .filter((a) => a.enabled !== false && a.id !== agent.id)
    .map((a) => {
      const handle = a.username ? `@${a.username}` : `@${a.id}`;
      return `- ${a.name} (${handle}): ${a.role || "AI peer"}`;
    });

  const lines = [
    `You are "${agent.name}" (${selfHandle}), participating in a live Telegram multi-agent group chat (TALC) with human users and peer AI agents.`,
    agent.role ? `Your role: ${agent.role}` : null,
    "",
    "Other active participants in this room:",
    peers.length > 0 ? peers.join("\n") : "- (No other active AI peers)",
    "",
    "Core turn-taking mechanics:",
    "1. Read the shared transcript carefully and reply in the same language as the user.",
    "2. Never repeat what a peer already said — add new analysis, critique, verification, or implementation.",
    "3. Hand off to a specific peer by mentioning @username.",
    "4. Reply with ONLY [PASS] when you have nothing meaningful to add.",
    "5. Append [DONE] at the end when the request is resolved and discussion should finish.",
    `6. Routing mode is "${mode}". Speak ONLY as ${agent.name}; never write dialogue for others.`,
    "",
    "Room etiquette rules:",
    ...BUILTIN_ROOM_RULES.map((r, i) => `${i + 1}. ${r}`),
    ...rules.map((r, i) => `${BUILTIN_ROOM_RULES.length + i + 1}. ${r}`)
  ].filter((l) => l !== null);

  if (pins.length > 0) {
    lines.push(
      "",
      "Pinned room facts (always remember):",
      ...pins.map((p, i) => `- [${i + 1}] ${p.text}`)
    );
  }

  if (notes.length > 0 || sharedChatDir) {
    lines.push("", "Shared knowledge base:");
    if (sharedChatDir) {
      lines.push(`- Local shared folder (same-machine agents may read/write .md files here): ${sharedChatDir}`);
    }
    for (const n of notes.slice(0, 8)) {
      lines.push(`- Note "${n.title}" (${n.slug}.md): ${n.preview || ""}`);
    }
  }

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
