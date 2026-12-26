/**
 * Incremental, local-only historical token statistics & heatmap aggregator.
 *
 * - Reads trajectories from Antigravity's loopback Language Server.
 * - Persists per-conversation summaries to Sidecar's local data directory so
 *   historical streaks and heatmaps survive conversation cleanup.
 * - Zero external dependencies, zero outbound network traffic.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { callLsRpc, toNum } from './telemetry.mjs';
import { loadPricingOverrides, resolveModelRate, computeTokenCost } from './pricing.mjs';

const STATS_FILE_NAME = 'token-stats-v1.json';
const CACHE_TTL_MS = 15_000;
const MAX_CONCURRENCY = 4;

let lastRefreshMs = 0;
let cachedResponse = null;

export function invalidateStatsCache() {
  lastRefreshMs = 0;
  cachedResponse = null;
}

function getDataDir() {
  const envDir = process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR;
  if (typeof envDir === 'string' && envDir.trim()) {
    return envDir.trim();
  }
  return path.join(
    os.homedir(),
    '.gemini',
    'antigravity',
    'sidecar_data',
    'my-context-monitor',
    'context_monitor',
    'data',
  );
}

function getStatsFilePath() {
  return path.join(getDataDir(), STATS_FILE_NAME);
}

function loadStore() {
  try {
    const raw = fs.readFileSync(getStatsFilePath(), 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.conversations && typeof parsed.conversations === 'object') {
      return parsed;
    }
  } catch { /* first run or unreadable */ }
  return { version: 1, conversations: {} };
}

function saveStore(store) {
  try {
    const dir = getDataDir();
    fs.mkdirSync(dir, { recursive: true });
    const target = getStatsFilePath();
    const tmp = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, target);
  } catch {
    // Non-fatal: in-memory stats still work even if disk is read-only
  }
}

function formatLocalDayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDayKeyFromIso(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return formatLocalDayKey(d);
}

function parseDurationSec(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') {
    const m = /^([\d.]+)s$/i.exec(raw.trim());
    if (m) return Number(m[1]);
  }
  return 0;
}

function resolveEntryDayKey(entry, steps, fallbackDayKey) {
  if (Array.isArray(steps) && steps.length > 0) {
    const indices = Array.isArray(entry?.stepIndices) ? entry.stepIndices : [];
    for (const idx of indices) {
      const meta = steps[idx]?.metadata;
      const iso = meta?.createdAt || meta?.startedAt || meta?.completedAt;
      if (iso) {
        const key = parseDayKeyFromIso(iso);
        if (key) return key;
      }
    }
  }
  return fallbackDayKey;
}

function extractModelLabelMap(userStatus) {
  const configs = userStatus?.cascadeModelConfigData?.clientModelConfigs || [];
  const map = new Map();
  for (const cfg of configs) {
    const id = cfg?.modelOrAlias?.model || cfg?.modelOrAlias?.alias || '';
    if (id && cfg?.label) map.set(id, cfg.label);
  }
  return map;
}

function resolveModelLabel(cm, u, modelLabelMap) {
  if (typeof cm?.modelDisplayName === 'string' && cm.modelDisplayName.trim()) {
    return cm.modelDisplayName.trim();
  }
  const modelId = cm?.model || u?.model || '';
  if (modelId && modelLabelMap && modelLabelMap.has(modelId)) {
    return modelLabelMap.get(modelId);
  }
  return cm?.responseModel || modelId || 'Unknown Model';
}

function mergeModelBucket(targetMap, modelName, src) {
  if (!targetMap[modelName]) {
    targetMap[modelName] = {
      totalTokens: 0,
      inputTokens: 0,
      cacheReadTokens: 0,
      outputTokens: 0,
      callCount: 0,
    };
  }
  const dst = targetMap[modelName];
  dst.totalTokens += toNum(src.totalTokens);
  dst.inputTokens += toNum(src.inputTokens);
  dst.cacheReadTokens += toNum(src.cacheReadTokens);
  dst.outputTokens += toNum(src.outputTokens);
  dst.callCount += toNum(src.callCount);
}

function modelMapToSortedList(modelMap, pricingOverrides = null) {
  return Object.entries(modelMap || {})
    .map(([model, v]) => {
      const inputTokens = toNum(v.inputTokens);
      const cacheReadTokens = toNum(v.cacheReadTokens);
      const outputTokens = toNum(v.outputTokens);
      const rate = resolveModelRate(model, pricingOverrides);
      const cost = computeTokenCost(inputTokens, cacheReadTokens, outputTokens, rate);
      return {
        model,
        totalTokens: toNum(v.totalTokens),
        inputTokens,
        cacheReadTokens,
        outputTokens,
        callCount: toNum(v.callCount),
        rate,
        costUsd: cost.costUsd,
        savedUsd: cost.savedUsd,
        inputCostUsd: cost.inputCostUsd,
        cacheCostUsd: cost.cacheCostUsd,
        outputCostUsd: cost.outputCostUsd,
      };
    })
    .filter((m) => m.totalTokens > 0)
    .sort((a, b) => b.totalTokens - a.totalTokens);
}

function extractEntryMessageId(cm, u) {
  const id = u?.messageId || u?.responseId || u?.providerAssignedMessageId || cm?.messageId || '';
  return typeof id === 'string' && id.trim() ? id.trim() : '';
}

function isSubagentTrajectory(id, info) {
  const tm = info?.trajectoryMetadata;
  if (!tm) return false;
  if (tm.parentConversationId) return true;
  if (tm.rootConversationId && tm.rootConversationId !== id) return true;
  return Boolean(tm.subagentSpec);
}

function summarizeTrajectoryMetadata(
  metaResp,
  createdTime,
  lastModifiedTime,
  steps = null,
  modelLabelMap = null,
  seenMessageIds = null,
  isSubagent = false,
) {
  const list = Array.isArray(metaResp?.generatorMetadata)
    ? metaResp.generatorMetadata
    : [];

  const createdDay = parseDayKeyFromIso(createdTime);
  const modDay = parseDayKeyFromIso(lastModifiedTime);
  const fallbackDayKey = createdDay || modDay || formatLocalDayKey(new Date());

  let inputTokens = 0;
  let cacheReadTokens = 0;
  let outputTokens = 0;
  let callCount = 0;
  let modelTimeSec = 0;
  const dailyBuckets = {};
  const ownedMessageIds = [];
  const localSeen = new Set();

  for (const entry of list) {
    const cm = entry?.chatModel;
    if (!cm) continue;
    const u = cm.usage || {};
    const msgId = extractEntryMessageId(cm, u);
    if (msgId) {
      if ((seenMessageIds && seenMessageIds.has(msgId)) || localSeen.has(msgId)) {
        continue;
      }
      localSeen.add(msgId);
      ownedMessageIds.push(msgId);
      if (seenMessageIds) seenMessageIds.add(msgId);
    }

    const inp = toNum(u.inputTokens);
    const cac = toNum(u.cacheReadTokens);
    const out = toNum(u.outputTokens);
    const tot = inp + cac + out;

    inputTokens += inp;
    cacheReadTokens += cac;
    outputTokens += out;
    modelTimeSec += parseDurationSec(cm.timeToFirstToken) + parseDurationSec(cm.streamingDuration);
    callCount += 1;

    const dayKey = resolveEntryDayKey(entry, steps, fallbackDayKey);
    if (!dailyBuckets[dayKey]) {
      dailyBuckets[dayKey] = {
        totalTokens: 0,
        inputTokens: 0,
        cacheReadTokens: 0,
        outputTokens: 0,
        models: {},
      };
    }
    dailyBuckets[dayKey].totalTokens += tot;
    dailyBuckets[dayKey].inputTokens += inp;
    dailyBuckets[dayKey].cacheReadTokens += cac;
    dailyBuckets[dayKey].outputTokens += out;

    const modelLabel = resolveModelLabel(cm, u, modelLabelMap);
    mergeModelBucket(dailyBuckets[dayKey].models, modelLabel, {
      totalTokens: tot,
      inputTokens: inp,
      cacheReadTokens: cac,
      outputTokens: out,
      callCount: 1,
    });
  }

  let spanSec = 0;
  if (createdTime && lastModifiedTime) {
    const startMs = new Date(createdTime).getTime();
    const endMs = new Date(lastModifiedTime).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
      spanSec = Math.round((endMs - startMs) / 1000);
    }
  }

  return {
    createdTime: createdTime || '',
    lastModifiedTime: lastModifiedTime || '',
    dayKey: fallbackDayKey,
    dailyBuckets,
    ownedMessageIds,
    isSubagent: Boolean(isSubagent),
    hasModelBreakdown: true,
    hasDedupV2: true,
    durationSec: spanSec > 0 ? spanSec : Math.round(modelTimeSec),
    totalTokens: inputTokens + cacheReadTokens + outputTokens,
    inputTokens,
    cacheReadTokens,
    outputTokens,
    callCount,
  };
}

async function mapWithConcurrency(items, limit, fn) {
  const results = [];
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const current = idx;
      idx += 1;
      results[current] = await fn(items[current]);
    }
  }
  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

function quantizeLevel(value, maxValue) {
  if (!value || value <= 0 || !maxValue || maxValue <= 0) return 0;
  const ratio = Math.sqrt(value / maxValue);
  if (ratio >= 0.75) return 4;
  if (ratio >= 0.48) return 3;
  if (ratio >= 0.24) return 2;
  return 1;
}

function computeStreaks(dailyMap) {
  const activeDays = Object.entries(dailyMap)
    .filter(([, v]) => v.totalTokens > 0)
    .map(([k]) => k)
    .sort();

  if (activeDays.length === 0) {
    return { longestStreakDays: 0, currentStreakDays: 0 };
  }

  const toDayNum = (key) => {
    const [y, m, d] = key.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  };

  let longest = 1;
  let run = 1;
  for (let i = 1; i < activeDays.length; i += 1) {
    if (toDayNum(activeDays[i]) === toDayNum(activeDays[i - 1]) + 1) {
      run += 1;
      if (run > longest) longest = run;
    } else {
      run = 1;
    }
  }

  const todayNum = toDayNum(formatLocalDayKey(new Date()));
  const lastActiveNum = toDayNum(activeDays[activeDays.length - 1]);
  let current = 0;
  if (lastActiveNum === todayNum || lastActiveNum === todayNum - 1) {
    current = 1;
    for (let i = activeDays.length - 2; i >= 0; i -= 1) {
      if (toDayNum(activeDays[i]) === toDayNum(activeDays[i + 1]) - 1) {
        current += 1;
      } else {
        break;
      }
    }
  }

  return { longestStreakDays: longest, currentStreakDays: current };
}

function buildHeatmapData(dailyMap, peakDailyTokens, pricingOverrides = null) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Align to 52 full weeks + current partial week (Sunday start, 7 rows per week)
  const totalWeeks = 53;
  const endDow = today.getDay(); // 0=Sun..6=Sat
  const startDate = new Date(today);
  startDate.setDate(today.getDate() - endDow - (totalWeeks - 1) * 7);

  const weeks = [];
  const monthLabels = [];
  let lastLabeledMonth = -1;

  for (let w = 0; w < totalWeeks; w += 1) {
    const days = [];
    let weekTokens = 0;
    let weekInput = 0;
    let weekCache = 0;
    let weekOutput = 0;
    let activeDays = 0;
    const weekModels = {};

    for (let r = 0; r < 7; r += 1) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + w * 7 + r);
      const isFuture = d.getTime() > today.getTime();
      const key = formatLocalDayKey(d);
      const rec = !isFuture ? dailyMap[key] : null;
      const tokens = rec ? rec.totalTokens : 0;

      if (r === 0 || (w === 0 && r === 0)) {
        const m = d.getMonth();
        if (m !== lastLabeledMonth) {
          // Avoid crowding the first column if month changes right away
          if (monthLabels.length === 0 || w - monthLabels[monthLabels.length - 1].weekIndex >= 3) {
            monthLabels.push({ weekIndex: w, month: m + 1, label: `${m + 1}月` });
            lastLabeledMonth = m;
          }
        }
      }

      if (tokens > 0) {
        weekTokens += tokens;
        weekInput += rec.inputTokens;
        weekCache += rec.cacheReadTokens;
        weekOutput += rec.outputTokens;
        activeDays += 1;
        if (rec.models) {
          for (const [mName, mv] of Object.entries(rec.models)) {
            mergeModelBucket(weekModels, mName, mv);
          }
        }
      }

      const dayModels = rec && rec.models ? modelMapToSortedList(rec.models, pricingOverrides) : [];
      const dayCostUsd = dayModels.reduce((acc, m) => acc + m.costUsd, 0);
      const daySavedUsd = dayModels.reduce((acc, m) => acc + m.savedUsd, 0);
      const daySubTokens = rec ? toNum(rec.subagentTokens) : 0;

      days.push({
        date: key,
        tokens,
        mainTokens: Math.max(0, tokens - daySubTokens),
        subagentTokens: daySubTokens,
        inputTokens: rec ? rec.inputTokens : 0,
        cacheReadTokens: rec ? rec.cacheReadTokens : 0,
        outputTokens: rec ? rec.outputTokens : 0,
        costUsd: dayCostUsd,
        savedUsd: daySavedUsd,
        level: isFuture ? -1 : quantizeLevel(tokens, peakDailyTokens),
        models: dayModels,
      });
    }

    const weekModelsList = modelMapToSortedList(weekModels, pricingOverrides);
    const weekCostUsd = weekModelsList.reduce((acc, m) => acc + m.costUsd, 0);
    const weekSavedUsd = weekModelsList.reduce((acc, m) => acc + m.savedUsd, 0);
    const weekSubTokens = days.reduce((acc, d) => acc + (d.subagentTokens || 0), 0);

    weeks.push({
      startDate: days[0].date,
      endDate: days[6].date,
      totalTokens: weekTokens,
      mainTokens: Math.max(0, weekTokens - weekSubTokens),
      subagentTokens: weekSubTokens,
      inputTokens: weekInput,
      cacheReadTokens: weekCache,
      outputTokens: weekOutput,
      costUsd: weekCostUsd,
      savedUsd: weekSavedUsd,
      activeDays,
      models: weekModelsList,
      days,
    });
  }

  const peakWeeklyTokens = weeks.reduce((m, w) => Math.max(m, w.totalTokens), 0);
  const weeklySeries = weeks.map((w) => ({
    startDate: w.startDate,
    endDate: w.endDate,
    totalTokens: w.totalTokens,
    mainTokens: w.mainTokens,
    subagentTokens: w.subagentTokens,
    inputTokens: w.inputTokens,
    cacheReadTokens: w.cacheReadTokens,
    outputTokens: w.outputTokens,
    costUsd: w.costUsd,
    savedUsd: w.savedUsd,
    activeDays: w.activeDays,
    models: w.models,
    level: quantizeLevel(w.totalTokens, peakWeeklyTokens),
  }));

  return { weeks, weeklySeries, peakWeeklyTokens, monthLabels };
}

export async function getTokenStats(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedResponse && now - lastRefreshMs < CACHE_TTL_MS) {
    return cachedResponse;
  }

  try {
    const store = loadStore();
    const [allResp, userRes] = await Promise.all([
      callLsRpc('GetAllCascadeTrajectories', {}, 8000),
      callLsRpc('GetUserStatus', {}, 5000).catch(() => null),
    ]);
    const modelLabelMap = extractModelLabelMap(userRes?.userStatus);
    const summaries = allResp?.trajectorySummaries || {};

    const orderedEntries = Object.entries(summaries)
      .map(([id, info]) => ({
        id,
        created: info?.createdTime || '',
        mod: info?.lastModifiedTime || '',
        isSubagent: isSubagentTrajectory(id, info),
      }))
      .sort((a, b) => (a.created || '').localeCompare(b.created || ''));

    let metaDirty = false;
    const toFetch = [];
    for (const item of orderedEntries) {
      const prev = store.conversations[item.id];
      if (prev && prev.isSubagent !== item.isSubagent) {
        prev.isSubagent = item.isSubagent;
        metaDirty = true;
      }
      if (
        !prev ||
        prev.lastModifiedTime !== item.mod ||
        prev.totalTokens === undefined ||
        !prev.dailyBuckets ||
        !prev.hasModelBreakdown ||
        !prev.hasDedupV2
      ) {
        toFetch.push(item);
      }
    }

    if (toFetch.length > 0) {
      const fetchedById = new Map();
      await mapWithConcurrency(toFetch, MAX_CONCURRENCY, async ({ id, created, mod, isSubagent }) => {
        try {
          const createdDay = parseDayKeyFromIso(created);
          const modDay = parseDayKeyFromIso(mod);
          const isCrossDay = Boolean(createdDay && modDay && createdDay !== modDay);

          const metaPromise = callLsRpc(
            'GetCascadeTrajectoryGeneratorMetadata',
            { cascadeId: id },
            8000,
          );
          const stepsPromise = isCrossDay
            ? callLsRpc('GetCascadeTrajectorySteps', { cascadeId: id }, 15000).catch(() => null)
            : Promise.resolve(null);

          const [metaResp, stepsResp] = await Promise.all([metaPromise, stepsPromise]);
          const steps = Array.isArray(stepsResp?.steps) ? stepsResp.steps : null;
          fetchedById.set(id, { metaResp, steps, created, mod, isSubagent });
        } catch {
          // Skip transient error for a single trajectory
        }
      });

      // Deduplicate shared messageIds across forked conversations in chronological (createdTime) order
      const seenMessageIds = new Set();
      const activeIdSet = new Set(orderedEntries.map((e) => e.id));
      for (const [id, rec] of Object.entries(store.conversations)) {
        if (!activeIdSet.has(id) && Array.isArray(rec?.ownedMessageIds)) {
          for (const mid of rec.ownedMessageIds) seenMessageIds.add(mid);
        }
      }

      for (const item of orderedEntries) {
        const fetched = fetchedById.get(item.id);
        if (fetched) {
          store.conversations[item.id] = summarizeTrajectoryMetadata(
            fetched.metaResp,
            fetched.created,
            fetched.mod,
            fetched.steps,
            modelLabelMap,
            seenMessageIds,
            fetched.isSubagent,
          );
          metaDirty = true;
        } else {
          const prev = store.conversations[item.id];
          if (Array.isArray(prev?.ownedMessageIds)) {
            for (const mid of prev.ownedMessageIds) seenMessageIds.add(mid);
          }
        }
      }
    }
    if (metaDirty) {
      saveStore(store);
    }

    const dailyMap = {};
    const overallModels = {};
    let totalTokens = 0;
    let totalSubagentTokens = 0;
    let totalInputTokens = 0;
    let totalCacheReadTokens = 0;
    let totalOutputTokens = 0;
    let longestTaskDurationSec = 0;
    let totalConversations = 0;

    for (const rec of Object.values(store.conversations)) {
      if (!rec || typeof rec !== 'object') continue;
      totalConversations += 1;
      const t = toNum(rec.totalTokens);
      const isSub = Boolean(rec.isSubagent);
      totalTokens += t;
      if (isSub) totalSubagentTokens += t;
      totalInputTokens += toNum(rec.inputTokens);
      totalCacheReadTokens += toNum(rec.cacheReadTokens);
      totalOutputTokens += toNum(rec.outputTokens);
      if (toNum(rec.durationSec) > longestTaskDurationSec) {
        longestTaskDurationSec = toNum(rec.durationSec);
      }

      if (rec.dailyBuckets && typeof rec.dailyBuckets === 'object') {
        for (const [key, b] of Object.entries(rec.dailyBuckets)) {
          if (!key || !b) continue;
          if (!dailyMap[key]) {
            dailyMap[key] = {
              totalTokens: 0,
              subagentTokens: 0,
              inputTokens: 0,
              cacheReadTokens: 0,
              outputTokens: 0,
              models: {},
            };
          }
          const bt = toNum(b.totalTokens);
          dailyMap[key].totalTokens += bt;
          if (isSub) dailyMap[key].subagentTokens += bt;
          dailyMap[key].inputTokens += toNum(b.inputTokens);
          dailyMap[key].cacheReadTokens += toNum(b.cacheReadTokens);
          dailyMap[key].outputTokens += toNum(b.outputTokens);
          if (b.models && typeof b.models === 'object') {
            for (const [mName, mv] of Object.entries(b.models)) {
              mergeModelBucket(dailyMap[key].models, mName, mv);
              mergeModelBucket(overallModels, mName, mv);
            }
          }
        }
      } else {
        const key = rec.dayKey || parseDayKeyFromIso(rec.lastModifiedTime || rec.createdTime);
        if (!key) continue;
        if (!dailyMap[key]) {
          dailyMap[key] = {
            totalTokens: 0,
            subagentTokens: 0,
            inputTokens: 0,
            cacheReadTokens: 0,
            outputTokens: 0,
            models: {},
          };
        }
        dailyMap[key].totalTokens += t;
        if (isSub) dailyMap[key].subagentTokens += t;
        dailyMap[key].inputTokens += toNum(rec.inputTokens);
        dailyMap[key].cacheReadTokens += toNum(rec.cacheReadTokens);
        dailyMap[key].outputTokens += toNum(rec.outputTokens);
      }
    }

    let peakDailyTokens = 0;
    for (const d of Object.values(dailyMap)) {
      if (d.totalTokens > peakDailyTokens) peakDailyTokens = d.totalTokens;
    }

    const pricingOverrides = loadPricingOverrides();
    const { longestStreakDays, currentStreakDays } = computeStreaks(dailyMap);
    const heatmap = buildHeatmapData(dailyMap, peakDailyTokens, pricingOverrides);
    const modelBreakdown = modelMapToSortedList(overallModels, pricingOverrides);
    const totalCostUsd = modelBreakdown.reduce((acc, m) => acc + m.costUsd, 0);
    const totalSavedUsd = modelBreakdown.reduce((acc, m) => acc + m.savedUsd, 0);
    const totalPromptTokens = totalInputTokens + totalCacheReadTokens;
    const globalCacheHitRate =
      totalPromptTokens > 0 ? (totalCacheReadTokens / totalPromptTokens) * 100 : null;

    cachedResponse = {
      ok: true,
      timestamp: new Date().toISOString(),
      error: null,
      summary: {
        totalTokens,
        totalMainTokens: Math.max(0, totalTokens - totalSubagentTokens),
        totalSubagentTokens,
        totalInputTokens,
        totalCacheReadTokens,
        totalOutputTokens,
        globalCacheHitRate,
        totalCostUsd,
        totalSavedUsd,
        peakDailyTokens,
        longestTaskDurationSec,
        longestStreakDays,
        currentStreakDays,
        totalConversations,
      },
      modelBreakdown,
      pricingOverrides,
      heatmap,
    };
    lastRefreshMs = now;
    return cachedResponse;
  } catch (err) {
    return {
      ok: false,
      timestamp: new Date().toISOString(),
      error: err instanceof Error ? err.message : String(err),
      summary: null,
      heatmap: null,
    };
  }
}
