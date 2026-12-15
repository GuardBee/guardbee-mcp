---
"@guardbee/mcp-config-auditor": patch
---

`--grades` no longer stops `discover` when the MCP Index cannot be downloaded: it warns and goes on without grades, so `--upload` still sends the inventory. `--min-grade` still exits 2 without the index, since it is a gate. The fleet install scripts pin 0.14.1.
