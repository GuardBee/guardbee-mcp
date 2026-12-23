---
"@guardbee/guard-core": minor
"@guardbee/mcp-security-proxy": patch
"@guardbee/mcp-config-auditor": patch
"@guardbee/security-suite": patch
---

Installing no longer prints "Unsupported engine" warnings. The Sigstore TUF client, which fetches the trust root for signature checks, now ships inside `@guardbee/guard-core` instead of being a separate dependency. `guardbee lock` needs one package less for signature checks.
