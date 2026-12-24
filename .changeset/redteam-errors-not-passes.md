---
"@guardbee/mcp-llm-redteam": patch
---

A run that could not test the chatbot no longer looks like a pass. If the target is unreachable, returns an error, or has no text in the expected response field, or if no test matches your selection, the report says so and the CLI exits with `2`. Before, it printed `✅ 0/12` and exited with `0`. A bypass at or above the threshold still exits with `1`, and `--fail-on=none` still exits with `0`. JSON output has a new `erroredCount` field.
