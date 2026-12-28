---
"@guardbee/mcp-rug-pull-detector": minor
"@guardbee/security-suite": patch
---

Security fix: the MCP tools `check_server` and `baseline_server` started any command the caller sent. They now start only a local server that is in the MCP config file you name in `GUARDBEE_RUG_PULL_CONFIG`, with the `env` and `cwd` from that file. Without the setting, they check remote servers only.

If your assistant checks local servers with these tools, add the setting. The command line works as before.
