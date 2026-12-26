/**
 * Loopback-only telemetry client for Antigravity Language Server.
 *
 * Security invariants:
 * - Zero external dependencies (Node.js built-ins only).
 * - Refuses any non-loopback LS address (127.0.0.1 / localhost / ::1 only).
 * - Never sends credentials or telemetry outside the local machine.
 */

import { loadPricingOverrides, resolveModelRate, computeTokenCost } from './pricing.mjs';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function parseLoopbackBaseUrl(rawAddress) {
  if (typeof rawAddress !== 'string' || !rawAddress.trim()) {
    throw new Error('ANTIGRAVITY_LS_ADDRESS is not set');
  }
  const trimmed = rawAddress.trim().replace(/^https?:\/\//i, '');
  const url = new URL(`http://${trimmed}`);
  const host = url.hostname.toLowerCase();
  if (!LOOPBACK_HOSTS.has(host)) {
    throw new Error(`Refusing non-loopback LS address: ${host}`);
  }
  return url.origin;
}

export function toNum(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

function parseDurationSec(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') {
    const m = /^([\d.]+)s$/i.exec(raw.trim());
    if (m) return Number(m[1]);
  }
  return null;
}

export async function callLsRpc(method, body = {}, timeoutMs = 5000) {
  const baseUrl = parseLoopbackBaseUrl(process.env.ANTIGRAVITY_LS_ADDRESS);
  const csrf = process.env.ANTIGRAVITY_CSRF_TOKEN || '';
  if (!csrf) {
    throw new Error('ANTIGRAVITY_CSRF_TOKEN is not set');
  }

  const res = await fetch(
    `${baseUrl}/exa.language_server_pb.LanguageServerService/${method}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-codeium-csrf-token': csrf,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    },
  );

  if (!res.ok) {
    throw new Error(`${method} returned HTTP ${res.status}`);
  }
  return res.json();
}

function extractModelLabelMap(userStatus) {
  const configs = userStatus?.cascadeModelConfigData?.clientModelConfigs || [];
  const modelLabelMap = new Map();

  for (const cfg of configs) {
    const modelId = cfg?.modelOrAlias?.model || cfg?.modelOrAlias?.alias || '';
    const label = cfg?.label || modelId;
    if (modelId) modelLabelMap.set(modelId, label);
  }
  return modelLabelMap;
}

function extractQuotaGroups(quotaSummaryResp, userStatus) {
  const rawGroups = quotaSummaryResp?.response?.groups || quotaSummaryResp?.groups;
  if (Array.isArray(rawGroups) && rawGroups.length > 0) {
    return rawGroups.map((g) => ({
      displayName: g?.displayName || 'Models',
      buckets: (Array.isArray(g?.buckets) ? g.buckets : []).map((b) => {
        const win = String(b?.window || '').toLowerCase();
        const label =
          win === 'weekly'
            ? 'Weekly limit'
            : win === '5h'
              ? '5h limit'
              : (b?.displayName || b?.bucketId || 'Limit');
        return {
          label,
          window: win,
          remainingFraction:
            typeof b?.remainingFraction === 'number'
              ? Math.max(0, Math.min(1, b.remainingFraction))
              : 1,
          resetTime: typeof b?.resetTime === 'string' ? b.resetTime : null,
        };
      }),
    }));
  }

  // Fallback to GetUserStatus clientModelConfigs grouped into Gemini vs Claude/GPT
  const configs = userStatus?.cascadeModelConfigData?.clientModelConfigs || [];
  let gemini = null;
  let thirdParty = null;
  for (const cfg of configs) {
    const qi = cfg?.quotaInfo;
    if (!qi || typeof qi.remainingFraction !== 'number') continue;
    const is3p = /claude|gpt/i.test(cfg?.label || '');
    const bucket = {
      label: '5h limit',
      window: '5h',
      remainingFraction: Math.max(0, Math.min(1, qi.remainingFraction)),
      resetTime: typeof qi.resetTime === 'string' ? qi.resetTime : null,
    };
    if (is3p && !thirdParty) thirdParty = bucket;
    if (!is3p && !gemini) gemini = bucket;
  }
  const fallback = [];
  if (gemini) fallback.push({ displayName: 'Gemini Models', buckets: [gemini] });
  if (thirdParty) fallback.push({ displayName: 'Claude and GPT models', buckets: [thirdParty] });
  return fallback;
}

function isChildTrajectory(id, info) {
  const tm = info?.trajectoryMetadata;
  if (!tm) return false;
  if (tm.parentConversationId) return true;
  if (tm.rootConversationId && tm.rootConversationId !== id) return true;
  return Boolean(tm.subagentSpec);
}

function formatConversationTitle(id, info) {
  const summary = (info?.summary || '').trim();
  if (summary) return summary;
  const spec = info?.trajectoryMetadata?.subagentSpec;
  const role = (spec?.role || spec?.name || '').trim();
  if (role) return role;
  return `Conversation ${id.slice(0, 8)}`;
}

function extractConversations(allTrajResp) {
  const summaries = allTrajResp?.trajectorySummaries || {};
  const roots = new Map();
  const childrenByRoot = new Map();

  for (const [id, info] of Object.entries(summaries)) {
    const isChild = isChildTrajectory(id, info);
    const rootId = info?.trajectoryMetadata?.rootConversationId || id;
    const item = {
      id,
      rootId,
      isChild,
      summary: formatConversationTitle(id, info),
      stepCount: toNum(info?.stepCount),
      lastModifiedTime: info?.lastModifiedTime || '',
      status: info?.status || 'UNKNOWN',
      childCount: 0,
    };

    if (isChild && rootId !== id && summaries[rootId]) {
      if (!childrenByRoot.has(rootId)) childrenByRoot.set(rootId, []);
      childrenByRoot.get(rootId).push(item);
    } else {
      roots.set(id, item);
    }
  }

  for (const [rootId, kids] of childrenByRoot.entries()) {
    const root = roots.get(rootId);
    if (!root) continue;
    root.childCount = kids.length;
    kids.sort((a, b) => {
      const ar = a.status === 'CASCADE_RUN_STATUS_RUNNING' ? 1 : 0;
      const br = b.status === 'CASCADE_RUN_STATUS_RUNNING' ? 1 : 0;
      if (ar !== br) return br - ar;
      return (b.lastModifiedTime || '').localeCompare(a.lastModifiedTime || '');
    });
    const latestChildTime = kids[0]?.lastModifiedTime || '';
    root.familyLastModifiedTime =
      latestChildTime > root.lastModifiedTime ? latestChildTime : root.lastModifiedTime;
  }

  const sortedRoots = Array.from(roots.values())
    .sort((a, b) =>
      (b.familyLastModifiedTime || b.lastModifiedTime || '').localeCompare(
        a.familyLastModifiedTime || a.lastModifiedTime || '',
      ),
    )
    .slice(0, 25);

  const result = [];
  for (const r of sortedRoots) {
    result.push(r);
    const kids = childrenByRoot.get(r.id);
    if (kids && kids.length > 0) {
      for (const k of kids.slice(0, 12)) {
        result.push(k);
      }
    }
  }
  return result;
}

const GROUP_LABEL_MAP = {
  'Tools': '工具定义 (Tools)',
  'Skills': '技能 (Skills)',
  'System Prompt': '系统提示词 (System)',
  'Subagents': '子代理 (Subagents)',
  'Plugins': '插件 (Plugins)',
  'Mcp Tools': 'MCP 工具',
};

function parseChatChildMeta(rawName) {
  const m = /^(\d+)\s*:\s*([A-Z_]+)$/i.exec(String(rawName || '').trim());
  if (!m) return { stepNum: null, stepKind: null, name: String(rawName || 'item') };
  const stepNum = Number(m[1]);
  const stepKind = m[2].toUpperCase();
  const label =
    stepKind === 'USER_INPUT'
      ? `Step ${stepNum} · User Input`
      : stepKind === 'PLANNER_RESPONSE'
        ? `Step ${stepNum} · Model Response`
        : stepKind === 'GENERIC'
          ? `Step ${stepNum} · Tool Call/Output`
          : `Step ${stepNum} · ${stepKind}`;
  return { stepNum, stepKind, name: label };
}

function buildDetailedBreakdown(rawGroups) {
  const rows = [];

  for (const g of rawGroups) {
    const groupName = g?.name || 'Other';
    const groupTokens = toNum(g?.numTokens);
    if (groupTokens <= 0) continue;

    const rawChildren = Array.isArray(g?.children) ? g.children : [];

    if (g?.type === 'TOKEN_TYPE_CHAT_MESSAGES' || groupName === 'Chat Messages') {
      if (rawChildren.length > 0) {
        const buckets = {
          tool: { key: 'chat_tools', name: '工具调用与输出', tokens: 0, children: [] },
          model: { key: 'chat_model', name: '模型回复', tokens: 0, children: [] },
          user: { key: 'chat_user', name: '用户输入', tokens: 0, children: [] },
        };

        for (const ch of rawChildren) {
          const t = toNum(ch?.numTokens);
          if (t <= 0) continue;
          const cname = String(ch?.name || '');
          const childMeta = parseChatChildMeta(cname);
          if (/USER_INPUT/i.test(cname)) {
            buckets.user.tokens += t;
            buckets.user.children.push({ ...childMeta, tokens: t });
          } else if (/PLANNER_RESPONSE/i.test(cname)) {
            buckets.model.tokens += t;
            buckets.model.children.push({ ...childMeta, tokens: t });
          } else {
            buckets.tool.tokens += t;
            buckets.tool.children.push({ ...childMeta, tokens: t });
          }
        }

        for (const b of Object.values(buckets)) {
          if (b.tokens <= 0) continue;
          b.children.sort((a, c) => c.tokens - a.tokens);
          rows.push({
            key: b.key,
            name: b.name,
            tokens: b.tokens,
            children: b.children.slice(0, 10),
          });
        }
        continue;
      }
    }

    const children = rawChildren
      .map((ch) => ({ name: String(ch?.name || 'item'), tokens: toNum(ch?.numTokens) }))
      .filter((ch) => ch.tokens > 0)
      .sort((a, b) => b.tokens - a.tokens);

    rows.push({
      key: String(g?.type || groupName),
      name: GROUP_LABEL_MAP[groupName] || groupName,
      tokens: groupTokens,
      children: children.length > 1 ? children : [],
    });
  }

  return rows.sort((a, b) => b.tokens - a.tokens);
}

function summarizeMetadataUsage(metaResp, modelLabelMap, pricingOverrides, seenMessageIds = null) {
  const list = Array.isArray(metaResp?.generatorMetadata)
    ? metaResp.generatorMetadata
    : [];

  let totalInput = 0;
  let totalOutput = 0;
  let totalThinking = 0;
  let totalCacheRead = 0;
  let totalCostUsd = 0;
  let totalSavedUsd = 0;
  let totalStreamingSec = 0;
  let totalTimedOutput = 0;
  let callCount = 0;
  let latestEntry = null;

  for (const entry of list) {
    const cm = entry?.chatModel;
    if (!cm) continue;
    const u = cm.usage || {};
    const msgId = u?.messageId || u?.responseId || u?.providerAssignedMessageId || cm?.messageId || '';
    if (msgId && seenMessageIds) {
      if (seenMessageIds.has(msgId)) continue;
      seenMessageIds.add(msgId);
    }

    const inp = toNum(u.inputTokens);
    const cac = toNum(u.cacheReadTokens);
    const out = toNum(u.outputTokens);
    totalInput += inp;
    totalOutput += out;
    totalThinking += toNum(u.thinkingOutputTokens);
    totalCacheRead += cac;

    const mLabel =
      (typeof cm.modelDisplayName === 'string' && cm.modelDisplayName.trim()) ||
      modelLabelMap.get(cm.model || u.model || '') ||
      cm.responseModel ||
      cm.model ||
      '';
    const cost = computeTokenCost(inp, cac, out, resolveModelRate(mLabel, pricingOverrides));
    totalCostUsd += cost.costUsd;
    totalSavedUsd += cost.savedUsd;

    const streamSec = parseDurationSec(cm.streamingDuration);
    if (streamSec && streamSec >= 0.15 && out > 0) {
      totalStreamingSec += streamSec;
      totalTimedOutput += out;
    }
    callCount += 1;
    latestEntry = cm;
  }

  return {
    totals: {
      callCount,
      inputTokens: totalInput,
      outputTokens: totalOutput,
      thinkingTokens: totalThinking,
      cacheReadTokens: totalCacheRead,
      costUsd: totalCostUsd,
      savedUsd: totalSavedUsd,
      avgTokensPerSec: totalStreamingSec > 0 ? totalTimedOutput / totalStreamingSec : null,
    },
    totalStreamingSec,
    totalTimedOutput,
    latestEntry,
  };
}

function extractTelemetryFromMetadata(metaResp, modelLabelMap, seenMessageIds = null) {
  const pricingOverrides = loadPricingOverrides();
  const rootUsage = summarizeMetadataUsage(metaResp, modelLabelMap, pricingOverrides, seenMessageIds);
  const sessionTotals = rootUsage.totals;
  const latestEntry = rootUsage.latestEntry;

  if (!latestEntry) {
    return { context: null, latestTurn: null, sessionTotals };
  }

  const u = latestEntry.usage || {};
  const inputTokens = toNum(u.inputTokens);
  const outputTokens = toNum(u.outputTokens);
  const thinkingTokens = toNum(u.thinkingOutputTokens);
  const responseTokens = toNum(u.responseOutputTokens) || Math.max(0, outputTokens - thinkingTokens);
  const cacheReadTokens = toNum(u.cacheReadTokens);
  const promptTotal = inputTokens + cacheReadTokens;
  const cacheHitRate = promptTotal > 0 ? (cacheReadTokens / promptTotal) * 100 : null;

  const cw = latestEntry.chatStartMetadata?.contextWindowMetadata || {};
  const maxTokens = toNum(cw.maxContextTokens);
  const estimatedTokens =
    toNum(cw.estimatedTokensUsed) ||
    toNum(cw.tokenBreakdown?.totalTokens);
  // Prefer exact API tokenizer count (input + cacheRead); fall back to client heuristic estimate
  const usedTokens = promptTotal > 0 ? promptTotal : estimatedTokens;
  const remainingTokens = maxTokens > 0 ? Math.max(0, maxTokens - usedTokens) : null;
  const usagePct = maxTokens > 0 ? (usedTokens / maxTokens) * 100 : null;

  const rawGroups = Array.isArray(cw.tokenBreakdown?.groups)
    ? cw.tokenBreakdown.groups
    : [];
  const rawBreakdown = buildDetailedBreakdown(rawGroups);
  const rawBreakdownSum = rawBreakdown.reduce((acc, r) => acc + r.tokens, 0);
  const scale = promptTotal > 0 && rawBreakdownSum > 0 ? promptTotal / rawBreakdownSum : 1;
  const breakdown =
    scale === 1
      ? rawBreakdown
      : rawBreakdown.map((r) => ({
          ...r,
          tokens: Math.max(1, Math.round(r.tokens * scale)),
          children: Array.isArray(r.children)
            ? r.children.map((ch) => ({
                ...ch,
                tokens: Math.max(1, Math.round(ch.tokens * scale)),
              }))
            : [],
        }));

  const modelId = latestEntry.model || u.model || '';
  const modelLabel =
    modelLabelMap.get(modelId) ||
    latestEntry.responseModel ||
    modelId ||
    'Unknown Model';

  const ttftSec = parseDurationSec(latestEntry.timeToFirstToken);
  const streamingSec = parseDurationSec(latestEntry.streamingDuration);
  const tokensPerSec =
    streamingSec && streamingSec >= 0.15 && outputTokens > 0
      ? outputTokens / streamingSec
      : null;
  const turnCost = computeTokenCost(
    inputTokens,
    cacheReadTokens,
    outputTokens,
    resolveModelRate(modelLabel, pricingOverrides),
  );

  return {
    context: {
      usedTokens,
      maxTokens,
      remainingTokens,
      usagePct,
      breakdown,
    },
    latestTurn: {
      model: modelLabel,
      responseModel: latestEntry.responseModel || '',
      inputTokens,
      outputTokens,
      thinkingTokens,
      responseTokens,
      cacheReadTokens,
      cacheHitRate,
      costUsd: turnCost.costUsd,
      ttftSec,
      streamingSec,
      tokensPerSec,
    },
    sessionTotals,
    _timing: {
      totalStreamingSec: rootUsage.totalStreamingSec,
      totalTimedOutput: rootUsage.totalTimedOutput,
    },
  };
}

async function mapLimited(items, limit, fn) {
  const out = [];
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const idx = i;
      i += 1;
      out[idx] = await fn(items[idx]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return out;
}

export async function getTelemetrySnapshot(requestedCascadeId = '') {
  const now = new Date().toISOString();
  try {
    const [userRes, trajRes, quotaRes] = await Promise.allSettled([
      callLsRpc('GetUserStatus', {}),
      callLsRpc('GetAllCascadeTrajectories', {}),
      callLsRpc('RetrieveUserQuotaSummary', {}),
    ]);

    const userStatus = userRes.status === 'fulfilled' ? userRes.value?.userStatus : null;
    const quotaSummary = quotaRes.status === 'fulfilled' ? quotaRes.value : null;
    const modelLabelMap = extractModelLabelMap(userStatus);
    const quotaGroups = extractQuotaGroups(quotaSummary, userStatus);

    const summaries = trajRes.status === 'fulfilled' ? (trajRes.value?.trajectorySummaries || {}) : {};
    const conversations =
      trajRes.status === 'fulfilled' ? extractConversations(trajRes.value) : [];

    let activeId = '';
    if (requestedCascadeId && typeof requestedCascadeId === 'string' && requestedCascadeId.trim()) {
      activeId = requestedCascadeId.trim();
    } else {
      const runningRoot = conversations.find(
        (c) => !c.isChild && c.status === 'CASCADE_RUN_STATUS_RUNNING',
      );
      const runningAny = conversations.find((c) => c.status === 'CASCADE_RUN_STATUS_RUNNING');
      const firstRoot = conversations.find((c) => !c.isChild);
      activeId = runningRoot?.id || runningAny?.id || firstRoot?.id || conversations[0]?.id || '';
    }

    let telemetry = {
      context: null,
      latestTurn: null,
      sessionTotals: { callCount: 0, inputTokens: 0, outputTokens: 0, thinkingTokens: 0, cacheReadTokens: 0 },
    };
    let swarmSummary = null;

    if (activeId) {
      const seenMessageIds = new Set();
      const metaResp = await callLsRpc('GetCascadeTrajectoryGeneratorMetadata', {
        cascadeId: activeId,
      });
      telemetry = extractTelemetryFromMetadata(metaResp, modelLabelMap, seenMessageIds);

      const activeInfo = summaries[activeId];
      const activeIsRoot =
        activeInfo &&
        !isChildTrajectory(activeId, activeInfo);
      if (activeIsRoot) {
        const childEntries = Object.entries(summaries).filter(
          ([cid, info]) =>
            cid !== activeId &&
            info?.trajectoryMetadata?.rootConversationId === activeId,
        );
        if (childEntries.length > 0) {
          const pricingOverrides = loadPricingOverrides();
          const childResults = await mapLimited(childEntries, 6, async ([cid]) => {
            try {
              const cm = await callLsRpc(
                'GetCascadeTrajectoryGeneratorMetadata',
                { cascadeId: cid },
                5000,
              );
              return summarizeMetadataUsage(cm, modelLabelMap, pricingOverrides, seenMessageIds);
            } catch {
              return null;
            }
          });

          const ch = {
            callCount: 0,
            inputTokens: 0,
            outputTokens: 0,
            thinkingTokens: 0,
            cacheReadTokens: 0,
            costUsd: 0,
            savedUsd: 0,
          };
          let chStreamSec = 0;
          let chTimedOut = 0;
          for (const r of childResults) {
            if (!r) continue;
            ch.callCount += r.totals.callCount;
            ch.inputTokens += r.totals.inputTokens;
            ch.outputTokens += r.totals.outputTokens;
            ch.thinkingTokens += r.totals.thinkingTokens;
            ch.cacheReadTokens += r.totals.cacheReadTokens;
            ch.costUsd += r.totals.costUsd;
            ch.savedUsd += r.totals.savedUsd;
            chStreamSec += r.totalStreamingSec;
            chTimedOut += r.totalTimedOutput;
          }
          ch.avgTokensPerSec = chStreamSec > 0 ? chTimedOut / chStreamSec : null;

          const own = telemetry.sessionTotals;
          const combStreamSec = (telemetry._timing?.totalStreamingSec || 0) + chStreamSec;
          const combTimedOut = (telemetry._timing?.totalTimedOutput || 0) + chTimedOut;
          const runningChildCount = childEntries.filter(
            ([, info]) => info?.status === 'CASCADE_RUN_STATUS_RUNNING',
          ).length;

          swarmSummary = {
            childCount: childEntries.length,
            runningChildCount,
            own,
            children: ch,
            combined: {
              callCount: own.callCount + ch.callCount,
              inputTokens: own.inputTokens + ch.inputTokens,
              outputTokens: own.outputTokens + ch.outputTokens,
              thinkingTokens: own.thinkingTokens + ch.thinkingTokens,
              cacheReadTokens: own.cacheReadTokens + ch.cacheReadTokens,
              costUsd: (own.costUsd || 0) + ch.costUsd,
              savedUsd: (own.savedUsd || 0) + ch.savedUsd,
              avgTokensPerSec: combStreamSec > 0 ? combTimedOut / combStreamSec : null,
            },
          };
        }
      }
      delete telemetry._timing;
    }

    const planName =
      userStatus?.userTier?.name ||
      userStatus?.planStatus?.planInfo?.planName ||
      '';

    return {
      ok: true,
      timestamp: now,
      error: null,
      planName,
      activeConversationId: activeId,
      conversations,
      ...telemetry,
      swarmSummary,
      quotaGroups,
    };
  } catch (err) {
    return {
      ok: false,
      timestamp: now,
      error: err instanceof Error ? err.message : String(err),
      planName: '',
      activeConversationId: '',
      conversations: [],
      context: null,
      latestTurn: null,
      sessionTotals: null,
      quotaGroups: [],
    };
  }
}
