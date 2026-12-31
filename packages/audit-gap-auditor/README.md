# @guardbee/mcp-audit-gap-auditor

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/audit-gap-auditor/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/audit-gap-auditor/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/audit-gap-auditor/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/audit-gap-auditor/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/audit-gap-auditor/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/audit-gap-auditor/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/audit-gap-auditor/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-audit-gap-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-audit-gap-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-audit-gap-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-audit-gap-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/audit-gap-auditor/LICENSE)

If an MCP server is misused, can you find out afterwards which tool ran, for whom, and what happened? This tool checks an MCP server's source code for missing tool logs, and for logs that record too much, such as full arguments with secrets in them. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/audit-gap-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=audit-gap-auditor)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=audit-gap-auditor)

## Install

**Claude Code**

```bash
claude mcp add guardbee-audit-gap-auditor -- npx -y @guardbee/mcp-audit-gap-auditor
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-audit-gap-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-audit-gap-auditor"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-audit-gap-auditor scan ./src
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Does the MCP server in ./src log its tool calls safely?

For this file:

```ts
const server = new McpServer({ name: "demo", version: "1.0.0" });
server.registerTool("lookup", {}, async (args) => {
  return find(args.id);
});
```

You get a report like this one:

```
🟠 [HIGH] MCP server registers tools but never logs tool invocations (missing-telemetry, MCP08:2025)
   File           : audit.ts:1:20
   Match          : McpServer(
   Recommendation : […] Log at least tool name, session/request id, and outcome (success/deny/error) for every CallTool — never the raw secret-bearing args. […]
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

**Too little is logged**

| Finding | Severity | Meaning |
|---|---|---|
| `mcp_server_without_tool_audit` | High | The server registers tools but never logs their use |
| `audit_log_without_correlation_id` | Medium | A log entry has no session or request ID, so events cannot be linked |
| `audit_disabled_in_code` | High | Auditing is switched off in the source |
| `tool_error_swallowed_silently` | Medium | A tool error is caught and dropped without a log entry |

**Too much is logged**

| Finding | Severity | Meaning |
|---|---|---|
| `raw_tool_args_logged` | Critical | The full tool arguments are logged, including any passwords or personal data |
| `raw_tool_result_logged` | High | The full tool result is logged |

These cover **OWASP MCP08:2025, Lack of Audit and Telemetry**. "Telemetry" there means your server's own logs; this package collects none.

## Use it in CI

```yaml
name: audit-gap-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-audit-gap-auditor scan ./src --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--max-files=<n>` | `5000` | Stop after this many files |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
audit-gap-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limits

- Logging checks only run in files that look like an MCP server, so other uses of `console.log` are left alone.
- Logging done in another file, such as shared middleware, is not seen.
- It matches patterns in the source and does not run your code. Review each finding before you act on it, and do not read a clean report as proof that the code is safe.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/audit-gap-auditor/LICENSE) © GuardBee
