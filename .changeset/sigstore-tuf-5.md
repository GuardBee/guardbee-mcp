---
"@guardbee/guard-core": patch
"@guardbee/mcp-config-auditor": patch
"@guardbee/mcp-security-proxy": patch
"@guardbee/security-suite": patch
---

Update the Sigstore client (`@sigstore/tuf` 5). It installs fewer packages and no longer brings in versions of `glob` and `minimatch` with known vulnerabilities.
