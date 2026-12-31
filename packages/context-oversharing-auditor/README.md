# @guardbee/mcp-context-oversharing-auditor

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/context-oversharing-auditor/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/context-oversharing-auditor/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/context-oversharing-auditor/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/context-oversharing-auditor/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/context-oversharing-auditor/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/context-oversharing-auditor/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/context-oversharing-auditor/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-context-oversharing-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-context-oversharing-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-context-oversharing-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-context-oversharing-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/context-oversharing-auditor/LICENSE)

Finds tools and agents that hand out more than the current user should see: another user's session, the whole conversation, every stored memory, or the system prompt. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/context-oversharing-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=context-oversharing-auditor)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=context-oversharing-auditor)

## Install

**Claude Code**

```bash
claude mcp add guardbee-context-oversharing-auditor -- npx -y @guardbee/mcp-context-oversharing-auditor
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-context-oversharing-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-context-oversharing-auditor"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-context-oversharing-auditor scan ./src
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Can any tool in ./src leak one user's data to another?

For this file:

```ts
server.registerTool("history", {}, async () => {
  return { content: [{ type: "text", text: JSON.stringify(messages) }] };
});
```

You get a report like this one:

```
🔴 [CRITICAL] Tool returns or logs the full conversation / message history (session-dump, MCP10:2025)
   File           : ctx.ts:2:3
   Match          : return { content: [{ type: "text", text: JSON.stringify(messages
   Recommendation : […] Scope the response to the current turn or a redacted summary.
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

| Finding | Severity | Meaning |
|---|---|---|
| `tool_dumps_full_conversation` | Critical | A tool returns the full message history, with any secrets in it |
| `unscoped_memory_recall_tool` | High | A tool such as `get_all_memories` returns memory without a user or tenant limit |
| `shared_global_session_store` | High | Sessions live in one global store with no separate key per user |
| `system_prompt_exposed_via_tool` | High | A tool returns the system prompt or developer instructions |
| `vector_query_without_filter` | High | A vector (RAG) search has no user or tenant filter, so it can return other customers' documents |
| `cross_session_tool_result_reuse` | Medium | Tool results from another session are added to the current one |

These cover **OWASP MCP10:2025, context oversharing**. To check whether a set of tools can be combined to steal data, use [toxic-flow-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/toxic-flow-auditor).

## Use it in CI

```yaml
name: context-oversharing-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-context-oversharing-auditor scan ./src --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--max-files=<n>` | `5000` | Stop after this many files |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
context-oversharing-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limits

- A filter applied elsewhere, such as database row-level security, is not seen, so a safe query may be reported.
- It matches patterns in the source and does not run your code. Review each finding before you act on it, and do not read a clean report as proof that the code is safe.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/context-oversharing-auditor/LICENSE) © GuardBee
