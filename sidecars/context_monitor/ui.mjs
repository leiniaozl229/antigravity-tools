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
    --hm-0: #232733;
    --hm-1: #0c3b6e;
    --hm-2: #07599e;
    --hm-3: #1d8cf8;
    --hm-4: #7dd3fc;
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
      --hm-0: #e7ebf2;
      --hm-1: #bae6fd;
      --hm-2: #38bdf8;
      --hm-3: #0284c7;
      --hm-4: #0369a1;
    }
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 14px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 13px;
    line-height: 1.45;
    background: var(--bg);
    color: var(--text);
    -webkit-font-smoothing: antialiased;
  }
  .wrap {
    max-width: 960px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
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
    box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.14);
  }
  .dot.paused { background: var(--muted); box-shadow: none; }
  .dot.error { background: var(--danger); box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.16); }
  .actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  button, select {
    background: var(--card);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 5px 10px;
    font-size: 12px;
    font-family: inherit;
    cursor: pointer;
    transition: border-color 0.15s ease, background-color 0.15s ease;
  }
  button:hover, select:hover { border-color: var(--accent); }
  select {
    width: 100%;
    padding: 8px 10px;
    text-overflow: ellipsis;
  }
  .grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 12px;
  }
  .card {
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .card.span-2 { grid-column: auto; }
  .card-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  .card-title {
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.02em;
    color: var(--muted);
  }
  .badge {
    font-size: 11px;
    color: var(--muted);
    background: var(--track);
    padding: 2px 8px;
    border-radius: 999px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 190px;
  }
  .hero {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }
  .pct {
    font-size: 30px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.025em;
    line-height: 1.1;
  }
  .nums {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .nums .main { font-weight: 600; font-size: 13px; }
  .nums .sub { color: var(--muted); font-size: 11px; margin-top: 2px; }
  .bar-track {
    width: 100%;
    height: 8px;
    background: var(--track);
    border-radius: 999px;
    overflow: hidden;
    display: flex;
    gap: 1px;
  }
  .bar-seg {
    height: 100%;
    min-width: 2px;
    transition: width 0.25s ease;
  }
  .breakdown-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: 2px;
  }
  .bd-row-wrap {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .bd-row {
    display: grid;
    grid-template-columns: minmax(125px, 165px) 1fr 104px;
    align-items: center;
    gap: 10px;
    font-size: 12px;
    padding: 3px 4px;
    border-radius: 6px;
  }
  .bd-row.expandable { cursor: pointer; }
  .bd-row.expandable:hover { background: var(--bg); }
  .bd-name {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
    color: var(--text);
  }
  .bd-name-txt {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .bd-chev {
    font-size: 10px;
    color: var(--muted);
    transition: transform 0.15s ease;
    flex-shrink: 0;
  }
  .bd-chev.open { transform: rotate(90deg); }
  .bd-bar-track {
    width: 100%;
    height: 6px;
    background: var(--track);
    border-radius: 999px;
    overflow: hidden;
  }
  .bd-bar-fill {
    height: 100%;
    border-radius: 999px;
    min-width: 2px;
  }
  .bd-val {
    font-size: 11px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    text-align: right;
    white-space: nowrap;
  }
  .bd-row.free .bd-name { color: var(--muted); }
  .bd-children {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 4px 6px 6px 20px;
    margin-bottom: 2px;
    border-left: 2px solid var(--border);
    margin-left: 8px;
  }
  .bd-child {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    font-size: 11px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .bd-child-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .swatch {
    width: 8px;
    height: 8px;
    border-radius: 2px;
    flex-shrink: 0;
  }
  .kv-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .kv {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 10px 12px;
  }
  .kv.span-2 { grid-column: span 2; }
  .kv-label { font-size: 11px; color: var(--muted); }
  .kv-val {
    font-size: 15px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    margin-top: 4px;
  }
  .kv-sub { font-size: 11px; color: var(--muted); margin-top: 2px; }
  .quota-list { display: flex; flex-direction: column; gap: 14px; }
  .quota-group { display: flex; flex-direction: column; gap: 10px; }
  .quota-group + .quota-group {
    padding-top: 12px;
    border-top: 1px solid var(--border);
  }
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
  .quota-left { display: flex; flex-direction: column; gap: 2px; }
  .quota-label { font-size: 12px; color: var(--muted); }
  .quota-reset { font-size: 11px; color: var(--muted); opacity: 0.78; }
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
  .tabs {
    display: inline-flex;
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 9px;
    padding: 2px;
    gap: 2px;
  }
  .tab-btn {
    border: 0;
    background: transparent;
    color: var(--muted);
    padding: 4px 12px;
    border-radius: 7px;
    font-size: 12px;
    font-weight: 500;
  }
  .tab-btn.active {
    background: var(--track);
    color: var(--text);
    font-weight: 600;
  }
  .tab-panel { display: none; flex-direction: column; gap: 12px; }
  .tab-panel.active { display: flex; }
  .kpi-strip {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 12px;
    overflow: hidden;
  }
  .kpi-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 14px 8px;
  }
  .kpi-item:nth-child(1),
  .kpi-item:nth-child(2),
  .kpi-item:nth-child(3) {
    border-bottom: 1px solid var(--border);
  }
  .kpi-item:nth-child(1),
  .kpi-item:nth-child(2),
  .kpi-item:nth-child(4),
  .kpi-item:nth-child(5) {
    border-right: 1px solid var(--border);
  }
  .kpi-val {
    font-size: 16px;
    font-weight: 700;
    color: var(--text);
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.015em;
    white-space: nowrap;
  }
  .kpi-item:nth-child(1) .kpi-val,
  .kpi-item:nth-child(2) .kpi-val,
  .kpi-item:nth-child(3) .kpi-val {
    font-size: 18px;
  }
  .kpi-label {
    font-size: 11px;
    color: var(--muted);
    margin-top: 4px;
    white-space: nowrap;
  }
  .mode-switch {
    display: inline-flex;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 2px;
    gap: 2px;
  }
  .mode-btn {
    border: 0;
    background: transparent;
    padding: 3px 9px;
    border-radius: 5px;
    font-size: 11px;
    color: var(--muted);
    cursor: pointer;
  }
  .mode-btn.active {
    background: var(--track);
    color: var(--text);
    font-weight: 600;
  }
  .hm-scroll {
    overflow-x: auto;
    padding-bottom: 6px;
    scrollbar-width: thin;
    scrollbar-color: var(--border) transparent;
  }
  .hm-scroll::-webkit-scrollbar { height: 5px; }
  .hm-scroll::-webkit-scrollbar-track { background: transparent; }
  .hm-scroll::-webkit-scrollbar-thumb { background: var(--border); border-radius: 999px; }
  .hm-inner {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 780px;
    width: 100%;
    padding: 4px 4px 0 4px;
  }
  .hm-tooltip {
    position: fixed;
    z-index: 9999;
    pointer-events: none;
    background: var(--card);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 5px 9px;
    font-size: 11px;
    line-height: 1.35;
    white-space: nowrap;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.32);
    opacity: 0;
    transition: opacity 0.08s ease;
    font-variant-numeric: tabular-nums;
  }
  .hm-tooltip.show { opacity: 1; }
  .hm-grid {
    display: grid;
    grid-auto-flow: column;
    grid-template-rows: repeat(7, 1fr);
    grid-template-columns: repeat(53, minmax(12px, 1fr));
    gap: 4px;
    align-items: center;
    justify-items: center;
    width: 100%;
  }
  .hm-dot {
    width: 100%;
    max-width: 15px;
    aspect-ratio: 1 / 1;
    border-radius: 50%;
    background: var(--hm-0);
    cursor: pointer;
    transition: transform 0.12s ease, box-shadow 0.12s ease;
  }
  .hm-dot:hover { transform: scale(1.22); }
  .hm-dot.selected {
    box-shadow: 0 0 0 2px var(--text);
    transform: scale(1.16);
  }
  .hm-dot.lv-1 { background: var(--hm-1); }
  .hm-dot.lv-2 { background: var(--hm-2); }
  .hm-dot.lv-3 { background: var(--hm-3); }
  .hm-dot.lv-4 { background: var(--hm-4); }
  .hm-dot.lv-future { opacity: 0; pointer-events: none; cursor: default; }
  .hm-weekly {
    display: grid;
    grid-auto-flow: column;
    grid-template-columns: repeat(53, minmax(12px, 1fr));
    gap: 4px;
    height: 128px;
    align-items: end;
    width: 100%;
  }
  .hm-wcol {
    display: flex;
    align-items: flex-end;
    justify-content: center;
    height: 100%;
    width: 100%;
  }
  .hm-wbar {
    width: 70%;
    max-width: 11px;
    min-height: 7px;
    border-radius: 999px;
    background: var(--hm-0);
    cursor: pointer;
    transition: opacity 0.12s ease, box-shadow 0.12s ease;
  }
  .hm-wbar:hover { opacity: 0.85; }
  .hm-wbar.selected { box-shadow: 0 0 0 2px var(--text); }
  .model-scope-wrap {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .scope-reset-btn {
    padding: 2px 8px;
    font-size: 11px;
    border-radius: 999px;
  }
  .scope-reset-btn.active {
    border-color: var(--accent);
    color: var(--accent);
  }
  .swarm-split-note {
    font-size: 11px;
    color: var(--muted);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 6px 10px;
    margin-top: -4px;
    font-variant-numeric: tabular-nums;
  }
  .bd-row.model-row {
    grid-template-columns: minmax(145px, 205px) 1fr 142px;
  }
  .pricing-panel {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 10px 12px;
    display: none;
    flex-direction: column;
    gap: 8px;
  }
  .pricing-panel.open { display: flex; }
  .pricing-grid {
    display: grid;
    grid-template-columns: minmax(120px, 1fr) 64px 64px 64px;
    gap: 6px 8px;
    align-items: center;
    font-size: 11px;
  }
  .pricing-head {
    color: var(--muted);
    font-weight: 600;
  }
  .pricing-input {
    width: 100%;
    background: var(--card);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 3px 6px;
    font-size: 11px;
    font-family: inherit;
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .pricing-input:focus {
    outline: none;
    border-color: var(--accent);
  }
  .pricing-actions {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding-top: 4px;
    border-top: 1px solid var(--border);
  }
  .pricing-note {
    font-size: 11px;
    color: var(--muted);
  }
  .hm-wbar.lv-1 { background: var(--hm-1); }
  .hm-wbar.lv-2 { background: var(--hm-2); }
  .hm-wbar.lv-3 { background: var(--hm-3); }
  .hm-wbar.lv-4 { background: var(--hm-4); }
  .hm-months {
    position: relative;
    height: 16px;
    font-size: 11px;
    color: var(--muted);
  }
  .hm-month-lbl {
    position: absolute;
    top: 0;
    white-space: nowrap;
  }
  .hm-meta {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    font-size: 11px;
    color: var(--muted);
    padding-top: 8px;
    border-top: 1px solid var(--border);
  }
  #hmHoverInfo {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .hm-scale {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }
  .hm-scale .hm-dot { width: 8px; height: 8px; }
  .hm-scale .hm-dot:hover { transform: none; }
  @media (min-width: 680px) {
    body { padding: 22px 24px; }
    .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .card.span-2 { grid-column: span 2; }
    .quota-list {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 20px;
    }
    .quota-group + .quota-group {
      padding-top: 0;
      border-top: none;
      padding-left: 20px;
      border-left: 1px solid var(--border);
    }
    .kpi-strip { grid-template-columns: repeat(6, minmax(0, 1fr)); }
    .kpi-item,
    .kpi-item:nth-child(1),
    .kpi-item:nth-child(2),
    .kpi-item:nth-child(3),
    .kpi-item:nth-child(4),
    .kpi-item:nth-child(5),
    .kpi-item:nth-child(6) {
      grid-column: span 1;
      border-bottom: none;
      border-right: 1px solid var(--border);
      padding: 16px 10px;
    }
    .kpi-item:last-child { border-right: none; }
    .kpi-val,
    .kpi-item:nth-child(1) .kpi-val,
    .kpi-item:nth-child(2) .kpi-val,
    .kpi-item:nth-child(3) .kpi-val {
      font-size: 18px;
    }
  }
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
      <div class="tabs" role="tablist">
        <button id="tabLive" class="tab-btn active" type="button" role="tab" data-i18n="tabLive">实时监控</button>
        <button id="tabStats" class="tab-btn" type="button" role="tab" data-i18n="tabStats">Token 统计</button>
      </div>
    </div>
    <div class="actions">
      <button id="langBtn" type="button" title="Switch language">EN</button>
      <button id="toggleBtn" type="button">暂停</button>
      <button id="refreshBtn" type="button" data-i18n="refresh">刷新</button>
    </div>
  </div>

  <div id="errorBanner" class="banner"></div>

  <div id="panelLive" class="tab-panel active">
  <select id="convSelect" aria-label="Select conversation">
    <option value="">自动追踪当前活跃对话</option>
  </select>

  <div class="grid">
    <section class="card span-2">
      <div class="card-head">
        <span class="card-title" data-i18n="ctxTitle">上下文窗口</span>
        <span id="modelBadge" class="badge">—</span>
      </div>
      <div class="hero">
        <div id="ctxPct" class="pct">—%</div>
        <div class="nums">
          <div id="ctxUsedMax" class="main">— / —</div>
          <div id="ctxRemain" class="sub">—</div>
        </div>
      </div>
      <div id="breakdownBar" class="bar-track"></div>
      <div id="breakdownLegend" class="breakdown-list"></div>
    </section>

    <section class="card">
      <div class="card-head">
        <span class="card-title" data-i18n="latestTurn">最近一轮</span>
        <span id="turnModelBadge" class="badge">—</span>
      </div>
      <div class="kv-grid">
        <div class="kv">
          <div class="kv-label" data-i18n="turnCacheHit">本轮缓存命中率</div>
          <div id="cacheHitVal" class="kv-val">—</div>
          <div id="cacheReadSub" class="kv-sub">—</div>
        </div>
        <div class="kv">
          <div class="kv-label" data-i18n="turnLatency">响应耗时</div>
          <div id="latencyVal" class="kv-val">—</div>
          <div class="kv-sub" data-i18n="turnLatencySub">首字 / 流式</div>
        </div>
        <div class="kv">
          <div class="kv-label" data-i18n="turnInput">本轮新输入</div>
          <div id="turnInputVal" class="kv-val">—</div>
          <div class="kv-sub" data-i18n="uncachedSub">未命中缓存</div>
        </div>
        <div class="kv">
          <div class="kv-label" data-i18n="turnOutput">本轮输出</div>
          <div id="turnOutputVal" class="kv-val">—</div>
          <div id="turnThinkSub" class="kv-sub">—</div>
        </div>
        <div class="kv span-2">
          <div class="kv-label" data-i18n="turnSpeed">本轮速度</div>
          <div id="turnSpeedVal" class="kv-val">—</div>
          <div id="turnSpeedSub" class="kv-sub">—</div>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="card-head">
        <span class="card-title" data-i18n="sessionTotals">会话累计</span>
        <div class="model-scope-wrap">
          <button id="swarmScopeBtn" class="scope-reset-btn active" type="button" style="display:none">含子代理</button>
          <span id="turnCountBadge" class="badge">—</span>
        </div>
      </div>
      <div id="swarmSplitNote" class="swarm-split-note" style="display:none"></div>
      <div class="kv-grid">
        <div class="kv">
          <div class="kv-label" data-i18n="sessionCacheHit">累计缓存命中率</div>
          <div id="sessionCacheHitVal" class="kv-val">—</div>
          <div id="sessionCacheReadSub" class="kv-sub">—</div>
        </div>
        <div class="kv">
          <div class="kv-label" data-i18n="sessionTotal">累计总 Token</div>
          <div id="sessionTotalVal" class="kv-val">—</div>
          <div id="sessionTotalSub" class="kv-sub" data-i18n="inclCacheSub">含缓存读取</div>
        </div>
        <div class="kv">
          <div class="kv-label" data-i18n="sessionInput">累计新输入</div>
          <div id="sessionInputVal" class="kv-val">—</div>
          <div class="kv-sub" data-i18n="uncachedSub">未命中缓存</div>
        </div>
        <div class="kv">
          <div class="kv-label" data-i18n="sessionOutput">累计输出</div>
          <div id="sessionOutputVal" class="kv-val">—</div>
          <div id="sessionThinkSub" class="kv-sub">—</div>
        </div>
        <div class="kv span-2">
          <div class="kv-label" data-i18n="sessionSpeed">会话均速</div>
          <div id="sessionSpeedVal" class="kv-val">—</div>
          <div id="sessionSpeedSub" class="kv-sub">—</div>
        </div>
      </div>
    </section>

    <section class="card span-2">
      <div class="card-head">
        <span class="card-title" data-i18n="quotaTitle">模型配额</span>
        <span id="planBadge" class="badge">—</span>
      </div>
      <div id="quotaList" class="quota-list"></div>
    </section>
  </div>
  </div>

  <div id="panelStats" class="tab-panel">
    <section class="kpi-strip">
      <div class="kpi-item">
        <div id="kpiTotalTokens" class="kpi-val">—</div>
        <div class="kpi-label" data-i18n="kpiTotal">累计 Token</div>
      </div>
      <div class="kpi-item">
        <div id="kpiGlobalCacheHit" class="kpi-val">—</div>
        <div class="kpi-label" data-i18n="kpiCacheHit">全局缓存命中率</div>
      </div>
      <div class="kpi-item">
        <div id="kpiPeakTokens" class="kpi-val">—</div>
        <div class="kpi-label" data-i18n="kpiPeak">单日峰值</div>
      </div>
      <div class="kpi-item">
        <div id="kpiLongestTask" class="kpi-val">—</div>
        <div class="kpi-label" data-i18n="kpiLongestTask">最长任务用时</div>
      </div>
      <div class="kpi-item">
        <div id="kpiLongestStreak" class="kpi-val">—</div>
        <div class="kpi-label" data-i18n="kpiLongestStreak">最长连续天数</div>
      </div>
      <div class="kpi-item">
        <div id="kpiCurrentStreak" class="kpi-val">—</div>
        <div class="kpi-label" data-i18n="kpiCurrentStreak">当前连续天数</div>
      </div>
    </section>

    <section class="card">
      <div class="card-head">
        <span style="font-weight:600;font-size:13px;" data-i18n="tokenActivity">Token 活动</span>
        <div class="mode-switch">
          <button id="modeDaily" class="mode-btn active" type="button" data-i18n="modeDaily">每天</button>
          <button id="modeWeekly" class="mode-btn" type="button" data-i18n="modeWeekly">每周</button>
        </div>
      </div>
      <div id="hmScroll" class="hm-scroll">
        <div class="hm-inner">
          <div id="hmCanvas"></div>
          <div id="hmMonths" class="hm-months"></div>
        </div>
      </div>
      <div class="hm-meta">
        <span id="hmHoverInfo" data-i18n="hmHoverDaily">悬停查看详情，点击筛选模型分布</span>
        <span class="hm-scale">
          <span data-i18n="less">少</span>
          <span class="hm-dot"></span>
          <span class="hm-dot lv-1"></span>
          <span class="hm-dot lv-2"></span>
          <span class="hm-dot lv-3"></span>
          <span class="hm-dot lv-4"></span>
          <span data-i18n="more">多</span>
        </span>
      </div>
    </section>

    <section class="card">
      <div class="card-head">
        <span class="card-title" data-i18n="modelBreakdownTitle">模型用量与计费</span>
        <div class="model-scope-wrap">
          <span id="modelScopeBadge" class="badge">全部累计</span>
          <button id="modelScopeReset" class="scope-reset-btn" type="button" style="display:none" data-i18n="resetScope">查看全部</button>
          <button id="pricingToggleBtn" class="scope-reset-btn" type="button" data-i18n="pricingBtn">单价</button>
        </div>
      </div>
      <div id="pricingPanel" class="pricing-panel">
        <div id="pricingGrid" class="pricing-grid"></div>
        <div class="pricing-actions">
          <span class="pricing-note" data-i18n="pricingNote">参考 API 单价（USD / 1M tokens）</span>
          <div class="model-scope-wrap">
            <button id="pricingResetBtn" class="scope-reset-btn" type="button" data-i18n="pricingReset">恢复默认</button>
            <button id="pricingSaveBtn" class="scope-reset-btn" type="button" data-i18n="pricingSave">保存</button>
          </div>
        </div>
      </div>
      <div class="kv-grid">
        <div class="kv">
          <div class="kv-label" data-i18n="estApiCost">估算 API 费用</div>
          <div id="scopeCostVal" class="kv-val">—</div>
          <div id="scopeCostSub" class="kv-sub">—</div>
        </div>
        <div class="kv">
          <div class="kv-label" data-i18n="cacheSaved">缓存已节省</div>
          <div id="scopeSavedVal" class="kv-val" style="color:var(--ok)">—</div>
          <div id="modelScopeCacheMeta" class="kv-sub">—</div>
        </div>
      </div>
      <div id="modelScopeSwarmMeta" class="swarm-split-note" style="display:none;margin-top:0"></div>
      <div id="modelBreakdownBar" class="bar-track"></div>
      <div id="modelBreakdownList" class="breakdown-list"></div>
    </section>
  </div>

  <div class="footer">
    <span data-i18n="footerLocal">100% 本地回环 · 零外网</span>
    <span id="updatedAt" data-i18n="waiting">等待数据…</span>
  </div>
</div>
<div id="hmTooltip" class="hm-tooltip"></div>

<script>
(function() {
  const PALETTE = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#fb7185', '#f97316', '#94a3b8', '#2dd4bf', '#818cf8'];
  const el = (id) => document.getElementById(id);
  const sidecarApi = (typeof window.sidecar === 'object' && window.sidecar !== null) ? window.sidecar : null;

  let manualSelectedId = '';
  let hostConversationId = '';
  let paused = false;
  let timer = null;
  let activeTab = 'live';
  let heatmapMode = 'daily';
  let includeSwarmTotals = true;
  let lastSnapshotData = null;
  let lastStatsData = null;
  let selectedStatsPeriod = null;
  const expandedBreakdownKeys = new Set();
  const expandedModelKeys = new Set();

  const I18N = {
    zh: {
      tabLive: '实时监控',
      tabStats: 'Token 统计',
      pause: '暂停',
      resume: '恢复',
      refresh: '刷新',
      langSwitch: 'EN',
      ctxTitle: '上下文窗口',
      latestTurn: '最近一轮',
      sessionTotals: '会话累计',
      quotaTitle: '模型配额',
      turnCacheHit: '本轮缓存命中率',
      turnLatency: '响应耗时',
      turnLatencySub: '首字 / 流式',
      turnInput: '本轮新输入',
      turnOutput: '本轮输出',
      turnSpeed: '本轮速度',
      sessionCacheHit: '累计缓存命中率',
      sessionTotal: '累计总 Token',
      sessionInput: '累计新输入',
      sessionOutput: '累计输出',
      sessionSpeed: '会话均速',
      uncachedSub: '未命中缓存',
      inclCacheSub: '含缓存读取',
      cacheReadPrefix: '缓存读取: ',
      thinkingPrefix: '思考: ',
      speedSubEmpty: '输出 / 流式耗时',
      speedTooShort: '本轮流式耗时过短',
      avgSpeedSubEmpty: '累计有效流式输出',
      avgSpeedNoData: '暂无有效流式统计',
      totalOutPrefix: '累计输出 ',
      followConv: '跟随当前对话',
      stepsUnit: '步',
      childrenBadgeFmt: (n) => n + '子代理',
      inclSwarmBtn: '含子代理',
      mainOnlyBtn: '仅主对话',
      swarmSplitFmt: (mainTok, childCnt, childTok, pct, running) =>
        '主对话 ' + mainTok + ' + ' + childCnt + ' 子代理 ' + childTok + ' (' + pct + '%)' + (running > 0 ? ' · ' + running + ' 运行中' : ''),
      statsSwarmSplitFmt: (mainTok, subTok, pct) =>
        '主对话 ' + mainTok + ' + Swarm/子代理 ' + subTok + ' (' + pct + '%)',
      callsUnit: ' 次调用',
      remainPrefix: '剩余 ',
      noCtxData: '暂无上下文数据',
      noCtxHint: '发送一条消息后自动显示',
      freeSpace: '剩余可用空间',
      noQuotaData: '暂无配额数据',
      weeklyLimit: '每周限额',
      fiveHourLimit: '5 小时限额',
      limitFallback: '限额',
      resetsSoon: '即将重置',
      leftFmt: (p) => '剩余 ' + p + '%',
      resetDaysFmt: (d, h) => d + ' 天 ' + h + ' 小时后重置',
      resetHrsFmt: (h, m) => h + ' 小时 ' + m + ' 分后重置',
      resetMinsFmt: (m) => m + ' 分钟后重置',
      kpiTotal: '累计 Token',
      kpiCacheHit: '全局缓存命中率',
      kpiPeak: '单日峰值',
      kpiLongestTask: '最长任务用时',
      kpiLongestStreak: '最长连续天数',
      kpiCurrentStreak: '当前连续天数',
      daysUnit: ' 天',
      tokenActivity: 'Token 活动',
      modeDaily: '每天',
      modeWeekly: '每周',
      hmHoverDaily: '悬停查看详情，点击筛选当日模型分布',
      hmHoverWeekly: '悬停查看详情，点击筛选当周模型分布',
      modelBreakdownTitle: '模型用量与计费',
      allTimeScope: '全部累计',
      resetScope: '查看全部',
      pricingBtn: '单价',
      pricingNote: '参考 API 单价（USD / 1M tokens）',
      pricingReset: '恢复默认',
      pricingSave: '保存',
      pricingColModel: '模型',
      pricingColIn: '输入',
      pricingColCache: '缓存',
      pricingColOut: '输出',
      estApiCost: '估算 API 费用',
      cacheSaved: '缓存已节省',
      noModelData: '该时段无使用记录',
      sessionCostSubFmt: (cost) => '含缓存 · 约 ' + cost,
      scopeCostSubFmt: (inp, cac, out) => '输入 ' + inp + ' · 缓存 ' + cac + ' · 输出 ' + out,
      scopeCacheFmt: (pct, cac, inp) =>
        '命中率 ' + pct + ' · 缓存 ' + cac + ' / 新输入 ' + inp,
      modelDetailFmt: (pct, rateStr, inpC, cacC, outC, savedC, calls) =>
        '命中率 ' + pct + ' · 单价 ' + rateStr + ' · 输入 ' + inpC + ' + 缓存 ' + cacC + ' + 输出 ' + outC + ' · 省 ' + savedC + ' · ' + calls + ' 次',
      noUsage: '无使用记录',
      hmDayDetail: (date, tot, cost, hit, inp, cac, out) =>
        date + ' · ' + tot + ' · 约 ' + cost + ' · 命中率 ' + hit + '（输入 ' + inp + ' / 缓存 ' + cac + ' / 输出 ' + out + '）',
      hmWeekDetail: (range, tot, cost, hit, days) =>
        range + ' · ' + tot + ' · 约 ' + cost + ' · 命中率 ' + hit + '（活跃 ' + days + ' 天）',
      less: '少',
      more: '多',
      footerLocal: '100% 本地回环 · 零外网',
      waiting: '等待数据…',
      updatedAt: '更新于 ',
      statsAt: '统计于 ',
      readErr: '读取失败: ',
      statsErr: '统计读取失败: ',
      months: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
      catMap: {
        chat_tools: '工具调用与输出',
        chat_model: '模型回复',
        chat_user: '用户输入',
        Tools: '工具定义',
        TOKEN_TYPE_TOOLS: '工具定义',
        Skills: '技能',
        TOKEN_TYPE_SKILLS: '技能',
        'System Prompt': '系统提示词',
        TOKEN_TYPE_SYSTEM_PROMPT: '系统提示词',
        Subagents: '子代理',
        TOKEN_TYPE_SUBAGENTS: '子代理',
        Plugins: '插件',
        TOKEN_TYPE_PLUGINS: '插件',
        'Mcp Tools': 'MCP 工具',
        TOKEN_TYPE_MCP_TOOLS: 'MCP 工具',
      },
      stepKindMap: {
        USER_INPUT: '用户消息',
        PLANNER_RESPONSE: '模型回复',
        GENERIC: '工具调用/返回',
      },
      stepFmt: (num, kind) => '第 ' + num + ' 步 · ' + kind,
      durFmt: (sec) => {
        if (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0) return '0 分';
        const totalMin = Math.floor(sec / 60);
        const hrs = Math.floor(totalMin / 60);
        const mins = totalMin % 60;
        if (hrs > 0) return hrs + ' 小时 ' + mins + ' 分';
        if (totalMin > 0) return totalMin + ' 分';
        return Math.max(1, Math.round(sec)) + ' 秒';
      },
    },
    en: {
      tabLive: 'Live',
      tabStats: 'Token Stats',
      pause: 'Pause',
      resume: 'Resume',
      refresh: 'Refresh',
      langSwitch: '中文',
      ctxTitle: 'Context Window',
      latestTurn: 'Latest Turn',
      sessionTotals: 'Session Totals',
      quotaTitle: 'Model Quota',
      turnCacheHit: 'Turn Cache Hit',
      turnLatency: 'Latency',
      turnLatencySub: 'TTFT / Stream',
      turnInput: 'Turn New Input',
      turnOutput: 'Turn Output',
      turnSpeed: 'Turn Speed',
      sessionCacheHit: 'Session Cache Hit',
      sessionTotal: 'Total Tokens',
      sessionInput: 'Total New Input',
      sessionOutput: 'Total Output',
      sessionSpeed: 'Avg Speed',
      uncachedSub: 'Uncached tokens',
      inclCacheSub: 'Incl. cache read',
      cacheReadPrefix: 'Cache Read: ',
      thinkingPrefix: 'Thinking: ',
      speedSubEmpty: 'Output / Stream',
      speedTooShort: 'Stream too short',
      avgSpeedSubEmpty: 'Valid streamed turns',
      avgSpeedNoData: 'No streamed data yet',
      totalOutPrefix: 'Total Output ',
      followConv: 'Follow Active',
      stepsUnit: ' steps',
      childrenBadgeFmt: (n) => n + ' subagents',
      inclSwarmBtn: 'Incl. Swarm',
      mainOnlyBtn: 'Main Only',
      swarmSplitFmt: (mainTok, childCnt, childTok, pct, running) =>
        'Main ' + mainTok + ' + ' + childCnt + ' subagents ' + childTok + ' (' + pct + '%)' + (running > 0 ? ' · ' + running + ' running' : ''),
      statsSwarmSplitFmt: (mainTok, subTok, pct) =>
        'Main ' + mainTok + ' + Swarm/Subagents ' + subTok + ' (' + pct + '%)',
      callsUnit: ' calls',
      remainPrefix: 'Remaining ',
      noCtxData: 'No context data',
      noCtxHint: 'Send a message to populate',
      freeSpace: 'Available Space',
      noQuotaData: 'No quota data',
      weeklyLimit: 'Weekly limit',
      fiveHourLimit: '5h limit',
      limitFallback: 'Limit',
      resetsSoon: 'Resets soon',
      leftFmt: (p) => p + '% left',
      resetDaysFmt: (d, h) => 'Resets in ' + d + 'd ' + h + 'h',
      resetHrsFmt: (h, m) => 'Resets in ' + h + 'h ' + m + 'm',
      resetMinsFmt: (m) => 'Resets in ' + m + 'm',
      kpiTotal: 'Total Tokens',
      kpiCacheHit: 'Global Cache Hit',
      kpiPeak: 'Daily Peak',
      kpiLongestTask: 'Longest Task',
      kpiLongestStreak: 'Longest Streak',
      kpiCurrentStreak: 'Current Streak',
      daysUnit: 'd',
      tokenActivity: 'Token Activity',
      modeDaily: 'Daily',
      modeWeekly: 'Weekly',
      hmHoverDaily: 'Hover for details, click to filter by day',
      hmHoverWeekly: 'Hover for details, click to filter by week',
      modelBreakdownTitle: 'Usage & Est. API Cost',
      allTimeScope: 'All Time',
      resetScope: 'Reset',
      pricingBtn: 'Rates',
      pricingNote: 'Ref. API rates (USD / 1M tokens)',
      pricingReset: 'Reset',
      pricingSave: 'Save',
      pricingColModel: 'Model',
      pricingColIn: 'Input',
      pricingColCache: 'Cache',
      pricingColOut: 'Output',
      estApiCost: 'Est. API Cost',
      cacheSaved: 'Cache Savings',
      noModelData: 'No usage in this period',
      sessionCostSubFmt: (cost) => 'Incl. cache · ~' + cost,
      scopeCostSubFmt: (inp, cac, out) => 'In ' + inp + ' · Cache ' + cac + ' · Out ' + out,
      scopeCacheFmt: (pct, cac, inp) =>
        'Hit ' + pct + ' · Cache ' + cac + ' / In ' + inp,
      modelDetailFmt: (pct, rateStr, inpC, cacC, outC, savedC, calls) =>
        'Hit ' + pct + ' · Rate ' + rateStr + ' · In ' + inpC + ' + Cache ' + cacC + ' + Out ' + outC + ' · Saved ' + savedC + ' · ' + calls + ' calls',
      noUsage: 'No usage',
      hmDayDetail: (date, tot, cost, hit, inp, cac, out) =>
        date + ' · ' + tot + ' · ~' + cost + ' · Hit ' + hit + ' (In ' + inp + ' / Cache ' + cac + ' / Out ' + out + ')',
      hmWeekDetail: (range, tot, cost, hit, days) =>
        range + ' · ' + tot + ' · ~' + cost + ' · Hit ' + hit + ' (' + days + ' active days)',
      less: 'Less',
      more: 'More',
      footerLocal: '100% Loopback · Offline',
      waiting: 'Waiting…',
      updatedAt: 'Updated ',
      statsAt: 'Computed ',
      readErr: 'Read failed: ',
      statsErr: 'Stats failed: ',
      months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
      catMap: {
        chat_tools: 'Tool Calls & Output',
        chat_model: 'Model Responses',
        chat_user: 'User Input',
        Tools: 'Tools',
        TOKEN_TYPE_TOOLS: 'Tools',
        Skills: 'Skills',
        TOKEN_TYPE_SKILLS: 'Skills',
        'System Prompt': 'System Prompt',
        TOKEN_TYPE_SYSTEM_PROMPT: 'System Prompt',
        Subagents: 'Subagents',
        TOKEN_TYPE_SUBAGENTS: 'Subagents',
        Plugins: 'Plugins',
        TOKEN_TYPE_PLUGINS: 'Plugins',
        'Mcp Tools': 'MCP Tools',
        TOKEN_TYPE_MCP_TOOLS: 'MCP Tools',
      },
      stepKindMap: {
        USER_INPUT: 'User Input',
        PLANNER_RESPONSE: 'Model Response',
        GENERIC: 'Tool Call / Output',
      },
      stepFmt: (num, kind) => 'Step ' + num + ' · ' + kind,
      durFmt: (sec) => {
        if (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0) return '0m';
        const totalMin = Math.floor(sec / 60);
        const hrs = Math.floor(totalMin / 60);
        const mins = totalMin % 60;
        if (hrs > 0) return hrs + 'h ' + mins + 'm';
        if (totalMin > 0) return totalMin + 'm';
        return Math.max(1, Math.round(sec)) + 's';
      },
    },
  };

  function detectInitialLang() {
    try {
      const saved = localStorage.getItem('mcm_lang');
      if (saved === 'zh' || saved === 'en') return saved;
    } catch (_) { /* ignore */ }
    return (navigator.language || '').toLowerCase().startsWith('zh') ? 'zh' : 'en';
  }

  let lang = detectInitialLang();
  const dict = () => I18N[lang] || I18N.zh;
  const t = (key) => dict()[key] ?? key;

  function applyStaticI18n() {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.querySelectorAll('[data-i18n]').forEach((node) => {
      const key = node.getAttribute('data-i18n');
      if (key && typeof dict()[key] === 'string') {
        node.textContent = dict()[key];
      }
    });
    el('langBtn').textContent = t('langSwitch');
    el('toggleBtn').textContent = paused ? t('resume') : t('pause');
  }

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
    if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(2).replace(/\.00$/, '') + 'B';
    if (n >= 10_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(2).replace(/\.00$/, '') + 'M';
    if (n >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(Math.round(n));
  }

  function fmtCountdown(iso) {
    if (!iso) return '';
    const diffMs = new Date(iso).getTime() - Date.now();
    if (!Number.isFinite(diffMs) || diffMs <= 0) return t('resetsSoon');
    const mins = Math.floor(diffMs / 60000);
    const hrs = Math.floor(mins / 60);
    const days = Math.floor(hrs / 24);
    if (days > 0) return dict().resetDaysFmt(days, hrs % 24);
    if (hrs > 0) return dict().resetHrsFmt(hrs, mins % 60);
    return dict().resetMinsFmt(mins);
  }

  function fmtCategoryName(g) {
    const map = dict().catMap;
    return map[g.key] || map[g.name] || g.name;
  }

  function fmtChildName(ch) {
    if (ch && ch.stepNum != null && ch.stepKind) {
      const kindLabel = dict().stepKindMap[ch.stepKind] || ch.stepKind;
      return dict().stepFmt(ch.stepNum, kindLabel);
    }
    return ch?.name || 'item';
  }

  function fmtQuotaBucketLabel(b) {
    const win = String(b?.window || '').toLowerCase();
    if (win === 'weekly') return t('weeklyLimit');
    if (win === '5h') return t('fiveHourLimit');
    return b?.label || t('limitFallback');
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
      ? t('followConv') + ': ' + activeObj.summary
      : (activeId ? t('followConv') + ': ' + activeId.slice(0, 8) : t('followConv'));
    sel.appendChild(autoOpt);

    for (const c of list) {
      const opt = document.createElement('option');
      opt.value = c.id;
      const runDot = c.status === 'CASCADE_RUN_STATUS_RUNNING' ? '● ' : '';
      const indent = c.isChild ? '  ↳ ' : '';
      const extra = !c.isChild && c.childCount > 0
        ? ' · ' + dict().childrenBadgeFmt(c.childCount)
        : '';
      opt.textContent = indent + runDot + c.summary + ' (' + c.stepCount + t('stepsUnit') + extra + ')';
      sel.appendChild(opt);
    }
    sel.value = prev;
  }

  function renderBreakdown(groups, usedTotal, maxTokens, usagePct) {
    const bar = el('breakdownBar');
    const list = el('breakdownLegend');
    while (bar.firstChild) bar.removeChild(bar.firstChild);
    while (list.firstChild) list.removeChild(list.firstChild);

    if (!usedTotal || maxTokens <= 0) return;

    if (!Array.isArray(groups) || groups.length === 0) {
      const pct = Math.min(100, Math.max(0, usagePct || (usedTotal / maxTokens) * 100));
      const fallbackSeg = document.createElement('div');
      fallbackSeg.className = 'bar-seg';
      fallbackSeg.style.width = pct.toFixed(2) + '%';
      fallbackSeg.style.background = barColor(pct);
      bar.appendChild(fallbackSeg);
      return;
    }

    const denom = maxTokens;

    groups.forEach((g, idx) => {
      const color = PALETTE[idx % PALETTE.length];
      const winPct = (g.tokens / denom) * 100;
      const catName = fmtCategoryName(g);

      const seg = document.createElement('div');
      seg.className = 'bar-seg';
      seg.style.width = Math.min(100, winPct).toFixed(3) + '%';
      seg.style.background = color;
      const tipText = catName + ' · ' + fmtTokens(g.tokens) + ' (' + winPct.toFixed(1) + '%)';
      seg.addEventListener('mouseenter', () => showHmTooltip(seg, tipText));
      seg.addEventListener('mouseleave', hideHmTooltip);
      bar.appendChild(seg);

      const hasChildren = Array.isArray(g.children) && g.children.length > 0;
      const rowKey = g.key || g.name;
      const isOpen = hasChildren && expandedBreakdownKeys.has(rowKey);

      const wrap = document.createElement('div');
      wrap.className = 'bd-row-wrap';

      const row = document.createElement('div');
      row.className = 'bd-row' + (hasChildren ? ' expandable' : '');

      const nameEl = document.createElement('div');
      nameEl.className = 'bd-name';
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = color;
      const nameTxt = document.createElement('span');
      nameTxt.className = 'bd-name-txt';
      nameTxt.textContent = catName;
      nameEl.appendChild(sw);
      nameEl.appendChild(nameTxt);
      if (hasChildren) {
        const chev = document.createElement('span');
        chev.className = 'bd-chev' + (isOpen ? ' open' : '');
        chev.textContent = '▸';
        nameEl.appendChild(chev);
      }

      const track = document.createElement('div');
      track.className = 'bd-bar-track';
      const fill = document.createElement('div');
      fill.className = 'bd-bar-fill';
      fill.style.width = Math.min(100, Math.max(1.5, winPct)).toFixed(1) + '%';
      fill.style.background = color;
      track.appendChild(fill);

      const val = document.createElement('div');
      val.className = 'bd-val';
      val.textContent = fmtTokens(g.tokens) + ' · ' + winPct.toFixed(1) + '%';

      row.appendChild(nameEl);
      row.appendChild(track);
      row.appendChild(val);
      wrap.appendChild(row);

      if (hasChildren) {
        const childBox = document.createElement('div');
        childBox.className = 'bd-children';
        childBox.style.display = isOpen ? 'flex' : 'none';
        for (const ch of g.children) {
          const cRow = document.createElement('div');
          cRow.className = 'bd-child';
          const cName = document.createElement('span');
          cName.className = 'bd-child-name';
          cName.textContent = fmtChildName(ch);
          const cVal = document.createElement('span');
          cVal.textContent = fmtTokens(ch.tokens);
          cRow.appendChild(cName);
          cRow.appendChild(cVal);
          childBox.appendChild(cRow);
        }
        wrap.appendChild(childBox);

        row.addEventListener('click', () => {
          const chev = row.querySelector('.bd-chev');
          if (expandedBreakdownKeys.has(rowKey)) {
            expandedBreakdownKeys.delete(rowKey);
            childBox.style.display = 'none';
            if (chev) chev.classList.remove('open');
          } else {
            expandedBreakdownKeys.add(rowKey);
            childBox.style.display = 'flex';
            if (chev) chev.classList.add('open');
          }
        });
      }

      list.appendChild(wrap);
    });

    if (maxTokens > usedTotal) {
      const freeTokens = maxTokens - usedTotal;
      const freePct = (freeTokens / maxTokens) * 100;
      const row = document.createElement('div');
      row.className = 'bd-row free';

      const nameEl = document.createElement('div');
      nameEl.className = 'bd-name';
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = 'var(--track)';
      sw.style.border = '1px solid var(--border)';
      const nameTxt = document.createElement('span');
      nameTxt.className = 'bd-name-txt';
      nameTxt.textContent = t('freeSpace');
      nameEl.appendChild(sw);
      nameEl.appendChild(nameTxt);

      const track = document.createElement('div');
      track.className = 'bd-bar-track';
      const fill = document.createElement('div');
      fill.className = 'bd-bar-fill';
      fill.style.width = freePct.toFixed(1) + '%';
      fill.style.background = 'var(--border)';
      track.appendChild(fill);

      const val = document.createElement('div');
      val.className = 'bd-val';
      val.textContent = fmtTokens(freeTokens) + ' · ' + freePct.toFixed(1) + '%';

      row.appendChild(nameEl);
      row.appendChild(track);
      row.appendChild(val);
      list.appendChild(row);
    }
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
      empty.textContent = t('noQuotaData');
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
        lbl.textContent = fmtQuotaBucketLabel(b);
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
        pctTxt.textContent = dict().leftFmt(remPct);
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
      banner.textContent = t('readErr') + (data.error || 'Unknown error');
      return;
    }

    lastSnapshotData = data;
    dot.className = paused ? 'dot paused' : 'dot';
    banner.style.display = 'none';

    renderConversations(data.conversations || [], data.activeConversationId);

    const ctx = data.context;
    if (ctx && ctx.maxTokens > 0) {
      const pct = ctx.usagePct ?? 0;
      el('ctxPct').textContent = pct.toFixed(1) + '%';
      el('ctxPct').style.color = barColor(pct);
      el('ctxUsedMax').textContent = fmtTokens(ctx.usedTokens) + ' / ' + fmtTokens(ctx.maxTokens);
      el('ctxRemain').textContent = t('remainPrefix') + fmtTokens(ctx.remainingTokens) + ' tokens';
      renderBreakdown(ctx.breakdown, ctx.usedTokens, ctx.maxTokens, pct);
    } else {
      el('ctxPct').textContent = '—%';
      el('ctxUsedMax').textContent = t('noCtxData');
      el('ctxRemain').textContent = t('noCtxHint');
      renderBreakdown([], 0, 0, 0);
    }

    const turn = data.latestTurn;
    const swarm = data.swarmSummary;
    const hasSwarmChildren = Boolean(swarm && swarm.children && swarm.children.callCount > 0);
    const tot = (hasSwarmChildren && includeSwarmTotals)
      ? swarm.combined
      : (swarm?.own || data.sessionTotals);

    const swarmBtn = el('swarmScopeBtn');
    const swarmNote = el('swarmSplitNote');
    if (swarmBtn && swarmNote) {
      if (hasSwarmChildren) {
        swarmBtn.style.display = '';
        swarmBtn.textContent = includeSwarmTotals ? t('inclSwarmBtn') : t('mainOnlyBtn');
        swarmBtn.classList.toggle('active', includeSwarmTotals);
        const ownSum = (swarm.own.inputTokens || 0) + (swarm.own.cacheReadTokens || 0) + (swarm.own.outputTokens || 0);
        const chSum = (swarm.children.inputTokens || 0) + (swarm.children.cacheReadTokens || 0) + (swarm.children.outputTokens || 0);
        const combSum = ownSum + chSum;
        const pct = combSum > 0 ? Math.round((chSum / combSum) * 100) : 0;
        swarmNote.style.display = '';
        swarmNote.textContent = dict().swarmSplitFmt(
          fmtTokens(ownSum),
          swarm.childCount,
          fmtTokens(chSum),
          pct,
          swarm.runningChildCount || 0,
        );
      } else {
        swarmBtn.style.display = 'none';
        swarmNote.style.display = 'none';
      }
    }

    el('modelBadge').textContent = turn?.model || '—';
    el('turnModelBadge').textContent = turn?.responseModel || turn?.model || '—';
    el('turnCountBadge').textContent = (tot?.callCount || 0) + t('callsUnit');
    el('planBadge').textContent = data.planName || 'Local';

    if (turn) {
      el('cacheHitVal').textContent =
        turn.cacheHitRate !== null ? turn.cacheHitRate.toFixed(1) + '%' : '0%';
      el('cacheReadSub').textContent = t('cacheReadPrefix') + fmtTokens(turn.cacheReadTokens);
      el('turnInputVal').textContent = fmtTokens(turn.inputTokens);
      el('turnOutputVal').textContent = fmtTokens(turn.outputTokens);
      el('turnThinkSub').textContent = t('thinkingPrefix') + fmtTokens(turn.thinkingTokens);
      const ttft = turn.ttftSec !== null ? turn.ttftSec.toFixed(1) + 's' : '—';
      const stream = turn.streamingSec !== null ? turn.streamingSec.toFixed(1) + 's' : '—';
      el('latencyVal').textContent = ttft + ' / ' + stream;

      if (typeof turn.tokensPerSec === 'number' && Number.isFinite(turn.tokensPerSec)) {
        el('turnSpeedVal').textContent = Math.round(turn.tokensPerSec) + ' tok/s';
        el('turnSpeedSub').textContent = fmtTokens(turn.outputTokens) + ' tok / ' + stream;
      } else {
        el('turnSpeedVal').textContent = '—';
        el('turnSpeedSub').textContent = t('speedTooShort');
      }
    } else {
      el('turnSpeedVal').textContent = '—';
      el('turnSpeedSub').textContent = t('speedSubEmpty');
    }

    if (tot) {
      const allSum = tot.inputTokens + tot.cacheReadTokens + tot.outputTokens;
      const totPrompt = tot.inputTokens + tot.cacheReadTokens;
      const totCachePct = totPrompt > 0 ? ((tot.cacheReadTokens / totPrompt) * 100).toFixed(1) + '%' : '0%';
      el('sessionTotalVal').textContent = fmtTokens(allSum);
      const sessCostSub = el('sessionTotalSub');
      if (sessCostSub) {
        sessCostSub.textContent = typeof tot.costUsd === 'number' && Number.isFinite(tot.costUsd)
          ? dict().sessionCostSubFmt(fmtUsd(tot.costUsd))
          : t('inclCacheSub');
      }
      el('sessionCacheHitVal').textContent = totCachePct;
      el('sessionCacheReadSub').textContent = t('cacheReadPrefix') + fmtTokens(tot.cacheReadTokens);
      el('sessionInputVal').textContent = fmtTokens(tot.inputTokens);
      el('sessionOutputVal').textContent = fmtTokens(tot.outputTokens);
      el('sessionThinkSub').textContent = t('thinkingPrefix') + fmtTokens(tot.thinkingTokens);

      if (typeof tot.avgTokensPerSec === 'number' && Number.isFinite(tot.avgTokensPerSec)) {
        el('sessionSpeedVal').textContent = Math.round(tot.avgTokensPerSec) + ' tok/s';
        el('sessionSpeedSub').textContent = t('totalOutPrefix') + fmtTokens(tot.outputTokens) + ' tok';
      } else {
        el('sessionSpeedVal').textContent = '—';
        el('sessionSpeedSub').textContent = t('avgSpeedNoData');
      }
    } else {
      el('sessionSpeedVal').textContent = '—';
      el('sessionSpeedSub').textContent = t('avgSpeedSubEmpty');
    }

    renderQuotas(data.quotaGroups || []);
    el('updatedAt').textContent = t('updatedAt') + new Date(data.timestamp).toLocaleTimeString();
  }

  function fmtMonthLabel(m) {
    const months = dict().months;
    if (typeof m?.month === 'number' && m.month >= 1 && m.month <= 12) {
      return months[m.month - 1];
    }
    const numMatch = /^(\d+)/.exec(String(m?.label || ''));
    if (numMatch) {
      const idx = Number(numMatch[1]) - 1;
      if (idx >= 0 && idx < 12) return months[idx];
    }
    return m?.label || '';
  }

  function fmtUsd(val) {
    if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
    if (val >= 1000) return '$' + Math.round(val).toLocaleString('en-US');
    if (val >= 10) return '$' + val.toFixed(1);
    if (val >= 0.01) return '$' + val.toFixed(2);
    if (val > 0) return '<$0.01';
    return '$0.00';
  }

  function fmtCacheRate(cacheRead, input) {
    const prompt = (cacheRead || 0) + (input || 0);
    if (prompt <= 0) return '—';
    return ((cacheRead / prompt) * 100).toFixed(1) + '%';
  }

  function showHmTooltip(targetEl, text) {
    const tip = el('hmTooltip');
    if (!tip || !targetEl) return;
    tip.textContent = text;
    tip.classList.add('show');
    const rect = targetEl.getBoundingClientRect();
    const tw = tip.offsetWidth;
    const th = tip.offsetHeight;
    let left = rect.left + rect.width / 2 - tw / 2;
    left = Math.max(8, Math.min(window.innerWidth - tw - 8, left));
    let top = rect.top - th - 8;
    if (top < 8) top = rect.bottom + 8;
    tip.style.left = Math.round(left) + 'px';
    tip.style.top = Math.round(top) + 'px';
  }

  function hideHmTooltip() {
    const tip = el('hmTooltip');
    if (tip) tip.classList.remove('show');
  }

  function renderHeatmap(heatmap) {
    const canvas = el('hmCanvas');
    const monthsEl = el('hmMonths');
    const hoverEl = el('hmHoverInfo');
    hideHmTooltip();
    while (canvas.firstChild) canvas.removeChild(canvas.firstChild);
    while (monthsEl.firstChild) monthsEl.removeChild(monthsEl.firstChild);

    if (!heatmap) return;

    const weeksCount = (heatmap.weeks || []).length || 53;
    monthsEl.style.width = '100%';

    for (const m of (heatmap.monthLabels || [])) {
      const lbl = document.createElement('span');
      lbl.className = 'hm-month-lbl';
      lbl.style.left = ((m.weekIndex / weeksCount) * 100).toFixed(2) + '%';
      lbl.textContent = fmtMonthLabel(m);
      monthsEl.appendChild(lbl);
    }

    if (heatmapMode === 'daily') {
      hoverEl.textContent = t('hmHoverDaily');
      const grid = document.createElement('div');
      grid.className = 'hm-grid';

      for (const w of (heatmap.weeks || [])) {
        for (const d of (w.days || [])) {
          const dot = document.createElement('div');
          if (d.level < 0) {
            dot.className = 'hm-dot lv-future';
          } else {
            const isSel = selectedStatsPeriod && selectedStatsPeriod.type === 'day' && selectedStatsPeriod.key === d.date;
            dot.className = 'hm-dot' + (d.level > 0 ? ' lv-' + d.level : '') + (isSel ? ' selected' : '');
            const tip = d.tokens > 0
              ? d.date + ' · ' + fmtTokens(d.tokens) + ' · ' + fmtUsd(d.costUsd || 0)
              : d.date + ' · ' + t('noUsage');
            dot.addEventListener('mouseenter', () => {
              showHmTooltip(dot, tip);
              hoverEl.textContent = d.tokens > 0
                ? dict().hmDayDetail(
                    d.date,
                    fmtTokens(d.tokens),
                    fmtUsd(d.costUsd || 0),
                    fmtCacheRate(d.cacheReadTokens, d.inputTokens),
                    fmtTokens(d.inputTokens),
                    fmtTokens(d.cacheReadTokens),
                    fmtTokens(d.outputTokens),
                  )
                : d.date + ' · ' + t('noUsage');
            });
            dot.addEventListener('mouseleave', hideHmTooltip);
            dot.addEventListener('click', () => {
              if (selectedStatsPeriod && selectedStatsPeriod.type === 'day' && selectedStatsPeriod.key === d.date) {
                selectedStatsPeriod = null;
              } else {
                selectedStatsPeriod = { type: 'day', key: d.date, label: d.date };
              }
              renderHeatmap(heatmap);
              renderModelBreakdown();
            });
          }
          grid.appendChild(dot);
        }
      }
      canvas.appendChild(grid);
    } else {
      hoverEl.textContent = t('hmHoverWeekly');
      const wrap = document.createElement('div');
      wrap.className = 'hm-weekly';
      const peakW = heatmap.peakWeeklyTokens || 0;

      for (const w of (heatmap.weeklySeries || [])) {
        const col = document.createElement('div');
        col.className = 'hm-wcol';
        const bar = document.createElement('div');
        const rangeStr = w.startDate + ' ~ ' + w.endDate;
        const isSel = selectedStatsPeriod && selectedStatsPeriod.type === 'week' && selectedStatsPeriod.key === rangeStr;
        bar.className = 'hm-wbar' + (w.level > 0 ? ' lv-' + w.level : '') + (isSel ? ' selected' : '');
        const pct = peakW > 0 && w.totalTokens > 0
          ? Math.max(12, Math.round((w.totalTokens / peakW) * 100))
          : 7;
        bar.style.height = pct + '%';
        const tip = w.totalTokens > 0
          ? rangeStr + ' · ' + fmtTokens(w.totalTokens) + ' · ' + fmtUsd(w.costUsd || 0)
          : rangeStr + ' · ' + t('noUsage');
        bar.addEventListener('mouseenter', () => {
          showHmTooltip(bar, tip);
          hoverEl.textContent = w.totalTokens > 0
            ? dict().hmWeekDetail(
                rangeStr,
                fmtTokens(w.totalTokens),
                fmtUsd(w.costUsd || 0),
                fmtCacheRate(w.cacheReadTokens, w.inputTokens),
                w.activeDays,
              )
            : rangeStr + ' · ' + t('noUsage');
        });
        bar.addEventListener('mouseleave', hideHmTooltip);
        bar.addEventListener('click', () => {
          if (selectedStatsPeriod && selectedStatsPeriod.type === 'week' && selectedStatsPeriod.key === rangeStr) {
            selectedStatsPeriod = null;
          } else {
            selectedStatsPeriod = { type: 'week', key: rangeStr, label: rangeStr };
          }
          renderHeatmap(heatmap);
          renderModelBreakdown();
        });
        col.appendChild(bar);
        wrap.appendChild(col);
      }
      canvas.appendChild(wrap);
    }

    const scrollEl = el('hmScroll');
    if (scrollEl) {
      if (!selectedStatsPeriod) {
        scrollEl.scrollLeft = scrollEl.scrollWidth;
      }
      scrollEl.onscroll = hideHmTooltip;
    }
  }

  function resolveSelectedModels() {
    if (!lastStatsData) return { label: t('allTimeScope'), models: [], isFiltered: false, subagentTokens: 0, totalTokens: 0 };
    if (!selectedStatsPeriod) {
      return {
        label: t('allTimeScope'),
        models: Array.isArray(lastStatsData.modelBreakdown) ? lastStatsData.modelBreakdown : [],
        isFiltered: false,
        subagentTokens: lastStatsData.summary?.totalSubagentTokens || 0,
        totalTokens: lastStatsData.summary?.totalTokens || 0,
      };
    }
    const hm = lastStatsData.heatmap;
    if (selectedStatsPeriod.type === 'day' && hm && Array.isArray(hm.weeks)) {
      for (const w of hm.weeks) {
        for (const d of (w.days || [])) {
          if (d.date === selectedStatsPeriod.key) {
            return {
              label: d.date,
              models: Array.isArray(d.models) ? d.models : [],
              isFiltered: true,
              subagentTokens: d.subagentTokens || 0,
              totalTokens: d.tokens || 0,
            };
          }
        }
      }
    }
    if (selectedStatsPeriod.type === 'week' && hm && Array.isArray(hm.weeklySeries)) {
      for (const w of hm.weeklySeries) {
        const rangeStr = w.startDate + ' ~ ' + w.endDate;
        if (rangeStr === selectedStatsPeriod.key) {
          return {
            label: rangeStr,
            models: Array.isArray(w.models) ? w.models : [],
            isFiltered: true,
            subagentTokens: w.subagentTokens || 0,
            totalTokens: w.totalTokens || 0,
          };
        }
      }
    }
    return { label: selectedStatsPeriod.label, models: [], isFiltered: true, subagentTokens: 0, totalTokens: 0 };
  }

  function renderPricingEditor() {
    const grid = el('pricingGrid');
    if (!grid || !lastStatsData) return;
    while (grid.firstChild) grid.removeChild(grid.firstChild);

    const headers = [t('pricingColModel'), t('pricingColIn'), t('pricingColCache'), t('pricingColOut')];
    headers.forEach((h, idx) => {
      const cell = document.createElement('div');
      cell.className = 'pricing-head';
      if (idx > 0) cell.style.textAlign = 'right';
      cell.textContent = h;
      grid.appendChild(cell);
    });

    const models = Array.isArray(lastStatsData.modelBreakdown) ? lastStatsData.modelBreakdown : [];
    for (const m of models) {
      const lbl = document.createElement('div');
      lbl.className = 'bd-name-txt';
      lbl.textContent = m.model;
      grid.appendChild(lbl);

      const fields = [
        ['inputPer1M', m.rate?.inputPer1M ?? 1.25],
        ['cacheReadPer1M', m.rate?.cacheReadPer1M ?? 0.125],
        ['outputPer1M', m.rate?.outputPer1M ?? 10],
      ];
      for (const [field, val] of fields) {
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.step = 'any';
        inp.min = '0';
        inp.className = 'pricing-input';
        inp.dataset.model = m.model;
        inp.dataset.field = field;
        inp.value = String(val);
        grid.appendChild(inp);
      }
    }
  }

  function renderModelBreakdown() {
    const bar = el('modelBreakdownBar');
    const list = el('modelBreakdownList');
    const badge = el('modelScopeBadge');
    const resetBtn = el('modelScopeReset');
    const cacheMeta = el('modelScopeCacheMeta');
    const costVal = el('scopeCostVal');
    const costSub = el('scopeCostSub');
    const savedVal = el('scopeSavedVal');
    if (!bar || !list || !badge || !resetBtn) return;

    while (bar.firstChild) bar.removeChild(bar.firstChild);
    while (list.firstChild) list.removeChild(list.firstChild);

    const { label, models, isFiltered, subagentTokens, totalTokens: scopeTotalTokens } = resolveSelectedModels();
    badge.textContent = label;
    resetBtn.style.display = isFiltered ? '' : 'none';

    const swarmMetaEl = el('modelScopeSwarmMeta');
    if (swarmMetaEl) {
      const denomTok = scopeTotalTokens || models.reduce((acc, m) => acc + (m.totalTokens || 0), 0);
      if (subagentTokens > 0 && denomTok > 0) {
        const mainTok = Math.max(0, denomTok - subagentTokens);
        const pct = ((subagentTokens / denomTok) * 100).toFixed(1);
        swarmMetaEl.style.display = '';
        swarmMetaEl.textContent = dict().statsSwarmSplitFmt(
          fmtTokens(mainTok),
          fmtTokens(subagentTokens),
          pct,
        );
      } else {
        swarmMetaEl.style.display = 'none';
      }
    }

    if (!models || models.length === 0) {
      if (costVal) costVal.textContent = '$0.00';
      if (costSub) costSub.textContent = '—';
      if (savedVal) savedVal.textContent = '$0.00';
      if (cacheMeta) cacheMeta.textContent = '';
      const empty = document.createElement('div');
      empty.className = 'kv-sub';
      empty.textContent = t('noModelData');
      list.appendChild(empty);
      return;
    }

    const total = models.reduce((acc, m) => acc + (m.totalTokens || 0), 0);
    if (total <= 0) {
      if (cacheMeta) cacheMeta.textContent = '';
      return;
    }

    const scopeIn = models.reduce((acc, m) => acc + (m.inputTokens || 0), 0);
    const scopeCache = models.reduce((acc, m) => acc + (m.cacheReadTokens || 0), 0);
    const scopeCost = models.reduce((acc, m) => acc + (m.costUsd || 0), 0);
    const scopeSaved = models.reduce((acc, m) => acc + (m.savedUsd || 0), 0);
    const scopeInCost = models.reduce((acc, m) => acc + (m.inputCostUsd || 0), 0);
    const scopeCacheCost = models.reduce((acc, m) => acc + (m.cacheCostUsd || 0), 0);
    const scopeOutCost = models.reduce((acc, m) => acc + (m.outputCostUsd || 0), 0);

    if (costVal) costVal.textContent = fmtUsd(scopeCost);
    if (costSub) {
      costSub.textContent = dict().scopeCostSubFmt(
        fmtUsd(scopeInCost),
        fmtUsd(scopeCacheCost),
        fmtUsd(scopeOutCost),
      );
    }
    if (savedVal) savedVal.textContent = fmtUsd(scopeSaved);
    if (cacheMeta) {
      cacheMeta.textContent = dict().scopeCacheFmt(
        fmtCacheRate(scopeCache, scopeIn),
        fmtTokens(scopeCache),
        fmtTokens(scopeIn),
      );
    }

    models.forEach((m, idx) => {
      const color = PALETTE[idx % PALETTE.length];
      const pct = (m.totalTokens / total) * 100;

      const seg = document.createElement('div');
      seg.className = 'bar-seg';
      seg.style.width = Math.min(100, pct).toFixed(3) + '%';
      seg.style.background = color;
      const tipText = m.model + ' · ' + fmtUsd(m.costUsd || 0) + ' · ' + fmtTokens(m.totalTokens) + ' (' + pct.toFixed(1) + '%)';
      seg.addEventListener('mouseenter', () => showHmTooltip(seg, tipText));
      seg.addEventListener('mouseleave', hideHmTooltip);
      bar.appendChild(seg);

      const isOpen = expandedModelKeys.has(m.model);
      const wrap = document.createElement('div');
      wrap.className = 'bd-row-wrap';

      const row = document.createElement('div');
      row.className = 'bd-row model-row expandable';

      const nameEl = document.createElement('div');
      nameEl.className = 'bd-name';
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = color;
      const nameTxt = document.createElement('span');
      nameTxt.className = 'bd-name-txt';
      nameTxt.textContent = m.model;
      const chev = document.createElement('span');
      chev.className = 'bd-chev' + (isOpen ? ' open' : '');
      chev.textContent = '▸';
      nameEl.appendChild(sw);
      nameEl.appendChild(nameTxt);
      nameEl.appendChild(chev);

      const track = document.createElement('div');
      track.className = 'bd-bar-track';
      const fill = document.createElement('div');
      fill.className = 'bd-bar-fill';
      fill.style.width = Math.min(100, Math.max(1.5, pct)).toFixed(1) + '%';
      fill.style.background = color;
      track.appendChild(fill);

      const val = document.createElement('div');
      val.className = 'bd-val';
      val.textContent = fmtUsd(m.costUsd || 0) + ' · ' + fmtTokens(m.totalTokens);

      row.appendChild(nameEl);
      row.appendChild(track);
      row.appendChild(val);
      wrap.appendChild(row);

      const detailBox = document.createElement('div');
      detailBox.className = 'bd-children';
      detailBox.style.display = isOpen ? 'flex' : 'none';
      const dRow = document.createElement('div');
      dRow.className = 'bd-child';
      const r = m.rate || { inputPer1M: 0, cacheReadPer1M: 0, outputPer1M: 0 };
      const rateStr = '$' + r.inputPer1M + '/$' + r.cacheReadPer1M + '/$' + r.outputPer1M;
      dRow.textContent = dict().modelDetailFmt(
        fmtCacheRate(m.cacheReadTokens, m.inputTokens),
        rateStr,
        fmtUsd(m.inputCostUsd || 0),
        fmtUsd(m.cacheCostUsd || 0),
        fmtUsd(m.outputCostUsd || 0),
        fmtUsd(m.savedUsd || 0),
        m.callCount || 0,
      );
      detailBox.appendChild(dRow);
      wrap.appendChild(detailBox);

      row.addEventListener('click', () => {
        if (expandedModelKeys.has(m.model)) {
          expandedModelKeys.delete(m.model);
          detailBox.style.display = 'none';
          chev.classList.remove('open');
        } else {
          expandedModelKeys.add(m.model);
          detailBox.style.display = 'flex';
          chev.classList.add('open');
        }
      });

      list.appendChild(wrap);
    });
  }

  function renderStats(data) {
    if (!data || !data.ok || !data.summary) {
      const banner = el('errorBanner');
      banner.style.display = 'block';
      banner.textContent = t('statsErr') + (data?.error || 'Unknown error');
      return;
    }
    lastStatsData = data;
    const s = data.summary;
    el('kpiTotalTokens').textContent = fmtTokens(s.totalTokens);
    const cacheRateEl = el('kpiGlobalCacheHit');
    if (typeof s.globalCacheHitRate === 'number' && Number.isFinite(s.globalCacheHitRate)) {
      cacheRateEl.textContent = s.globalCacheHitRate.toFixed(1) + '%';
      cacheRateEl.style.color = s.globalCacheHitRate >= 80 ? 'var(--ok)' : (s.globalCacheHitRate >= 50 ? 'var(--warn)' : 'var(--text)');
    } else {
      cacheRateEl.textContent = '—';
      cacheRateEl.style.color = 'var(--text)';
    }
    el('kpiPeakTokens').textContent = fmtTokens(s.peakDailyTokens);
    el('kpiLongestTask').textContent = dict().durFmt(s.longestTaskDurationSec);
    el('kpiLongestStreak').textContent = s.longestStreakDays + t('daysUnit');
    el('kpiCurrentStreak').textContent = s.currentStreakDays + t('daysUnit');
    renderHeatmap(data.heatmap);
    renderModelBreakdown();
    if (el('pricingPanel')?.classList.contains('open')) {
      renderPricingEditor();
    }
    el('updatedAt').textContent = t('statsAt') + new Date(data.timestamp).toLocaleTimeString();
  }

  async function pollStats(force) {
    try {
      const q = force ? '?force=1' : '';
      const res = await fetch('/api/stats' + q, { cache: 'no-store' });
      const data = await res.json();
      renderStats(data);
    } catch (err) {
      renderStats({ ok: false, error: err?.message || 'Network error' });
    }
  }

  function switchTab(nextTab) {
    activeTab = nextTab;
    el('tabLive').classList.toggle('active', nextTab === 'live');
    el('tabStats').classList.toggle('active', nextTab === 'stats');
    el('panelLive').classList.toggle('active', nextTab === 'live');
    el('panelStats').classList.toggle('active', nextTab === 'stats');
    el('toggleBtn').style.display = nextTab === 'live' ? '' : 'none';
    if (nextTab === 'stats') {
      pollStats(false);
    } else {
      poll();
    }
  }

  el('tabLive').addEventListener('click', () => switchTab('live'));
  el('tabStats').addEventListener('click', () => switchTab('stats'));

  el('modeDaily').addEventListener('click', () => {
    heatmapMode = 'daily';
    selectedStatsPeriod = null;
    el('modeDaily').classList.add('active');
    el('modeWeekly').classList.remove('active');
    if (lastStatsData?.heatmap) renderHeatmap(lastStatsData.heatmap);
    renderModelBreakdown();
  });

  el('modeWeekly').addEventListener('click', () => {
    heatmapMode = 'weekly';
    selectedStatsPeriod = null;
    el('modeWeekly').classList.add('active');
    el('modeDaily').classList.remove('active');
    if (lastStatsData?.heatmap) renderHeatmap(lastStatsData.heatmap);
    renderModelBreakdown();
  });

  el('modelScopeReset').addEventListener('click', () => {
    selectedStatsPeriod = null;
    if (lastStatsData?.heatmap) renderHeatmap(lastStatsData.heatmap);
    renderModelBreakdown();
  });

  el('swarmScopeBtn').addEventListener('click', () => {
    includeSwarmTotals = !includeSwarmTotals;
    if (lastSnapshotData) renderSnapshot(lastSnapshotData);
  });

  el('pricingToggleBtn').addEventListener('click', () => {
    const panel = el('pricingPanel');
    if (!panel) return;
    const isOpen = panel.classList.toggle('open');
    if (isOpen) renderPricingEditor();
  });

  el('pricingSaveBtn').addEventListener('click', async () => {
    const overrides = {};
    document.querySelectorAll('#pricingGrid .pricing-input').forEach((inp) => {
      const m = inp.dataset.model;
      const f = inp.dataset.field;
      const v = Number(inp.value);
      if (!m || !f || !Number.isFinite(v) || v < 0) return;
      if (!overrides[m]) overrides[m] = {};
      overrides[m][f] = v;
    });
    try {
      await fetch('/api/pricing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ overrides }),
      });
      el('pricingPanel').classList.remove('open');
      await pollStats(true);
    } catch (_) { /* ignore */ }
  });

  el('pricingResetBtn').addEventListener('click', async () => {
    try {
      await fetch('/api/pricing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reset: true }),
      });
      await pollStats(true);
      renderPricingEditor();
    } catch (_) { /* ignore */ }
  });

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

  el('refreshBtn').addEventListener('click', () => {
    if (activeTab === 'stats') {
      pollStats(true);
    } else {
      poll();
    }
  });

  el('langBtn').addEventListener('click', () => {
    lang = lang === 'zh' ? 'en' : 'zh';
    try { localStorage.setItem('mcm_lang', lang); } catch (_) { /* ignore */ }
    applyStaticI18n();
    if (activeTab === 'stats') {
      if (lastStatsData) renderStats(lastStatsData);
    } else if (lastSnapshotData) {
      renderSnapshot(lastSnapshotData);
    }
  });

  el('toggleBtn').addEventListener('click', () => {
    paused = !paused;
    el('toggleBtn').textContent = paused ? t('resume') : t('pause');
    el('statusDot').className = paused ? 'dot paused' : 'dot';
    if (!paused) poll();
  });

  window.addEventListener('focus', () => {
    if (refreshHostConversationId() || (!document.hidden && !paused)) poll();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !paused) poll();
  });

  applyStaticI18n();
  poll();
  startTimer();
})();
</script>
</body>
</html>`;
}
