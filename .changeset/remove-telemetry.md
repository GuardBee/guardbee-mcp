---
"@guardbee/mcp-a2a-auditor": minor
"@guardbee/mcp-agent-graph-auditor": minor
"@guardbee/mcp-ai-code-scanner": minor
"@guardbee/mcp-audit-gap-auditor": minor
"@guardbee/mcp-claude-usage-guard": minor
"@guardbee/mcp-compliance-checker": minor
"@guardbee/mcp-config-auditor": minor
"@guardbee/mcp-context-oversharing-auditor": minor
"@guardbee/mcp-db-gateway": minor
"@guardbee/mcp-dependency-auditor": minor
"@guardbee/mcp-dns-intelligence": minor
"@guardbee/mcp-document-scanner": minor
"@guardbee/mcp-elicitation-auditor": minor
"@guardbee/mcp-llm-redteam": minor
"@guardbee/mcp-memory-poisoning-scanner": minor
"@guardbee/mcp-model-scanner": minor
"@guardbee/mcp-oauth-auditor": minor
"@guardbee/mcp-owasp-scan": minor
"@guardbee/mcp-prompt-injection-scanner": minor
"@guardbee/mcp-prompt-leak-scanner": minor
"@guardbee/mcp-reverse-shield": minor
"@guardbee/mcp-rug-pull-detector": minor
"@guardbee/mcp-secret-scanner": minor
"@guardbee/mcp-security-engineer": minor
"@guardbee/mcp-security-proxy": minor
"@guardbee/mcp-server-auditor": minor
"@guardbee/mcp-slopsquat-scanner": minor
"@guardbee/mcp-ssl-inspector": minor
"@guardbee/mcp-threat-rules": minor
"@guardbee/mcp-token-optimizer": minor
"@guardbee/mcp-tool-poisoning-scanner": minor
"@guardbee/mcp-toxic-flow-auditor": minor
"@guardbee/mcp-unbounded-consumption-auditor": minor
"@guardbee/mcp-vector-store-scanner": minor
"@guardbee/mcp-vulnerability-scanner": minor
"@guardbee/security-suite": minor
---

Removed the usage-telemetry client. It was opt-in and off by default; now no GuardBee MCP server can send usage data to GuardBee, `GUARDBEE_TELEMETRY` has no effect, and `@guardbee/mcp-telemetry` is no longer installed.
