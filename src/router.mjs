const ANSI_RE = /\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g;

/**
 * Strip ANSI escape sequences and normalize line endings.
 * @param {string} text
 * @returns {string}
 */
export function stripAnsi(text) {
  return String(text || "").replace(ANSI_RE, "").replace(/\r\n/g, "\n");
}

/**
 * Extract ordered unique enabled agent IDs mentioned via @handle, @id, or @name in text.
 * @param {string} text
 * @param {Array<{ id: string, name?: string, username?: string, enabled?: boolean }>} agents
 * @returns {string[]}
 */
export function extractMentions(text, agents) {
  if (!text) return [];
  const enabledAgents = agents.filter((a) => a.enabled !== false);
  /** @type {Array<{ index: number, id: string }>} */
  const hits = [];

  for (const agent of enabledAgents) {
    const candidates = new Set([agent.id, agent.username, agent.name].filter(Boolean));
    let earliestIdx = Infinity;
    for (const alias of candidates) {
      const cleanAlias = String(alias).replace(/^@/, "");
      if (!cleanAlias) continue;
      const escaped = cleanAlias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`(^|[^\\w.])@${escaped}(?![\\w.])`, "i");
      const match = re.exec(text);
      if (match) {
        const idx = match.index + match[1].length;
        if (idx < earliestIdx) earliestIdx = idx;
      }
    }
    if (earliestIdx !== Infinity) {
      hits.push({ index: earliestIdx, id: agent.id });
    }
  }

  hits.sort((a, b) => a.index - b.index);
  return [...new Set(hits.map((h) => h.id))];
}

/**
 * Parse [PASS] and [DONE] control tokens from an agent's raw response.
 * @param {string} rawText
 * @returns {{ action: "pass" | "done" | "reply", text: string }}
 */
export function parseControlTokens(rawText) {
  const cleaned = stripAnsi(rawText).trim();
  if (!cleaned) {
    return { action: "pass", text: "" };
  }

  if (/^(\[?(PASS|SKIP)\]?|\(PASS\))\.?$/i.test(cleaned)) {
    return { action: "pass", text: "" };
  }

  const hasDone = /(?:^|\s)\[DONE\](?:\s|$|[.!])/i.test(cleaned);
  const textWithoutDone = cleaned.replace(/\s*\[DONE\]\s*/gi, " ").trim();

  if (hasDone) {
    if (!textWithoutDone || /^(\[?(PASS|SKIP)\]?)$/i.test(textWithoutDone)) {
      return { action: "done", text: "" };
    }
    return { action: "done", text: textWithoutDone };
  }

  return { action: "reply", text: cleaned };
}

/**
 * Sequential turn-taking router that prevents bot echo loops and enforces maxTurns.
 */
export class TurnRouter {
  /**
   * @param {{
   *   mode?: "mention-first" | "round-robin" | "mention-only",
   *   maxTurns?: number,
   *   autoContinue?: boolean,
   *   autoScaleTurns?: boolean
   * }} [options]
   */
  constructor(options = {}) {
    this.mode = options.mode || "mention-first";
    this.maxTurns = options.maxTurns ?? 12;
    this.autoContinue = options.autoContinue ?? true;
    this.autoScaleTurns = options.autoScaleTurns ?? false;
    this.effectiveMaxTurns = this.maxTurns;
    this.roundRobinCursor = 0;

    /** @type {string[]} */
    this.queue = [];
    /** @type {Set<string>} */
    this.spokenThisRound = new Set();
    this.turnCount = 0;
    this.consecutivePasses = 0;
    this.finished = false;
    /** @type {string | null} */
    this.lastSpeakerId = null;
  }

  /**
   * Initialize a new discussion round triggered by a human message.
   * @param {{ triggerText: string, agents: Array<any> }} params
   */
  initRound({ triggerText, agents }) {
    const enabled = agents.filter((a) => a.enabled !== false);
    this.queue = [];
    this.spokenThisRound = new Set();
    this.turnCount = 0;
    this.consecutivePasses = 0;
    this.finished = false;
    this.lastSpeakerId = null;
    this.effectiveMaxTurns = this.autoScaleTurns
      ? Math.min(30, Math.max(this.maxTurns, enabled.length + 1))
      : this.maxTurns;

    if (enabled.length === 0) {
      this.finished = true;
      return;
    }

    const mentioned = extractMentions(triggerText, enabled);
    if (mentioned.length > 0) {
      this.queue.push(...mentioned);
      return;
    }

    if (this.mode === "mention-only") {
      this.finished = true;
      return;
    }

    const start = this.mode === "round-robin" ? this.roundRobinCursor % enabled.length : 0;
    for (let i = 0; i < enabled.length; i++) {
      this.queue.push(enabled[(start + i) % enabled.length].id);
    }
    if (this.mode === "round-robin") {
      this.roundRobinCursor = (start + 1) % enabled.length;
    }
  }

  /**
   * Pick the next enabled agent to speak, or null if the round should end.
   * @param {Array<any>} agents
   */
  nextSpeaker(agents) {
    if (this.finished) return null;
    const enabled = agents.filter((a) => a.enabled !== false);
    if (enabled.length === 0) return null;
    if (this.turnCount >= this.effectiveMaxTurns) return null;
    if (this.consecutivePasses >= enabled.length) return null;

    const byId = new Map(enabled.map((a) => [a.id, a]));
    while (this.queue.length > 0) {
      const nextId = this.queue.shift();
      const agent = byId.get(nextId);
      if (agent) {
        return agent;
      }
    }
    return null;
  }

  /**
   * Update router state after an agent produces an outcome.
   * @param {{
   *   speakerId: string,
   *   outcome: { action: "pass" | "done" | "reply", text: string },
   *   agents: Array<any>
   * }} params
   */
  recordOutcome({ speakerId, outcome, agents }) {
    const enabled = agents.filter((a) => a.enabled !== false);
    this.lastSpeakerId = speakerId;
    this.spokenThisRound.add(speakerId);

    if (outcome.action === "done") {
      this.queue = [];
      this.finished = true;
      if (outcome.text) {
        this.turnCount += 1;
      }
      return;
    }

    if (outcome.action === "pass") {
      this.consecutivePasses += 1;
      if (this.consecutivePasses >= enabled.length) {
        this.queue = [];
        this.finished = true;
      }
      return;
    }

    // Normal reply
    this.consecutivePasses = 0;
    this.turnCount += 1;

    if (this.turnCount >= this.effectiveMaxTurns) {
      this.queue = [];
      this.finished = true;
      return;
    }

    // Route explicit @mentions (excluding self to prevent self-loops)
    const mentions = extractMentions(outcome.text, enabled).filter((id) => id !== speakerId);
    if (mentions.length > 0) {
      const rest = this.queue.filter((id) => !mentions.includes(id));
      this.queue = [...mentions, ...rest];
      return;
    }

    if (this.queue.length === 0) {
      if (this.mode === "round-robin" && enabled.length > 1) {
        const idx = enabled.findIndex((a) => a.id === speakerId);
        const next = enabled[(idx + 1) % enabled.length];
        if (next && next.id !== speakerId) {
          this.queue.push(next.id);
        }
      } else if (this.mode === "mention-first" && this.autoContinue) {
        for (const a of enabled) {
          if (!this.spokenThisRound.has(a.id)) {
            this.queue.push(a.id);
          }
        }
      }
    }
  }
}
