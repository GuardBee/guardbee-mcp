# @guardbee/mcp-owasp-scan

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/owasp-scan/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/owasp-scan/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/owasp-scan/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/owasp-scan/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/owasp-scan/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/owasp-scan/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/owasp-scan/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-owasp-scan.svg)](https://www.npmjs.com/package/@guardbee/mcp-owasp-scan)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-owasp-scan.svg)](https://www.npmjs.com/package/@guardbee/mcp-owasp-scan)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/owasp-scan/LICENSE)

Checks an MCP server against the [OWASP MCP Top 10](https://owasp.org/www-project-mcp-top-10/), the list of the most common MCP security risks, and gives it a grade from A to F. It runs several GuardBee scanners in one go. You can check source code, a running server, or every MCP server installed on your computer. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/owasp-scan?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=owasp-scan)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=owasp-scan)

## Install

**Claude Code**

```bash
claude mcp add guardbee-owasp-scan -- npx -y @guardbee/mcp-owasp-scan
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-owasp-scan": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-owasp-scan"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-owasp-scan scan ./src
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Check the MCP server in ./src against the OWASP MCP Top 10.

You get a report like this one:

```
Grade D (25/100) — 3 finding(s), 23ms
  languages: typescript 2 file(s), 1 tool(s)
  notRun: MCP04:2025, MCP06:2025

MCP05:2025 Command / code injection via tools: 1
  [critical] Tool handler passes raw tool input to a shell/process exec call — srv/server.ts:2

MCP07:2025 Auth / OAuth misconfiguration: 2
  [critical] Incoming Authorization header forwarded unchanged to a downstream request — srv/oauth.ts:2
  [high] redirect_uri validated with startsWith/includes instead of exact match — srv/oauth.ts:3
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Nothing for `scan` and `catalog`. `live` and `installed` connect to the MCP servers they check. `--with-supply-chain` sends package names to `api.osv.dev`, `registry.npmjs.org` and `pypi.org`, among others. |
| **Reads** | The code you point it at. `installed` and `--discover-shadow` also read the MCP configs of the AI apps on this computer. |
| **Changes** | Nothing, except that `installed` saves tool definitions in `~/.guardbee/tool-pins` so it can notice changes. `--no-pin` turns that off. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

`installed` uses the addresses and headers in your configs to contact remote servers. It starts local servers only with `--run-stdio`, because starting a server runs its code. `live --stdio` starts the command you give it. Values of variables and headers are never saved.

## Tools

| Tool | Use it to |
|---|---|
| `owasp_scan_path` | Check source code |
| `owasp_scan_live` | Check a running server's tools |
| `owasp_scan_catalog` | Check a saved tool list |
| `list_owasp_coverage` | See which risks are checked, and by what |

## What it checks

| ID | Risk | Checked by |
|---|---|---|
| MCP01 | Exposed secrets | secret-scanner, mcp-server-auditor |
| MCP02 | Tools with too much power | mcp-server-auditor |
| MCP03 | Poisoned tool descriptions | tool-poisoning-scanner |
| MCP04 | Vulnerable or fake packages (`--with-supply-chain`) | dependency-auditor, slopsquat-scanner |
| MCP05 | Command and code injection | mcp-server-auditor |
| MCP06 | Prompt injection in documents (`--with-content`) | prompt-injection-scanner |
| MCP07 | Login and token mistakes | oauth-auditor |
| MCP08 | Missing audit logs | audit-gap-auditor |
| MCP09 | Unapproved servers (`--discover-shadow`) | mcp-config-auditor |
| MCP10 | Dangerous tool combinations and oversharing | toxic-flow-auditor, context-oversharing-auditor |

The three checks with an option are off by default and appear under `notRun`.

| Grade | When |
|---|---|
| A | Nothing found |
| B | Only medium or low findings |
| C | A high finding |
| D | A critical finding |
| F | One agent can read untrusted content, reach private data and send it out |

## Other ways to run it

```bash
# A running server, by address or command
npx @guardbee/mcp-owasp-scan live --url=https://mcp.example.com/mcp
npx @guardbee/mcp-owasp-scan live --stdio=node --arg=dist/server.js

# A saved tools/list answer
npx @guardbee/mcp-owasp-scan catalog tools.json

# Every MCP server set up in Claude, Cursor, VS Code, Codex, Gemini CLI and others
npx @guardbee/mcp-owasp-scan installed
```

`installed` also looks at your servers together: harmless servers can be dangerous side by side (`cross_server_lethal_trifecta`), or offer tools with the same or similar names (`cross_server_tool_shadow`, `confusable_tool_name`). A tool that changed since the last run is reported as `tool_definition_drift`. To accept the change, delete that server's file in `~/.guardbee/tool-pins`.

## Use it in CI

```yaml
name: owasp-scan
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-owasp-scan scan . --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--max-files=<n>` | `5000` | Stop after this many files |
| `--with-supply-chain` | off | Also check packages. Uses the network |
| `--with-content` | off | Also check documents for prompt injection |
| `--discover-shadow` | off | Also list the MCP servers on this computer |
| `--allowlist=<file>` | none | Approved servers; others are reported |
| `--run-stdio` | off | With `installed`: also start local servers |
| `--timeout=<ms>` | `15000` | How long to wait for each server |
| `--pin-dir=<dir>` | `~/.guardbee/tool-pins` | With `installed`: where tool definitions are saved |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

## Limits

- TypeScript, JavaScript, Python, Go and Rust servers are read in full. Other languages get only general checks. The report says which applied.
- `live`, `catalog` and `installed` see only tool names, descriptions and schemas, not the code behind them.
- It matches patterns in the source and does not run your code. Review each finding before you act on it, and do not read a clean report as proof that the code is safe.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/owasp-scan/LICENSE) © GuardBee
