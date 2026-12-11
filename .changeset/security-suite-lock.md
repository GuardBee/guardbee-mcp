---
"@guardbee/security-suite": minor
---

`guardbee lock` freezes a project's MCP servers in `guardbee-lock.json` and `guardbee lock verify` fails CI when one drifts from it. Both run the config auditor's new lock commands with the same options and exit codes, and the help lists them. The suite depends on the Sigstore packages, which the auditor loads only when `lock` checks a signature.
