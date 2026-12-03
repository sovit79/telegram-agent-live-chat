/**
 * Render the self-contained zero-dependency TALC Mission Control Web Dashboard.
 * @param {{ title?: string }} [options]
 * @returns {string}
 */
export function renderDashboardHtml(options = {}) {
  const title = options.title || "TALC — Mission Control";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <style>
    :root {
      --bg: #0b1020;
      --panel: #121a2e;
      --panel-2: #17213b;
      --border: #243252;
      --text: #e2e8f0;
      --muted: #94a3b8;
      --blue: #26a5e4;
      --violet: #8b5cf6;
      --green: #10b981;
      --amber: #f59e0b;
      --red: #ef4444;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: radial-gradient(circle at top right, #162241 0%, var(--bg) 55%);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 20px;
      background: rgba(18, 26, 46, 0.92);
      border-bottom: 1px solid var(--border);
      backdrop-filter: blur(8px);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 700;
      font-size: 16px;
    }
    .dot {
      width: 10px;
      height: 10px;
      border-radius: 999px;
      background: var(--amber);
      box-shadow: 0 0 8px var(--amber);
    }
    .dot.live { background: var(--green); box-shadow: 0 0 8px var(--green); }
    .controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    select, input, button {
      background: var(--panel-2);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 13px;
    }
    button {
      cursor: pointer;
      font-weight: 600;
      transition: border-color 0.15s, background 0.15s;
    }
    button:hover { border-color: var(--blue); }
    button.primary { background: var(--blue); color: #04121f; border-color: var(--blue); }
    button.danger { background: rgba(239, 68, 68, 0.15); border-color: var(--red); color: #fca5a5; }
    main {
      flex: 1;
      display: grid;
      grid-template-columns: 330px 1fr;
      gap: 14px;
      padding: 14px 20px;
      max-width: 1440px;
      width: 100%;
      margin: 0 auto;
    }
    @media (max-width: 900px) {
      main { grid-template-columns: 1fr; }
    }
    .col {
      display: flex;
      flex-direction: column;
      gap: 14px;
      min-height: 0;
    }
    .card {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .card h2 {
      margin: 0;
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .agent-item, .list-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      background: var(--panel-2);
      border: 1px solid var(--border);
      border-radius: 8px;
      font-size: 13px;
    }
    .agent-meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .agent-name { font-weight: 600; }
    .agent-sub { font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .timeline-card { flex: 1; min-height: 480px; }
    .timeline {
      flex: 1;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding-right: 4px;
      max-height: 62vh;
    }
    .msg {
      padding: 10px 12px;
      border-radius: 10px;
      background: var(--panel-2);
      border-left: 3px solid var(--blue);
      white-space: pre-wrap;
      word-break: break-word;
      font-size: 13.5px;
      line-height: 1.45;
    }
    .msg.user { border-left-color: var(--amber); background: rgba(38, 165, 228, 0.12); }
    .msg.system { border-left-color: var(--muted); font-size: 12px; color: var(--muted); }
    .msg-head {
      display: flex;
      justify-content: space-between;
      font-size: 11.5px;
      color: var(--muted);
      margin-bottom: 4px;
    }
    .msg-head strong { color: var(--text); font-size: 12.5px; }
    .row { display: flex; gap: 8px; }
    .row input { flex: 1; }
    .pill {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 11px;
      background: rgba(38, 165, 228, 0.16);
      color: #7dd3fc;
    }
  </style>
</head>
<body>
  <header>
    <div class="brand">
      <span id="connDot" class="dot"></span>
      <span>TALC Mission Control</span>
      <span id="pollingBadge" class="pill">loading...</span>
    </div>
    <div class="controls">
      <label class="agent-sub" for="chatSelect">Chat</label>
      <input id="chatSelect" placeholder="-100..." style="width: 140px;" />
      <select id="modeSelect">
        <option value="mention-first">mention-first</option>
        <option value="round-robin">round-robin</option>
        <option value="mention-only">mention-only</option>
      </select>
      <input id="turnsInput" type="number" min="1" max="20" value="6" style="width: 64px;" title="Max turns" />
      <button id="helloBtn" title="Have every bot say hello">👋 Roll Call</button>
      <button id="stopBtn" class="danger">🛑 Stop</button>
    </div>
  </header>

  <main>
    <div class="col">
      <section class="card">
        <h2><span>Agents</span><span id="agentCount">0</span></h2>
        <div id="agentsList"></div>
      </section>

      <section class="card">
        <h2><span>Room Rules</span></h2>
        <div id="rulesList"></div>
        <div class="row">
          <input id="newRuleInput" placeholder="Add custom room rule..." />
          <button id="addRuleBtn">+</button>
        </div>
      </section>

      <section class="card">
        <h2><span>Pinned Facts &amp; Notes</span></h2>
        <div id="pinsList"></div>
        <div class="row">
          <input id="newPinInput" placeholder="Pin durable fact..." />
          <button id="addPinBtn">Pin</button>
        </div>
        <div id="notesList"></div>
      </section>
    </div>

    <div class="col">
      <section class="card timeline-card">
        <h2><span>Live Group Timeline</span><span id="statusText" class="agent-sub">Connecting...</span></h2>
        <div id="timeline" class="timeline"></div>
        <form id="composerForm" class="row">
          <input id="fromInput" value="User" style="max-width: 110px;" placeholder="From" />
          <input id="msgInput" placeholder="Send message to Telegram group & agents..." autocomplete="off" />
          <button class="primary" type="submit">Send</button>
        </form>
      </section>
    </div>
  </main>

  <script>
    const el = (id) => document.getElementById(id);
    let currentState = null;

    async function api(path, opts = {}) {
      const res = await fetch(path, {
        ...opts,
        headers: { "Content-Type": "application/json", ...(opts.headers || {}) }
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    }

    function activeChatId() {
      return el("chatSelect").value.trim() || (currentState?.chatIds?.[0] || "");
    }

    function appendTimelineItem({ speaker, username, role, text, ts }) {
      const box = document.createElement("div");
      box.className = "msg " + (role || "agent");
      const head = document.createElement("div");
      head.className = "msg-head";
      const name = document.createElement("strong");
      name.textContent = username ? speaker + " (@" + username + ")" : speaker;
      const time = document.createElement("span");
      time.textContent = ts ? new Date(ts).toLocaleTimeString() : new Date().toLocaleTimeString();
      head.append(name, time);

      const body = document.createElement("div");
      body.textContent = text;
      box.append(head, body);

      const list = el("timeline");
      list.appendChild(box);
      list.scrollTop = list.scrollHeight;
    }

    function renderState(st) {
      currentState = st;
      el("pollingBadge").textContent = st.polling ? "Polling ON" : "Zero-Conflict Relay";
      el("modeSelect").value = st.mode || "mention-first";
      el("turnsInput").value = st.maxTurns || 6;
      if (!el("chatSelect").value && st.chatIds?.length) {
        el("chatSelect").value = st.chatIds[0];
      }

      const agentsBox = el("agentsList");
      agentsBox.replaceChildren();
      const activeCount = st.agents.filter((a) => a.enabled).length;
      el("agentCount").textContent = activeCount + "/" + st.agents.length;

      for (const a of st.agents) {
        const item = document.createElement("div");
        item.className = "agent-item";
        const meta = document.createElement("div");
        meta.className = "agent-meta";
        const name = document.createElement("div");
        name.className = "agent-name";
        name.textContent = a.name + (a.username ? " (@" + a.username + ")" : "");
        const sub = document.createElement("div");
        sub.className = "agent-sub";
        sub.textContent = (a.adapterType || "mock") + " · " + (a.role || "");
        meta.append(name, sub);

        const btn = document.createElement("button");
        btn.textContent = a.enabled ? "🔊 Active" : "🔇 Muted";
        btn.onclick = async () => {
          await api("/api/agent/toggle", {
            method: "POST",
            body: JSON.stringify({ id: a.id, enabled: !a.enabled })
          });
          await refreshAll();
        };
        item.append(meta, btn);
        agentsBox.appendChild(item);
      }

      const rulesBox = el("rulesList");
      rulesBox.replaceChildren();
      (st.rules || []).forEach((r, idx) => {
        const item = document.createElement("div");
        item.className = "list-item";
        const txt = document.createElement("span");
        txt.textContent = (idx + 1) + ". " + r;
        const del = document.createElement("button");
        del.textContent = "×";
        del.onclick = async () => {
          await api("/api/config", { method: "POST", body: JSON.stringify({ delRuleIndex: idx }) });
          await refreshAll();
        };
        item.append(txt, del);
        rulesBox.appendChild(item);
      });

      const pinsBox = el("pinsList");
      pinsBox.replaceChildren();
      (st.pins || []).forEach((p, idx) => {
        const item = document.createElement("div");
        item.className = "list-item";
        const txt = document.createElement("span");
        txt.textContent = "📌 " + p.text;
        const del = document.createElement("button");
        del.textContent = "×";
        del.onclick = async () => {
          await api("/api/pin", {
            method: "POST",
            body: JSON.stringify({ chatId: activeChatId(), unpinIndex: idx + 1 })
          });
          await refreshAll();
        };
        item.append(txt, del);
        pinsBox.appendChild(item);
      });

      const notesBox = el("notesList");
      notesBox.replaceChildren();
      (st.notes || []).forEach((n) => {
        const item = document.createElement("div");
        item.className = "list-item";
        const txt = document.createElement("span");
        txt.textContent = "📝 " + n.title + " (" + n.slug + ".md)";
        item.appendChild(txt);
        notesBox.appendChild(item);
      });
    }

    async function refreshAll() {
      const chatId = activeChatId();
      const qs = chatId ? "?chatId=" + encodeURIComponent(chatId) : "";
      const st = await api("/api/state" + qs);
      renderState(st);
      if (chatId) {
        const hist = await api("/api/history?chatId=" + encodeURIComponent(chatId) + "&limit=40");
        el("timeline").replaceChildren();
        for (const entry of hist.entries || []) appendTimelineItem(entry);
      }
    }

    el("modeSelect").onchange = async (e) => {
      await api("/api/config", { method: "POST", body: JSON.stringify({ mode: e.target.value }) });
      await refreshAll();
    };
    el("turnsInput").onchange = async (e) => {
      const n = parseInt(e.target.value, 10);
      if (n >= 1 && n <= 20) {
        await api("/api/config", { method: "POST", body: JSON.stringify({ maxTurns: n }) });
      }
    };
    el("helloBtn").onclick = async () => {
      await api("/api/hello", { method: "POST", body: JSON.stringify({ chatId: activeChatId() }) });
    };
    el("stopBtn").onclick = async () => {
      await api("/stop", { method: "POST", body: JSON.stringify({ chatId: activeChatId() }) });
    };
    el("addRuleBtn").onclick = async () => {
      const v = el("newRuleInput").value.trim();
      if (!v) return;
      el("newRuleInput").value = "";
      await api("/api/config", { method: "POST", body: JSON.stringify({ addRule: v }) });
      await refreshAll();
    };
    el("addPinBtn").onclick = async () => {
      const v = el("newPinInput").value.trim();
      if (!v) return;
      el("newPinInput").value = "";
      await api("/api/pin", { method: "POST", body: JSON.stringify({ chatId: activeChatId(), text: v }) });
      await refreshAll();
    };
    el("composerForm").onsubmit = async (e) => {
      e.preventDefault();
      const text = el("msgInput").value.trim();
      const chatId = activeChatId();
      if (!text || !chatId) return;
      el("msgInput").value = "";
      await api("/incoming", {
        method: "POST",
        body: JSON.stringify({ chatId, from: el("fromInput").value.trim() || "User", text })
      });
    };

    function connectEvents() {
      const es = new EventSource("/events");
      es.onopen = () => {
        el("connDot").classList.add("live");
        el("statusText").textContent = "Live SSE connected";
      };
      es.onerror = () => {
        el("connDot").classList.remove("live");
        el("statusText").textContent = "Reconnecting...";
      };
      es.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "message") {
            appendTimelineItem(msg.payload);
          } else if (msg.type === "turn_pass") {
            appendTimelineItem({ speaker: msg.payload.agentName, role: "system", text: "[PASS]" });
          } else if (msg.type === "turn_error") {
            appendTimelineItem({ speaker: msg.payload.agentName, role: "system", text: "Error: " + msg.payload.error });
          } else if (msg.type === "state_change" || msg.type === "knowledge_change") {
            refreshAll().catch(() => {});
          }
        } catch {}
      };
    }

    refreshAll().then(connectEvents).catch((err) => {
      el("statusText").textContent = "Error: " + err.message;
    });
  </script>
</body>
</html>`;
}
