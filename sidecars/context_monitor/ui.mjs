/**
 * Self-contained HTML/CSS/JS Monitor UI for Antigravity Sidecar.
 *
 * Security invariants:
 * - Zero external network requests (no CDN scripts, no web fonts).
 * - Zero `eval`, `new Function`, or `innerHTML` with dynamic data.
 * - All DOM updates use `textContent` and `document.createElement`.
 */

export function renderMonitorHtml(viewMode = 'aux') {
  const isFull = viewMode === 'full';
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>My Context Monitor</title>
<style>
  :root {
    --bg: #0f1117;
    --card: #161922;
    --border: #252a38;
    --text: #e6eaf2;
    --muted: #8b95a7;
    --accent: #38bdf8;
    --ok: #22c55e;
    --warn: #f59e0b;
    --danger: #ef4444;
    --track: #222736;
  }
  @media (prefers-color-scheme: light) {
    :root {
      --bg: #f6f7f9;
      --card: #ffffff;
      --border: #e2e6ee;
      --text: #111827;
      --muted: #64748b;
      --accent: #0284c7;
      --ok: #16a34a;
      --warn: #d97706;
      --danger: #dc2626;
      --track: #e5e9f0;
    }
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: ${isFull ? '20px' : '12px'};
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 13px;
    line-height: 1.45;
    background: var(--bg);
    color: var(--text);
  }
  .wrap {
    max-width: ${isFull ? '920px' : '100%'};
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .title-row {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 600;
    font-size: 14px;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ok);
    flex-shrink: 0;
  }
  .dot.paused { background: var(--muted); }
  .dot.error { background: var(--danger); }
  .actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  button, select {
    background: var(--card);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 4px 8px;
    font-size: 12px;
    font-family: inherit;
    cursor: pointer;
  }
  button:hover, select:hover { border-color: var(--accent); }
  select {
    width: 100%;
    padding: 6px 8px;
    text-overflow: ellipsis;
  }
  .grid {
    display: grid;
    grid-template-columns: ${isFull ? 'repeat(2, minmax(0, 1fr))' : '1fr'};
    gap: 10px;
  }
  .card {
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .card.span-2 { grid-column: ${isFull ? 'span 2' : 'auto'}; }
  .card-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
  }
  .card-title {
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--muted);
  }
  .badge {
    font-size: 11px;
    color: var(--muted);
    background: var(--track);
    padding: 2px 7px;
    border-radius: 999px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 180px;
  }
  .hero {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }
  .pct {
    font-size: 28px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
  }
  .nums {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .nums .main { font-weight: 600; font-size: 13px; }
  .nums .sub { color: var(--muted); font-size: 11px; }
  .bar-track {
    width: 100%;
    height: 8px;
    background: var(--track);
    border-radius: 999px;
    overflow: hidden;
    display: flex;
  }
  .bar-fill {
    height: 100%;
    transition: width 0.25s ease;
    border-radius: 999px;
  }
  .stack-track {
    width: 100%;
    height: 6px;
    background: var(--track);
    border-radius: 999px;
    overflow: hidden;
    display: flex;
    gap: 1px;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
    font-size: 11px;
    color: var(--muted);
  }
  .legend-item {
    display: flex;
    align-items: center;
    gap: 5px;
    font-variant-numeric: tabular-nums;
  }
  .swatch {
    width: 7px;
    height: 7px;
    border-radius: 2px;
    flex-shrink: 0;
  }
  .kv-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .kv {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 8px 10px;
  }
  .kv-label { font-size: 11px; color: var(--muted); }
  .kv-val {
    font-size: 14px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    margin-top: 2px;
  }
  .kv-sub { font-size: 11px; color: var(--muted); margin-top: 1px; }
  .quota-list { display: flex; flex-direction: column; gap: 12px; }
  .quota-group { display: flex; flex-direction: column; gap: 8px; }
  .quota-group-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--text);
  }
  .quota-bucket {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .quota-left { display: flex; flex-direction: column; gap: 1px; }
  .quota-label { font-size: 12px; color: var(--muted); }
  .quota-reset { font-size: 11px; color: var(--muted); opacity: 0.8; }
  .quota-right {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .ring-svg { width: 18px; height: 18px; transform: rotate(-90deg); flex-shrink: 0; }
  .banner {
    background: rgba(239, 68, 68, 0.12);
    border: 1px solid var(--danger);
    color: var(--danger);
    border-radius: 8px;
    padding: 8px 10px;
    font-size: 12px;
    display: none;
  }
  .footer {
    display: flex;
    justify-content: space-between;
    color: var(--muted);
    font-size: 11px;
    padding: 0 2px;
  }
</style>
</head>
<body>
<div class="wrap">
  <div class="header">
    <div class="title-row">
      <span id="statusDot" class="dot"></span>
      <span>Context Monitor</span>
    </div>
    <div class="actions">
      <button id="toggleBtn" type="button">暂停</button>
      <button id="refreshBtn" type="button">刷新</button>
    </div>
  </div>

  <select id="convSelect" aria-label="Select conversation">
    <option value="">自动追踪当前活跃对话</option>
  </select>

  <div id="errorBanner" class="banner"></div>

  <div class="grid">
    <section class="card span-2">
      <div class="card-head">
        <span class="card-title">上下文窗口 (Context Window)</span>
        <span id="modelBadge" class="badge">—</span>
      </div>
      <div class="hero">
        <div id="ctxPct" class="pct">—%</div>
        <div class="nums">
          <div id="ctxUsedMax" class="main">— / —</div>
          <div id="ctxRemain" class="sub">剩余 —</div>
        </div>
      </div>
      <div class="bar-track">
        <div id="ctxBar" class="bar-fill" style="width:0%;background:var(--accent)"></div>
      </div>
      <div id="breakdownBar" class="stack-track"></div>
      <div id="breakdownLegend" class="legend"></div>
    </section>

    <section class="card">
      <div class="card-head">
        <span class="card-title">最近一轮 & 累计</span>
        <span id="turnCountBadge" class="badge">0 轮</span>
      </div>
      <div class="kv-grid">
        <div class="kv">
          <div class="kv-label">缓存命中率</div>
          <div id="cacheHitVal" class="kv-val">—</div>
          <div id="cacheReadSub" class="kv-sub">Cache Read: —</div>
        </div>
        <div class="kv">
          <div class="kv-label">本轮输入 / 输出</div>
          <div id="turnIoVal" class="kv-val">—</div>
          <div id="turnThinkSub" class="kv-sub">Thinking: —</div>
        </div>
        <div class="kv">
          <div class="kv-label">响应耗时</div>
          <div id="latencyVal" class="kv-val">—</div>
          <div id="latencySub" class="kv-sub">TTFT / Stream</div>
        </div>
        <div class="kv">
          <div class="kv-label">会话累计 Token</div>
          <div id="sessionTotalVal" class="kv-val">—</div>
          <div id="sessionTotalSub" class="kv-sub">含缓存读取</div>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="card-head">
        <span class="card-title">模型配额 (Quota)</span>
        <span id="planBadge" class="badge">—</span>
      </div>
      <div id="quotaList" class="quota-list"></div>
    </section>
  </div>

  <div class="footer">
    <span>100% 本地回环 · 零外网</span>
    <span id="updatedAt">等待数据…</span>
  </div>
</div>

<script>
(function() {
  const PALETTE = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#fb7185', '#94a3b8', '#f97316'];
  const el = (id) => document.getElementById(id);
  const sidecarApi = (typeof window.sidecar === 'object' && window.sidecar !== null) ? window.sidecar : null;

  let manualSelectedId = '';
  let hostConversationId = '';
  let paused = false;
  let timer = null;

  function readInitialHostConversationId() {
    if (sidecarApi && typeof sidecarApi.conversationId === 'string' && sidecarApi.conversationId.trim()) {
      return sidecarApi.conversationId.trim();
    }
    try {
      const params = new URLSearchParams(window.location.search || '');
      const fromUrl = params.get('conversationId') || params.get('cascadeId') || '';
      if (fromUrl.trim()) return fromUrl.trim();
    } catch (_) { /* ignore */ }
    return '';
  }

  function refreshHostConversationId() {
    if (sidecarApi && typeof sidecarApi.conversationId === 'string') {
      const next = sidecarApi.conversationId.trim();
      if (next && next !== hostConversationId) {
        hostConversationId = next;
        manualSelectedId = '';
        return true;
      }
    }
    return false;
  }

  hostConversationId = readInitialHostConversationId();

  if (sidecarApi && typeof sidecarApi.onConversationChange === 'function') {
    sidecarApi.onConversationChange((next) => {
      const nextId = typeof next === 'string'
        ? next.trim()
        : (next && typeof next === 'object' && typeof next.conversationId === 'string'
            ? next.conversationId.trim()
            : '');
      if (nextId && nextId !== hostConversationId) {
        hostConversationId = nextId;
        manualSelectedId = '';
        poll();
      }
    });
  }

  window.addEventListener('message', (event) => {
    if (!event || !event.data || typeof event.data !== 'object') return;
    const d = event.data;
    if (d.type === 'conversation-change' || d.type === 'active-conversation-change') {
      const cid = typeof d.conversationId === 'string'
        ? d.conversationId.trim()
        : (d.payload && typeof d.payload.conversationId === 'string' ? d.payload.conversationId.trim() : '');
      if (cid && cid !== hostConversationId) {
        hostConversationId = cid;
        manualSelectedId = '';
        poll();
      }
    }
  });

  function fmtTokens(n) {
    if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + 'M';
    if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
    return String(Math.round(n));
  }

  function fmtCountdown(iso) {
    if (!iso) return '';
    const diffMs = new Date(iso).getTime() - Date.now();
    if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Resets soon';
    const mins = Math.floor(diffMs / 60000);
    const hrs = Math.floor(mins / 60);
    const days = Math.floor(hrs / 24);
    if (days > 0) return 'Resets in ' + days + 'd ' + (hrs % 24) + 'h';
    if (hrs > 0) return 'Resets in ' + hrs + 'h ' + (mins % 60) + 'm';
    return 'Resets in ' + mins + 'm';
  }

  function barColor(pct) {
    if (pct >= 80) return 'var(--danger)';
    if (pct >= 60) return 'var(--warn)';
    return 'var(--accent)';
  }

  function quotaColor(remPct) {
    if (remPct <= 15) return 'var(--danger)';
    if (remPct <= 35) return 'var(--warn)';
    return 'var(--ok)';
  }

  function renderConversations(list, activeId) {
    const sel = el('convSelect');
    const prev = manualSelectedId;
    while (sel.firstChild) sel.removeChild(sel.firstChild);

    const autoOpt = document.createElement('option');
    autoOpt.value = '';
    const activeObj = list.find((c) => c.id === activeId);
    autoOpt.textContent = activeObj
      ? '跟随当前对话: ' + activeObj.summary
      : (activeId ? '跟随当前对话: ' + activeId.slice(0, 8) : '跟随当前对话');
    sel.appendChild(autoOpt);

    for (const c of list) {
      const opt = document.createElement('option');
      opt.value = c.id;
      const prefix = c.status === 'CASCADE_RUN_STATUS_RUNNING' ? '● ' : '';
      opt.textContent = prefix + c.summary + ' (' + c.stepCount + '步)';
      sel.appendChild(opt);
    }
    sel.value = prev;
  }

  function renderBreakdown(groups, total) {
    const bar = el('breakdownBar');
    const legend = el('breakdownLegend');
    while (bar.firstChild) bar.removeChild(bar.firstChild);
    while (legend.firstChild) legend.removeChild(legend.firstChild);

    if (!Array.isArray(groups) || groups.length === 0 || !total) return;

    groups.forEach((g, idx) => {
      const color = PALETTE[idx % PALETTE.length];
      const pct = Math.max(0.5, (g.tokens / total) * 100);

      const seg = document.createElement('div');
      seg.style.width = pct + '%';
      seg.style.background = color;
      seg.title = g.name + ': ' + fmtTokens(g.tokens);
      bar.appendChild(seg);

      const item = document.createElement('span');
      item.className = 'legend-item';
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = color;
      const txt = document.createElement('span');
      txt.textContent = g.name + ' ' + fmtTokens(g.tokens);
      item.appendChild(sw);
      item.appendChild(txt);
      legend.appendChild(item);
    });
  }

  function createRingSvg(remPct, color) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'ring-svg');
    svg.setAttribute('viewBox', '0 0 20 20');

    const r = 7.5;
    const c = 2 * Math.PI * r;
    const offset = c * (1 - Math.max(0, Math.min(100, remPct)) / 100);

    const bg = document.createElementNS(ns, 'circle');
    bg.setAttribute('cx', '10');
    bg.setAttribute('cy', '10');
    bg.setAttribute('r', String(r));
    bg.setAttribute('fill', 'none');
    bg.setAttribute('stroke', 'var(--track)');
    bg.setAttribute('stroke-width', '2.2');

    const fg = document.createElementNS(ns, 'circle');
    fg.setAttribute('cx', '10');
    fg.setAttribute('cy', '10');
    fg.setAttribute('r', String(r));
    fg.setAttribute('fill', 'none');
    fg.setAttribute('stroke', color);
    fg.setAttribute('stroke-width', '2.2');
    fg.setAttribute('stroke-linecap', 'round');
    fg.setAttribute('stroke-dasharray', c.toFixed(2));
    fg.setAttribute('stroke-dashoffset', offset.toFixed(2));

    svg.appendChild(bg);
    svg.appendChild(fg);
    return svg;
  }

  function renderQuotas(groups) {
    const box = el('quotaList');
    while (box.firstChild) box.removeChild(box.firstChild);

    if (!Array.isArray(groups) || groups.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'kv-sub';
      empty.textContent = '暂无配额数据';
      box.appendChild(empty);
      return;
    }

    for (const g of groups) {
      const groupEl = document.createElement('div');
      groupEl.className = 'quota-group';

      const title = document.createElement('div');
      title.className = 'quota-group-title';
      title.textContent = g.displayName || 'Models';
      groupEl.appendChild(title);

      for (const b of (g.buckets || [])) {
        const remPct = Math.floor(b.remainingFraction * 100);
        const row = document.createElement('div');
        row.className = 'quota-bucket';

        const left = document.createElement('div');
        left.className = 'quota-left';
        const lbl = document.createElement('div');
        lbl.className = 'quota-label';
        lbl.textContent = b.label || 'Limit';
        left.appendChild(lbl);

        if (b.resetTime && remPct < 100) {
          const rst = document.createElement('div');
          rst.className = 'quota-reset';
          rst.textContent = fmtCountdown(b.resetTime);
          left.appendChild(rst);
        }

        const right = document.createElement('div');
        right.className = 'quota-right';
        const pctTxt = document.createElement('span');
        pctTxt.textContent = remPct + '% left';
        right.appendChild(pctTxt);
        right.appendChild(createRingSvg(remPct, quotaColor(remPct)));

        row.appendChild(left);
        row.appendChild(right);
        groupEl.appendChild(row);
      }

      box.appendChild(groupEl);
    }
  }

  function renderSnapshot(data) {
    const dot = el('statusDot');
    const banner = el('errorBanner');

    if (!data.ok) {
      dot.className = 'dot error';
      banner.style.display = 'block';
      banner.textContent = '读取失败: ' + (data.error || 'Unknown error');
      return;
    }

    dot.className = paused ? 'dot paused' : 'dot';
    banner.style.display = 'none';

    renderConversations(data.conversations || [], data.activeConversationId);

    const ctx = data.context;
    if (ctx && ctx.maxTokens > 0) {
      const pct = ctx.usagePct ?? 0;
      el('ctxPct').textContent = pct.toFixed(1) + '%';
      el('ctxPct').style.color = barColor(pct);
      el('ctxUsedMax').textContent = fmtTokens(ctx.usedTokens) + ' / ' + fmtTokens(ctx.maxTokens);
      el('ctxRemain').textContent = '剩余 ' + fmtTokens(ctx.remainingTokens) + ' tokens';
      el('ctxBar').style.width = Math.min(100, pct).toFixed(1) + '%';
      el('ctxBar').style.background = barColor(pct);
      renderBreakdown(ctx.breakdown, ctx.usedTokens);
    } else {
      el('ctxPct').textContent = '—%';
      el('ctxUsedMax').textContent = '暂无上下文数据';
      el('ctxRemain').textContent = '发送一条消息后自动显示';
      el('ctxBar').style.width = '0%';
      renderBreakdown([], 0);
    }

    const turn = data.latestTurn;
    const tot = data.sessionTotals;
    el('modelBadge').textContent = turn?.model || '—';
    el('turnCountBadge').textContent = (tot?.callCount || 0) + ' 次调用';
    el('planBadge').textContent = data.planName || 'Local';

    if (turn) {
      el('cacheHitVal').textContent =
        turn.cacheHitRate !== null ? turn.cacheHitRate.toFixed(1) + '%' : '0%';
      el('cacheReadSub').textContent = 'Cache Read: ' + fmtTokens(turn.cacheReadTokens);
      el('turnIoVal').textContent =
        fmtTokens(turn.inputTokens) + ' / ' + fmtTokens(turn.outputTokens);
      el('turnThinkSub').textContent = 'Thinking: ' + fmtTokens(turn.thinkingTokens);
      const ttft = turn.ttftSec !== null ? turn.ttftSec.toFixed(1) + 's' : '—';
      const stream = turn.streamingSec !== null ? turn.streamingSec.toFixed(1) + 's' : '—';
      el('latencyVal').textContent = ttft + ' / ' + stream;
    }

    if (tot) {
      const allSum = tot.inputTokens + tot.cacheReadTokens + tot.outputTokens;
      el('sessionTotalVal').textContent = fmtTokens(allSum);
      el('sessionTotalSub').textContent =
        '新输入 ' + fmtTokens(tot.inputTokens) + ' · 输出 ' + fmtTokens(tot.outputTokens);
    }

    renderQuotas(data.quotaGroups || []);
    el('updatedAt').textContent = '更新于 ' + new Date(data.timestamp).toLocaleTimeString();
  }

  async function poll() {
    try {
      refreshHostConversationId();
      const targetId = manualSelectedId || hostConversationId;
      const q = targetId ? '?cascadeId=' + encodeURIComponent(targetId) : '';
      const res = await fetch('/api/snapshot' + q, { cache: 'no-store' });
      const data = await res.json();
      renderSnapshot(data);
    } catch (err) {
      renderSnapshot({ ok: false, error: err?.message || 'Network error' });
    }
  }

  function startTimer() {
    if (timer) clearInterval(timer);
    timer = setInterval(() => {
      if (!paused && !document.hidden) poll();
    }, 3000);
  }

  el('convSelect').addEventListener('change', (ev) => {
    manualSelectedId = ev.target.value || '';
    poll();
  });

  el('refreshBtn').addEventListener('click', () => poll());

  el('toggleBtn').addEventListener('click', () => {
    paused = !paused;
    el('toggleBtn').textContent = paused ? '恢复' : '暂停';
    el('statusDot').className = paused ? 'dot paused' : 'dot';
    if (!paused) poll();
  });

  window.addEventListener('focus', () => {
    if (refreshHostConversationId() || (!document.hidden && !paused)) poll();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !paused) poll();
  });

  poll();
  startTimer();
})();
</script>
</body>
</html>`;
}
