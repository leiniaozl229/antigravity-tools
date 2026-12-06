#!/usr/bin/env node
/**
 * Entrypoint for My Context Monitor Sidecar.
 *
 * Supports:
 * 1. Antigravity App Sidecar mode (auto-detected via ANTIGRAVITY_SIDECAR_WEB_PORT)
 * 2. Local standalone loopback mode (`--standalone-port=<port>`) for quick testing
 */

import http from 'node:http';
import { getTelemetrySnapshot } from './telemetry.mjs';
import { getTokenStats, invalidateStatsCache } from './stats.mjs';
import { loadPricingOverrides, savePricingOverrides } from './pricing.mjs';
import { renderMonitorHtml } from './ui.mjs';

function parseStandalonePort(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--standalone-port' && i + 1 < argv.length) {
      return Number(argv[i + 1]);
    }
    if (arg.startsWith('--standalone-port=')) {
      return Number(arg.slice('--standalone-port='.length));
    }
  }
  return null;
}

async function startSidecarMode() {
  const { SidecarApp, Response } = await import('sidecar_sdk');
  const app = new SidecarApp();

  app.page('/', () => new Response(renderMonitorHtml('aux'), {
    contentType: 'text/html; charset=utf-8',
    status: 200,
  }));

  app.page('/full', () => new Response(renderMonitorHtml('full'), {
    contentType: 'text/html; charset=utf-8',
    status: 200,
  }));

  app.api('/api/health', () => ({
    ok: true,
    version: '0.1.0',
    mode: 'sidecar',
  }), 'GET');

  app.api('/api/snapshot', async (data) => {
    const rawId = Array.isArray(data?.cascadeId) ? data.cascadeId[0] : data?.cascadeId;
    const cascadeId = typeof rawId === 'string' ? rawId.trim() : '';
    const snap = await getTelemetrySnapshot(cascadeId);
    return new Response(JSON.stringify(snap), {
      contentType: 'application/json; charset=utf-8',
      status: 200,
    });
  }, 'GET');

  app.api('/api/stats', async (data) => {
    const rawForce = Array.isArray(data?.force) ? data.force[0] : data?.force;
    const force = rawForce === '1' || rawForce === 'true';
    const stats = await getTokenStats(force);
    return new Response(JSON.stringify(stats), {
      contentType: 'application/json; charset=utf-8',
      status: 200,
    });
  }, 'GET');

  app.api('/api/pricing', () => new Response(
    JSON.stringify({ ok: true, overrides: loadPricingOverrides() }),
    { contentType: 'application/json; charset=utf-8', status: 200 },
  ), 'GET');

  app.api('/api/pricing', (data) => {
    try {
      const next = data && typeof data === 'object' && data.reset
        ? savePricingOverrides({})
        : savePricingOverrides(data?.overrides || {});
      invalidateStatsCache();
      return new Response(
        JSON.stringify({ ok: true, overrides: next }),
        { contentType: 'application/json; charset=utf-8', status: 200 },
      );
    } catch (err) {
      return new Response(
        JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }),
        { contentType: 'application/json; charset=utf-8', status: 400 },
      );
    }
  }, 'POST');

  const shutdown = async () => {
    try { await app.close(); } catch { /* ignore */ }
    process.exit(0);
  };
  process.once('SIGINT', () => { void shutdown(); });
  process.once('SIGTERM', () => { void shutdown(); });

  await app.run();
}

function startStandaloneMode(port) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');

    if (url.pathname === '/' || url.pathname === '/full') {
      const html = renderMonitorHtml(url.pathname === '/full' ? 'full' : 'aux');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }

    if (url.pathname === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, version: '0.1.0', mode: 'standalone' }));
      return;
    }

    if (url.pathname === '/api/snapshot') {
      const cascadeId = url.searchParams.get('cascadeId') || '';
      const snap = await getTelemetrySnapshot(cascadeId);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(snap));
      return;
    }

    if (url.pathname === '/api/stats') {
      const force = url.searchParams.get('force') === '1' || url.searchParams.get('force') === 'true';
      const stats = await getTokenStats(force);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(stats));
      return;
    }

    if (url.pathname === '/api/pricing') {
      if (req.method === 'POST') {
        const chunks = [];
        for await (const ch of req) chunks.push(ch);
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          const next = body?.reset ? savePricingOverrides({}) : savePricingOverrides(body?.overrides || {});
          invalidateStatsCache();
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true, overrides: next }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
        }
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, overrides: loadPricingOverrides() }));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  });

  server.listen(port, '127.0.0.1', () => {
    const addr = server.address();
    const boundPort = typeof addr === 'object' && addr ? addr.port : port;
    process.stdout.write(`[my-context-monitor] listening on http://127.0.0.1:${boundPort}\n`);
  });
}

async function main() {
  const standalonePort = parseStandalonePort(process.argv.slice(2));
  if (standalonePort !== null && Number.isInteger(standalonePort) && standalonePort >= 0) {
    startStandaloneMode(standalonePort);
    return;
  }

  if (process.env.ANTIGRAVITY_SIDECAR_WEB_PORT) {
    await startSidecarMode();
    return;
  }

  process.stderr.write(
    '[my-context-monitor] Missing ANTIGRAVITY_SIDECAR_WEB_PORT.\n' +
    'Run inside Antigravity App, or pass --standalone-port=<port> for local testing.\n',
  );
  process.exit(1);
}

main().catch((err) => {
  process.stderr.write(`[my-context-monitor] fatal: ${err?.message || err}\n`);
  process.exit(1);
});
