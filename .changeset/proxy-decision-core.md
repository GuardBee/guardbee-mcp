---
"@guardbee/mcp-security-proxy": patch
---

The checks a tool call goes through before it reaches its server now live in one side-effect-free decision core, `gateway/decide.ts`, which the gateway and the hook engine drive and the policy simulator will replay. It writes no log, asks nobody and calls no model: the classifier score, the judge verdict, the anomaly and quota counters, approvals and the session's taint come in as readings, and the decision says what happens, at which stage, under which rule, why and how the result is masked. The classifier and judge calls are split from their verdict logic, a policy rule is matched in one function, and the hash chain is checked one line at a time. Behavior does not change: the gateway's audit events, approvals and blocks are the same as before, and characterization tests recorded before the refactor lock them.
