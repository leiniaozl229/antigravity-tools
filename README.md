# Antigravity Tools — My Context Monitor

A lightweight, **100% local-only**, zero-dependency Antigravity App Sidecar plugin for monitoring context window usage, token breakdown, cache hit rate, output speed, historical token statistics, estimated API billing, and model quotas in real time.

## Features

- **Context Window Breakdown**: Uses exact tokenizer prompt counts (`inputTokens + cacheReadTokens`) with proportionally calibrated category & step breakdown bars.
- **Latest Turn & Session Totals**: Cache hit rate, uncached input, output/thinking tokens, latency (TTFT / Stream), output speed (`tok/s`), and estimated API cost.
- **Token Statistics & Heatmap**: 53-week daily/weekly activity heatmap, global cache hit rate, streaks, and per-model & tier filtering by day or week.
- **API Cost & Savings Estimator**: Per-model API cost and prompt cache savings calculation with editable custom rates saved locally.
- **Model Quotas**: Official grouped `Weekly` and `5h` quota rings with reset countdowns.
- **ZH / EN i18n**: Instant language switcher with unified `K / M / B` units and dark/light theme support.

## Security & Privacy Guarantees

- **Zero external npm dependencies**: Pure Node.js built-ins only.
- **Zero outbound network traffic**: Strictly validates that the Antigravity Language Server address is a loopback address (`127.0.0.1`, `localhost`, `::1`).
- **No CDP / host patching**: Uses Antigravity's native Sidecar SDK (`AUX_PANE` and `SIDEBAR`) only.
- **No telemetry, no auto-update**: Everything runs locally from this repository.

## Project Structure

```text
antigravity-tools/
├── plugin.json                         # Antigravity plugin manifest
├── assets/logo.svg                     # Plugin icon
├── scripts/link-plugin.sh              # Symlink plugin into ~/.gemini/config/plugins/
└── sidecars/context_monitor/
    ├── sidecar.json                    # Sidecar UI & lifecycle config
    ├── main.mjs                        # Sidecar SDK & standalone server entrypoint
    ├── telemetry.mjs                   # Loopback-only Connect-RPC client & live aggregator
    ├── stats.mjs                       # Historical stats, deduplication & heatmap aggregator
    ├── pricing.mjs                     # Reference API pricing & local override persistence
    └── ui.mjs                          # Self-contained HTML/CSS/JS Monitor UI
```

## Install / Link Locally

```bash
git clone https://github.com/leiniaozl229/antigravity-tools.git
cd antigravity-tools
chmod +x scripts/link-plugin.sh
./scripts/link-plugin.sh
```

Then open **Customizations → Installed** in Antigravity App and toggle **My Context Monitor** on.

## Local Standalone Debugging

```bash
node sidecars/context_monitor/main.mjs --standalone-port=3737
```
