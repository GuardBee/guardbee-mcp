---
"@guardbee/guard-core": minor
"@guardbee/mcp-server-auditor": minor
"@guardbee/mcp-tool-poisoning-scanner": minor
"@guardbee/mcp-oauth-auditor": minor
"@guardbee/mcp-secret-scanner": minor
---

Far fewer false critical and high findings, after checking the results of published MCP servers by hand.

- Process execution is critical only when the input picks the program or reaches a shell. A fixed program is medium.
- Code quoted in a string or a comment, arguments of a command line, `sql` tagged templates, placeholders, page sizes, values checked against a fixed list and URLs with a fixed host are not reported.
- In a JavaScript module without any tool, `params.x` reaching a sink is medium.
- Tool descriptions: ordinary "IMPORTANT:" notes, units such as ΔE, long ids, slash lists and advice about the answer are not taken for hidden instructions. `readOnlyHint` contradicts only what the tool says it does itself.
- An opened URL is reported only near an authorization flow and when its address is not written in the code.
- Example passwords on unreachable hosts and tokens made of words are not taken for leaks.
