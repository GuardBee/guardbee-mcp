---
"@guardbee/mcp-rug-pull-detector": minor
---

`connectAndList` reads `prompts/list` and `resources/templates/list` next to `tools/list`, and `resources/list` when called with `{ resources: true }`. A server that does not advertise a capability, or answers method not found, yields an empty list. `connectAndListTools` is unchanged.
