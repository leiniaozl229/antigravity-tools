/**
 * Local API reference pricing & cost estimation for Antigravity models.
 *
 * - Zero external dependencies, zero network calls.
 * - Uses public API reference rates (USD per 1M tokens) as defaults.
 * - Supports user overrides persisted atomically to pricing-v1.json.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PRICING_FILE_NAME = 'pricing-v1.json';

/**
 * Default reference API rates (USD per 1M tokens).
 * Matched in order against model display name / ID (case-insensitive).
 */
export const DEFAULT_PRICING_RULES = [
  {
    id: 'gemini-carbon',
    match: /carbon/i,
    inputPer1M: 4.0,
    cacheReadPer1M: 0.2,
    outputPer1M: 20.0,
  },
  {
    id: 'gemini-neon',
    match: /neon/i,
    inputPer1M: 3.0,
    cacheReadPer1M: 0.15,
    outputPer1M: 15.0,
  },
  {
    id: 'gemini-helium-hydrogen',
    match: /helium|hydrogen/i,
    inputPer1M: 1.5,
    cacheReadPer1M: 0.075,
    outputPer1M: 7.5,
  },
  {
    id: 'gemini-pro',
    match: /gemini[\s._-]*(?:2\.5|3|3\.1|4)[\s._-]*pro|\bpro\b/i,
    inputPer1M: 2.0,
    cacheReadPer1M: 0.2,
    outputPer1M: 12.0,
  },
  {
    id: 'gemini-flash-lite',
    match: /flash[\s._-]*lite/i,
    inputPer1M: 0.3,
    cacheReadPer1M: 0.03,
    outputPer1M: 2.5,
  },
  {
    id: 'gemini-flash',
    match: /argon|flash/i,
    inputPer1M: 0.75,
    cacheReadPer1M: 0.0375,
    outputPer1M: 3.75,
  },
  {
    id: 'claude-opus',
    match: /opus/i,
    inputPer1M: 4.0,
    cacheReadPer1M: 0.2,
    outputPer1M: 20.0,
  },
  {
    id: 'claude-sonnet',
    match: /sonnet/i,
    inputPer1M: 2.0,
    cacheReadPer1M: 0.1,
    outputPer1M: 10.0,
  },
  {
    id: 'claude-haiku',
    match: /haiku/i,
    inputPer1M: 0.1,
    cacheReadPer1M: 0.01,
    outputPer1M: 0.5,
  },
  {
    id: 'gpt',
    match: /gpt|o1|o3|o4/i,
    inputPer1M: 1.25,
    cacheReadPer1M: 0.125,
    outputPer1M: 10.0,
  },
];

export const FALLBACK_RATE = {
  inputPer1M: 1.25,
  cacheReadPer1M: 0.125,
  outputPer1M: 10.0,
};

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

function getPricingFilePath() {
  return path.join(getDataDir(), PRICING_FILE_NAME);
}

function sanitizeRate(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const inp = Number(raw.inputPer1M);
  const cac = Number(raw.cacheReadPer1M);
  const out = Number(raw.outputPer1M);
  if (!Number.isFinite(inp) || inp < 0) return null;
  if (!Number.isFinite(cac) || cac < 0) return null;
  if (!Number.isFinite(out) || out < 0) return null;
  return {
    inputPer1M: inp,
    cacheReadPer1M: cac,
    outputPer1M: out,
  };
}

export function loadPricingOverrides() {
  try {
    const raw = fs.readFileSync(getPricingFilePath(), 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.overrides && typeof parsed.overrides === 'object') {
      const clean = {};
      for (const [k, v] of Object.entries(parsed.overrides)) {
        const s = sanitizeRate(v);
        if (s && k.trim()) clean[k.trim()] = s;
      }
      return clean;
    }
  } catch { /* first run or unreadable */ }
  return {};
}

export function savePricingOverrides(overrides) {
  const clean = {};
  if (overrides && typeof overrides === 'object') {
    for (const [k, v] of Object.entries(overrides)) {
      const s = sanitizeRate(v);
      if (s && k.trim()) clean[k.trim()] = s;
    }
  }
  const dir = getDataDir();
  fs.mkdirSync(dir, { recursive: true });
  const target = getPricingFilePath();
  const tmp = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(
    tmp,
    JSON.stringify({ version: 1, overrides: clean }, null, 2) + '\n',
    { encoding: 'utf8', mode: 0o600 },
  );
  fs.renameSync(tmp, target);
  return clean;
}

export function getDefaultRate(modelName) {
  const name = String(modelName || '');
  for (const rule of DEFAULT_PRICING_RULES) {
    if (rule.match.test(name)) {
      return {
        inputPer1M: rule.inputPer1M,
        cacheReadPer1M: rule.cacheReadPer1M,
        outputPer1M: rule.outputPer1M,
        isCustom: false,
      };
    }
  }
  return { ...FALLBACK_RATE, isCustom: false };
}

export function resolveModelRate(modelName, overrides = null) {
  const key = String(modelName || '').trim();
  if (overrides && key && overrides[key]) {
    return { ...overrides[key], isCustom: true };
  }
  return getDefaultRate(key);
}

export function computeTokenCost(inputTokens, cacheReadTokens, outputTokens, rate) {
  const inp = Number.isFinite(inputTokens) && inputTokens > 0 ? inputTokens : 0;
  const cac = Number.isFinite(cacheReadTokens) && cacheReadTokens > 0 ? cacheReadTokens : 0;
  const out = Number.isFinite(outputTokens) && outputTokens > 0 ? outputTokens : 0;
  const r = rate || FALLBACK_RATE;

  const inputCostUsd = (inp / 1_000_000) * r.inputPer1M;
  const cacheCostUsd = (cac / 1_000_000) * r.cacheReadPer1M;
  const outputCostUsd = (out / 1_000_000) * r.outputPer1M;
  const costUsd = inputCostUsd + cacheCostUsd + outputCostUsd;
  const noCacheInputCostUsd = ((inp + cac) / 1_000_000) * r.inputPer1M;
  const savedUsd = Math.max(0, noCacheInputCostUsd - (inputCostUsd + cacheCostUsd));

  return {
    costUsd,
    savedUsd,
    inputCostUsd,
    cacheCostUsd,
    outputCostUsd,
  };
}
