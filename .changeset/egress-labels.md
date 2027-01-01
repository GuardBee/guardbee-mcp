---
"@guardbee/mcp-security-proxy": minor
---

Security: the toxic-flow check now counts tools that contact an address the caller chooses (`fetch`, `open_url`, any tool with a URL parameter) and tools that write where others read (`create_issue`, `add_issue_comment`, `create_event`) as `egress`. With `taint.mode: strict`, such a call is now blocked once the session has read both untrusted content and sensitive data. To block only calls that carry data the session saw, set `taint.basis: data`; to exempt one tool, relabel it, e.g. `labels: { web__fetch: [untrusted] }`.
