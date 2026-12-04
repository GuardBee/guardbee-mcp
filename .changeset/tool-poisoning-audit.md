---
"@guardbee/mcp-tool-poisoning-scanner": minor
---

`guardbee-tool-poisoning-scanner audit <tools.json>` checks a `tools/list` dump — a tools array, `{ "tools": [...] }` or a JSON-RPC response — for poisoned descriptions and schemas, with text, JSON or SARIF output and `--fail-on`. Until now the CLI only read server source code, so a poisoned catalog captured from a running server passed as clean.
