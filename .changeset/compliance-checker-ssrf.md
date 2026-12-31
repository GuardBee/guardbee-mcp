---
"@guardbee/mcp-compliance-checker": minor
---

Security: `analyze_privacy_policy` no longer connects to loopback, private, link-local (cloud metadata), unspecified or reserved addresses (SSRF, CWE-918). The address you give, every redirect, and the privacy policy link found on the page are checked against the address the socket connects to, so DNS rebinding cannot slip a different one in. Pages over 5 MB are refused. To check an internal site, set `GUARDBEE_COMPLIANCE_ALLOW_PRIVATE=1`; link-local addresses stay refused. Thanks to [TianYu-0829](https://github.com/TianYu-0829) for the report (#441, #442).
