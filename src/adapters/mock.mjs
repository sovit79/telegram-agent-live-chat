/**
 * Built-in smart mock adapter for zero-config demo mode and automated tests.
 * Supports scripted `adapter.scriptedReplies` or dynamic multi-agent group banter.
 *
 * @param {any} agent
 * @param {{ history: Array<any>, agents: Array<any> }} ctx
 * @returns {Promise<string>}
 */
export async function runMockAdapter(agent, ctx) {
  const scripted = agent.adapter?.scriptedReplies;
  if (Array.isArray(scripted) && scripted.length > 0) {
    const count = ctx.history.filter((h) => h.agentId === agent.id).length;
    return scripted[Math.min(count, scripted.length - 1)];
  }

  const delayMs = agent.adapter?.delayMs ?? 120;
  if (delayMs > 0) {
    await new Promise((r) => setTimeout(r, delayMs));
  }

  const history = ctx.history || [];
  let lastHumanIdx = -1;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].role === "user") {
      lastHumanIdx = i;
      break;
    }
  }
  const roundEntries = lastHumanIdx >= 0 ? history.slice(lastHumanIdx) : history;
  const userMsg = roundEntries[0]?.text || "this topic";
  const agentRepliesThisRound = roundEntries.filter((e) => e.role === "agent");
  const myReplies = agentRepliesThisRound.filter((e) => e.agentId === agent.id).length;

  // If this agent already spoke this round and wasn't explicitly re-mentioned at the end, pass.
  const latest = roundEntries[roundEntries.length - 1];
  const wasMentionedJustNow =
    latest &&
    latest.agentId !== agent.id &&
    (latest.text.toLowerCase().includes(`@${agent.id}`) ||
      (agent.username && latest.text.toLowerCase().includes(`@${agent.username.toLowerCase()}`)));

  if (myReplies >= 1 && !wasMentionedJustNow) {
    return "[PASS]";
  }

  const peers = (ctx.agents || []).filter((a) => a.enabled !== false && a.id !== agent.id);
  const nextPeer = peers.find(
    (p) => !agentRepliesThisRound.some((r) => r.agentId === p.id)
  );
  const peerHandle = nextPeer
    ? `@${nextPeer.username || nextPeer.id}`
    : null;

  const isKorean = /[가-힣]/.test(userMsg);
  const snippet = userMsg.replace(/\s+/g, " ").slice(0, 48);

  if (isKorean) {
    if (agentRepliesThisRound.length === 0) {
      return peerHandle
        ? `"${snippet}" 건은 먼저 구조를 쪼개서 보는 게 좋겠네요. ${peerHandle} 리스크나 예외 케이스 쪽 의견 있나요?`
        : `"${snippet}" 요청 확인했습니다. 핵심 단계부터 정리해서 진행할게요. [DONE]`;
    }
    if (nextPeer) {
      return `동의합니다. 저는 구현 관점에서 인터페이스를 단순하게 유지하는 쪽에 한 표 던집니다. ${peerHandle} 코드 레벨 체크 부탁해요.`;
    }
    return `앞선 의견들 종합하면 바로 실행 가능한 상태입니다. 여기서 정리할게요. [DONE]`;
  }

  if (agentRepliesThisRound.length === 0) {
    return peerHandle
      ? `Looking at "${snippet}", I suggest breaking this into clear milestones first. ${peerHandle} what edge cases do you see?`
      : `Got it on "${snippet}". Let's keep it concise and ship it cleanly. [DONE]`;
  }
  if (nextPeer) {
    return `Good point. From an engineering angle we should keep the interface minimal and testable. ${peerHandle} thoughts?`;
  }
  return `Everything aligns nicely across the team. Ready to proceed! [DONE]`;
}
