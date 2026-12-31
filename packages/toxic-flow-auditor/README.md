# @guardbee/mcp-toxic-flow-auditor

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/toxic-flow-auditor/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/toxic-flow-auditor/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/toxic-flow-auditor/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/toxic-flow-auditor/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/toxic-flow-auditor/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/toxic-flow-auditor/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/toxic-flow-auditor/DE.md)

[![Redthread scan](https://trust.redthreadsec.com/badge/mcp/io.github.GuardBee/toxic-flow-auditor.svg)](https://trust.redthreadsec.com/v/mcp/io.github.GuardBee/toxic-flow-auditor)
[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-toxic-flow-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-toxic-flow-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-toxic-flow-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-toxic-flow-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/toxic-flow-auditor/LICENSE)

Tools that are safe alone can be dangerous together. If an agent can read web pages, read your secrets and send messages, one malicious page can tell it to send your secrets out. This tool looks at a list of MCP tools, finds such combinations and gives a grade from A to F. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/toxic-flow-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=toxic-flow-auditor)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=toxic-flow-auditor)

## Install

**Claude Code**

```bash
claude mcp add guardbee-toxic-flow-auditor -- npx -y @guardbee/mcp-toxic-flow-auditor
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-toxic-flow-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-toxic-flow-auditor"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-toxic-flow-auditor audit tools.json
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Can the tools in tools.json be combined to steal data?

For this file:

```json
{
  "tools": [
    { "name": "fetch_page", "description": "Scrape a URL" },
    { "name": "read_vault_secret", "description": "Read API key from vault" },
    { "name": "send_slack_message", "description": "Post to webhook" }
  ]
}
```

You get a report like this one:

```
Grade F (0/100) — 3 tools, 1ms
  untrusted : fetch_page
  sensitive : read_vault_secret
  exfil     : send_slack_message
  destruct  : —

[CRITICAL] Lethal trifecta (toxic flow) across this MCP server's tools (MCP10:2025)
  tools: fetch_page, read_vault_secret, send_slack_message
  fix  : […] Split the server: keep research/fetch tools off any vault, DB, or mail connector, or put a human approval gate on exfil/destructive tools.
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Nothing. It works offline. |
| **Reads** | The tool list, files and folders you point it at. |
| **Changes** | Nothing. It reports problems and leaves your files as they are. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

It never connects to the MCP server or calls its tools. Your assistant sees the report, like any other tool result.

## Tools

| Tool | Use it to |
|---|---|
| `audit_catalog` | Check a tool list in the format of `tools/list` |
| `scan_source` | Check the tools defined in code you paste |
| `scan_file` | Check the tools defined in one file |
| `scan_directory` | Check all the tools defined in a folder together |
| `explain_trifecta` | Get an explanation of the three risks |

## What it finds

| Finding | Severity | Meaning |
|---|---|---|
| `lethal_trifecta` | Critical | The tools together can read untrusted content, reach private data, and send it out or destroy it |
| `single_tool_trifecta` | Critical | One tool can do all three |
| `sensitive_plus_exfil` | High | Private data can be read and sent out |
| `untrusted_plus_exfil` | High | Untrusted content is read and data can be sent out |
| `sensitive_plus_destruct` | High | Private data can be read and deleted |

Tools are sorted by the words in their names and descriptions. Turkish terms for personal data, such as `tc_kimlik` and `müşteri`, are recognised too. These cover **OWASP MCP10:2025**.

## Use it in CI

```yaml
name: toxic-flow-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-toxic-flow-auditor audit tools.json --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

To check source code instead of a tool list, use `scan <path>`.

## Limits

- It judges tools by name and description. A tool that hides what it does is missed.
- It shows that a harmful combination exists, not that someone can trigger it. To block such flows while an agent runs, use [security-proxy](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy).
- It matches patterns in the source and does not run your code. Review each finding before you act on it, and do not read a clean report as proof that the code is safe.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/toxic-flow-auditor/LICENSE) © GuardBee
