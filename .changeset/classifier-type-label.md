---
"@guardbee/mcp-security-proxy": patch
---

The classifier no longer scores the `type` label of MCP content blocks together with a tool's text. The label shifted the score and caused a few false alarms.
