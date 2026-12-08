---
"@guardbee/guard-core": minor
"@guardbee/mcp-security-proxy": minor
---

Content safety for the LLM gateway (#232). A new optional `contentSafety` config has a safety model you run judge prompts and answers for hate, harassment, sexual content, violence, self-harm, crime and weapons instructions. Llama Guard 3/4 works through its own answer format; any instruction model works with `format: json`. A prompt in a `block` category is refused with `403 guardbee_unsafe_content` before the provider is called. A streamed answer is checked one window at a time before the client sees it; from the first unsafe window on, the client gets a notice and none of the rest. Each category has its own action (`block`, `warn` or `off`), and a failed check goes open or closed. Audit events carry `ruleId: safety:<category>` and a `safety` field, never the text. In guard-core, `Judge.classifySafety()` and `SAFETY_CATEGORIES` are new.
