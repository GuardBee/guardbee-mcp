---
"@guardbee/mcp-security-proxy": minor
---

Content safety for MCP tool results. Add `results` to `contentSafety.apply` and the safety model judges each tool result. An unsafe result is replaced by `Tool result blocked: …`; a result in a `warn` category gets a warning line in front. The check is off by default, since it adds one model call per tool call. CEF exports now carry the safety verdict in `flexString2`.
