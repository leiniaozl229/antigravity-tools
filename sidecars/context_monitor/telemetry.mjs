/**
 * Loopback-only telemetry client for Antigravity Language Server.
 *
 * Security invariants:
 * - Zero external dependencies (Node.js built-ins only).
 * - Refuses any non-loopback LS address (127.0.0.1 / localhost / ::1 only).
 * - Never sends credentials or telemetry outside the local machine.
 */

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

function toNum(val) {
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

async function callLsRpc(method, body = {}, timeoutMs = 5000) {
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

function normalizeQuotaGroupLabel(label) {
  return String(label || 'Unknown')
    .replace(/\s*\((?:Extra[- ]?High|XHigh|High|Medium|Low|Fast|Max)\)\s*$/i, '')
    .trim();
}

function extractQuotasAndModels(userStatus) {
  const configs = userStatus?.cascadeModelConfigData?.clientModelConfigs || [];
  const modelLabelMap = new Map();
  const grouped = new Map();

  for (const cfg of configs) {
    const modelId = cfg?.modelOrAlias?.model || cfg?.modelOrAlias?.alias || '';
    const label = cfg?.label || modelId;
    if (modelId) modelLabelMap.set(modelId, label);

    const qi = cfg?.quotaInfo;
    if (!qi || typeof qi.remainingFraction !== 'number') continue;

    const baseLabel = normalizeQuotaGroupLabel(label);
    const resetTime = typeof qi.resetTime === 'string' ? qi.resetTime : null;
    const key = `${baseLabel}::${resetTime || ''}::${qi.remainingFraction.toFixed(4)}`;

    if (!grouped.has(key)) {
      grouped.set(key, {
        label: baseLabel,
        remainingFraction: Math.max(0, Math.min(1, qi.remainingFraction)),
        resetTime,
      });
    }
  }

  return {
    modelLabelMap,
    quotas: Array.from(grouped.values()),
  };
}

function extractConversations(allTrajResp) {
  const summaries = allTrajResp?.trajectorySummaries || {};
  return Object.entries(summaries)
    .map(([id, info]) => ({
      id,
      summary: (info?.summary || '').trim() || `Conversation ${id.slice(0, 8)}`,
      stepCount: toNum(info?.stepCount),
      lastModifiedTime: info?.lastModifiedTime || '',
      status: info?.status || 'UNKNOWN',
    }))
    .sort((a, b) => (b.lastModifiedTime || '').localeCompare(a.lastModifiedTime || ''))
    .slice(0, 30);
}

function extractTelemetryFromMetadata(metaResp, modelLabelMap) {
  const list = Array.isArray(metaResp?.generatorMetadata)
    ? metaResp.generatorMetadata
    : [];

  let totalInput = 0;
  let totalOutput = 0;
  let totalThinking = 0;
  let totalCacheRead = 0;
  let callCount = 0;
  let latestEntry = null;

  for (const entry of list) {
    const cm = entry?.chatModel;
    if (!cm) continue;
    const u = cm.usage || {};
    totalInput += toNum(u.inputTokens);
    totalOutput += toNum(u.outputTokens);
    totalThinking += toNum(u.thinkingOutputTokens);
    totalCacheRead += toNum(u.cacheReadTokens);
    callCount += 1;
    latestEntry = cm;
  }

  const sessionTotals = {
    callCount,
    inputTokens: totalInput,
    outputTokens: totalOutput,
    thinkingTokens: totalThinking,
    cacheReadTokens: totalCacheRead,
  };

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
  const usedTokens =
    toNum(cw.estimatedTokensUsed) ||
    toNum(cw.tokenBreakdown?.totalTokens) ||
    (inputTokens + cacheReadTokens + outputTokens);
  const remainingTokens = maxTokens > 0 ? Math.max(0, maxTokens - usedTokens) : null;
  const usagePct = maxTokens > 0 ? (usedTokens / maxTokens) * 100 : null;

  const rawGroups = Array.isArray(cw.tokenBreakdown?.groups)
    ? cw.tokenBreakdown.groups
    : [];
  const breakdown = rawGroups
    .map((g) => ({
      name: g?.name || 'Other',
      tokens: toNum(g?.numTokens),
    }))
    .filter((g) => g.tokens > 0)
    .sort((a, b) => b.tokens - a.tokens);

  const modelId = latestEntry.model || u.model || '';
  const modelLabel =
    modelLabelMap.get(modelId) ||
    latestEntry.responseModel ||
    modelId ||
    'Unknown Model';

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
      ttftSec: parseDurationSec(latestEntry.timeToFirstToken),
      streamingSec: parseDurationSec(latestEntry.streamingDuration),
    },
    sessionTotals,
  };
}

export async function getTelemetrySnapshot(requestedCascadeId = '') {
  const now = new Date().toISOString();
  try {
    const [userRes, trajRes] = await Promise.allSettled([
      callLsRpc('GetUserStatus', {}),
      callLsRpc('GetAllCascadeTrajectories', {}),
    ]);

    const userStatus = userRes.status === 'fulfilled' ? userRes.value?.userStatus : null;
    const { modelLabelMap, quotas } = extractQuotasAndModels(userStatus);

    const conversations =
      trajRes.status === 'fulfilled' ? extractConversations(trajRes.value) : [];

    let activeId = '';
    if (requestedCascadeId && typeof requestedCascadeId === 'string' && requestedCascadeId.trim()) {
      activeId = requestedCascadeId.trim();
    } else {
      const running = conversations.find((c) => c.status === 'CASCADE_RUN_STATUS_RUNNING');
      activeId = running?.id || conversations[0]?.id || '';
    }

    let telemetry = {
      context: null,
      latestTurn: null,
      sessionTotals: { callCount: 0, inputTokens: 0, outputTokens: 0, thinkingTokens: 0, cacheReadTokens: 0 },
    };

    if (activeId) {
      const metaResp = await callLsRpc('GetCascadeTrajectoryGeneratorMetadata', {
        cascadeId: activeId,
      });
      telemetry = extractTelemetryFromMetadata(metaResp, modelLabelMap);
    }

    const planName = userStatus?.planStatus?.planInfo?.planName || '';

    return {
      ok: true,
      timestamp: now,
      error: null,
      planName,
      activeConversationId: activeId,
      conversations,
      ...telemetry,
      quotas,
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
      quotas: [],
    };
  }
}
