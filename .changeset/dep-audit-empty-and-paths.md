---
"@guardbee/mcp-dependency-auditor": minor
---

A folder without dependencies no longer fails the run: the CLI exits with 0 and says that nothing was checked. A missing folder, or a manifest that is there but cannot be read, still exits with 2. SARIF findings from a subfolder now point at the right file (`packages/api/package.json` instead of `package.json`).
