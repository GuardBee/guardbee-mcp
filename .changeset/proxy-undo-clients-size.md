---
"@guardbee/mcp-security-proxy": minor
"@guardbee/guard-core": minor
---

`init --undo` moves the servers back into the app's config and keeps what changed since. `init` now also handles VS Code, Windsurf, Gemini CLI, Copilot CLI, Kiro, Amazon Q, LM Studio, Cline and Roo Code; tools turned off for a server stay off, and a server that only the editor can start stays where it is. New `interceptors.resultSize` cuts or withholds tool results over a length you set (off by default).
