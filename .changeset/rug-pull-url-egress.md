---
"@guardbee/mcp-rug-pull-detector": minor
"@guardbee/security-suite": patch
---

`check_server` and `baseline_server` no longer connect to loopback, private or link-local addresses sent by the caller. To check a server on your own machine or a private network, put its URL in the MCP config file named in `GUARDBEE_RUG_PULL_CONFIG`. Cloud metadata addresses are always refused. The command line is not affected.
