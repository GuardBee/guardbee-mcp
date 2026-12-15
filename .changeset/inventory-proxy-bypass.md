---
"@guardbee/mcp-config-auditor": minor
---

`discover` now always reports `proxy_bypass` (a server configured next to the GuardBee gateway instead of behind it), not only with `--include-content-audit`, and the inventory counts them in `summary.bypass`. A fleet inventory uploaded to the dashboard now shows the machines where agents reach MCP servers around the gateway.
