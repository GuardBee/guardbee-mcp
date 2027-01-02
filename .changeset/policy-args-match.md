---
"@guardbee/mcp-security-proxy": minor
---

Security: `args` in a policy rule could be passed by with a line break, another letter case or a list (`drop table`, `["a@evil.example"]`). `deny`, `approve`, `mask` and `warn` now ignore letter case, match across line breaks and look at every item of a list. `allow` still needs the exact value, and such a wider match never weakens a later, stricter rule. The same applies to the agent hooks. Rules on `args` may now catch calls they missed before.
