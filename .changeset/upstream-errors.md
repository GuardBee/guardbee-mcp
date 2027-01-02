---
"@guardbee/mcp-security-proxy": minor
---

Security: an upstream's error (its message and data) now gets the same injection scan and topic rules as a tool result, for tool calls, resources and prompts, and counts for the toxic-flow check. Before, an upstream could put instructions for the model in an error. Personal data and credentials are now also masked in an error's `data`, and in resource and prompt errors. A blocked tool error reaches the agent as a tool result with `isError: true`.
