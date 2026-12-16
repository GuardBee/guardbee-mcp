---
"@guardbee/mcp-security-proxy": patch
---

Faster tool results with personal data: the session's data fingerprints now take the values the masker already found instead of running every PII detector over the result a second time, and each text shingle is hashed once instead of twice. On the gateway benchmark's 4 KB masked result, gateway CPU per call drops from 3.0 to 2.2 ms and one process serves about 490 calls/s instead of 340. What is detected, masked and fingerprinted is unchanged.
