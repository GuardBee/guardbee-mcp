---
"@guardbee/guard-core": minor
"@guardbee/mcp-security-proxy": minor
---

Phone numbers of other countries are now masked whole when written with `+` and the country code. Until now a US number became `+1 +90-***-***-**[TELEFON]` and most others were not masked. They become `[TELEFON]`, under the same `phone_tr` detector.
