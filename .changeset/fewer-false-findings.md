---
"@guardbee/mcp-server-auditor": minor
"@guardbee/mcp-secret-scanner": minor
---

Far fewer false findings, checked against 300 published MCP servers.

- `mcp-server-auditor`: passing the environment to a child process, `.exec()` on a regular expression, methods named `eval`, and words such as "selector" or "Deleted" are no longer reported. Python rules only run on Python files. A fixed Python command with tool input as an argument is now high, not critical. New: `JSON.stringify(process.env, null, 2)` and `child_process.exec` as TypeScript compiles it are found.
- `mcp-secret-scanner`: example addresses such as `postgres://user:pass@host`, a private key header with no key after it, and the token from GitHub's documentation are ignored. Expired JWTs, Supabase `anon` keys and Firebase web keys are now low.

If you use a baseline or `--fail-on`, some findings will disappear or become lower.
