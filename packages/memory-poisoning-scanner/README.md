# @guardbee/mcp-memory-poisoning-scanner

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/memory-poisoning-scanner/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/memory-poisoning-scanner/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/memory-poisoning-scanner/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/memory-poisoning-scanner/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/memory-poisoning-scanner/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/memory-poisoning-scanner/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/memory-poisoning-scanner/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-memory-poisoning-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-memory-poisoning-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-memory-poisoning-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-memory-poisoning-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/memory-poisoning-scanner/LICENSE)

If an agent saves what a stranger writes into its long-term memory, that text can come back in a later conversation as something the agent believes. This tool finds the code that makes this possible: unchecked input going into memory, and memory going back to the model as a trusted instruction. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/memory-poisoning-scanner?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=memory-poisoning-scanner)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=memory-poisoning-scanner)

## Install

**Claude Code**

```bash
claude mcp add guardbee-memory-poisoning-scanner -- npx -y @guardbee/mcp-memory-poisoning-scanner
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-memory-poisoning-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-memory-poisoning-scanner"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-memory-poisoning-scanner scan ./src
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Can someone poison my agent's long-term memory? The code is in ./src.

For this file:

```ts
app.post("/chat", async (req, res) => {
  await archival_memory_insert(req.body.message);
});
```

You get a report like this one:

```
🔴 [CRITICAL] Raw input written to MemGPT-style archival memory (memory-write)
   File           : memory.ts:2:9
   Match          : archival_memory_insert(req.body
   Recommendation : […] lets one session plant an instruction that surfaces as "fact" in someone else's conversation later.
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Nothing. It works offline. |
| **Reads** | The text, files and folders you point it at, plus `guardbee.yml` when you use the CLI. It skips `node_modules`, `.git`, build output, binary files and files over 1 MB. |
| **Changes** | Nothing. It reports problems and leaves your files as they are. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

Your assistant sees the report, including the short code excerpts in it, so those reach the model you use, like any other tool result.

## Tools

| Tool | Use it to |
|---|---|
| `scan_text` | Check a piece of code you paste |
| `scan_file` | Check one file |
| `scan_directory` | Check a folder and everything in it |
| `list_patterns` | See every check it knows |

## What it finds

**Writing to memory**

| Finding | Severity | Meaning |
|---|---|---|
| `archival_memory_insert_raw_input` | Critical | Raw input is saved in archival memory, which later sessions search |
| `core_memory_write_raw_input` | Critical | Raw input is saved in core memory, which is part of every prompt |
| `vector_store_add_raw_input` | High | Raw input is added to a vector store |
| `generic_named_memory_write_raw_input` | Medium | Raw input is saved in something named like long-term memory or a knowledge base |

**Reading from memory**

| Finding | Severity | Meaning |
|---|---|---|
| `archival_memory_feeds_trusted_role` | Critical | An archival memory result is used in a system or assistant message |
| `vector_retrieval_feeds_trusted_role` | High | A vector search result is used in a system or assistant message |
| `memory_retrieval_feeds_prompt_template` | High | A memory result is inserted straight into a prompt template |

Normal chat history, such as adding a user message to the current conversation, is not reported.

## Use it in CI

```yaml
name: memory-poisoning-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-memory-poisoning-scanner scan ./src --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--max-files=<n>` | `5000` | Stop after this many files |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
memory-poisoning-scanner:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limits

- It reports each risky write and read separately and does not prove that one leads to the other.
- It recognises MemGPT names, common vector store calls and names containing "memory" or "knowledge base". Other names are missed.
- It checks code, not the contents of an existing memory store. To scan stored text, use [prompt-injection-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/prompt-injection-scanner).
- It matches patterns in the source and does not run your code. Review each finding before you act on it, and do not read a clean report as proof that the code is safe.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/memory-poisoning-scanner/LICENSE) © GuardBee
