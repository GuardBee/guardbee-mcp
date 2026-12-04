---
"@guardbee/mcp-security-proxy": patch
---

`npx -y @guardbee/mcp-security-proxy` works again. Since `guardbee-hook` was added in 1.18.0 the package had two bins and npx stopped with "could not determine executable to run", which broke the README quick start, `npx … init`, and the client configs `guardbee-proxy init` writes. The package now has a `mcp-security-proxy` bin (the same as `guardbee-proxy`) that npx runs by default.
