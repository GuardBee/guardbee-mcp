---
"@guardbee/mcp-agent-graph-auditor": patch
"@guardbee/mcp-a2a-auditor": patch
"@guardbee/mcp-prompt-leak-scanner": patch
"@guardbee/mcp-slopsquat-scanner": patch
---

Scanning takes linear time on any file. Before, a file with one long word (agent-graph, A2A) or a long `a.a.a…` run (prompt-leak e-mail pattern) made a pattern retry from every position inside it: a 1 MB file could hold a scan or a CI job for over an hour. Matches are unchanged.

slopsquat-scanner encodes every `/` of a scoped name in the registry URL, not only the first, so a name such as `@a/b/../-/x` stays one path segment.
