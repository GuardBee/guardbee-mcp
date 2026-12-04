---
"@guardbee/guard-core": minor
"@guardbee/mcp-security-proxy": patch
"@guardbee/mcp-secret-scanner": patch
---

PII masking now also masks a random-looking value assigned to a secret-sounding name — `AWS_SECRET_ACCESS_KEY=…`, `"webhookSecret": "…"`, `API_SECRET: …` — the keys in no provider format that the regexes never saw. Before, the proxy passed an AWS secret access key in a `.env` file it read through to the model, while the secret scanner reported it. The check is the secret scanner's entropy rule, now in guard-core (`findHighEntropy`, `looksRandom`, `shannonEntropy`), as the detector `assigned_secret` (on by default, in the `ALL` and `SECRETS` presets). Provider formats such as JWTs keep their own label, and base64/hex that decodes to text keeps its encoding. pii-bench: same F1 and false-alarm rate.
