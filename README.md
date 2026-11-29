# Antigravity Tools — My Context Monitor

A lightweight, **100% local-only**, zero-dependency Antigravity App Sidecar plugin for monitoring context window usage, token breakdown, cache hit rate, and model quotas in real time.

## Security & Privacy Guarantees

- **Zero external npm dependencies**: Pure Node.js built-ins only.
- **Zero outbound network traffic**: Strictly validates that the Antigravity Language Server address is a loopback address (`127.0.0.1`, `localhost`, `::1`).
- **No CDP / host patching**: Uses Antigravity's native Sidecar SDK (`AUX_PANE` and `SIDEBAR`) only.
- **No telemetry, no auto-update**: Everything runs locally from this repository.

## Project Structure

```text
/Users/zhanglei/antigravity-tools/
├── plugin.json                         # Antigravity plugin manifest
├── assets/logo.svg                     # Plugin icon
├── scripts/link-plugin.sh              # Symlink plugin into ~/.gemini/config/plugins/
└── sidecars/context_monitor/
    ├── sidecar.json                    # Sidecar UI & lifecycle config
    ├── main.mjs                        # Sidecar SDK & standalone server entrypoint
    ├── telemetry.mjs                   # Loopback-only Connect-RPC client & aggregator
    └── ui.mjs                          # Self-contained HTML/CSS/JS Monitor UI
```

## Install / Link Locally

```bash
chmod +x scripts/link-plugin.sh
./scripts/link-plugin.sh
```

Then open **Customizations → Installed** in Antigravity App and toggle **My Context Monitor** on.

## Local Standalone Debugging

```bash
node sidecars/context_monitor/main.mjs --standalone-port=3737
```
