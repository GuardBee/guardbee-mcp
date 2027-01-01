---
"@guardbee/mcp-config-auditor": patch
---

A directory scan now reads `.mcp.json`, the project config of Claude Code. It was skipped, so its findings were missing. Files that are not MCP configs no longer count toward `--max-files`: in a repository with more than 5,000 files the scan could stop before it reached a config and report nothing.
