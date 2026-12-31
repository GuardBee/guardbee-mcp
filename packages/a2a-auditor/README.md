# @guardbee/mcp-a2a-auditor

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/a2a-auditor/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/a2a-auditor/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/a2a-auditor/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/a2a-auditor/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/a2a-auditor/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/a2a-auditor/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/a2a-auditor/DE.md)

[![Listed on AgentHub](https://myagenthub.cn/badge/io.github.4hmetuyar/a2a-auditor)](https://myagenthub.cn/p/io.github.4hmetuyar/a2a-auditor)
[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-a2a-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-a2a-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-a2a-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-a2a-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/a2a-auditor/LICENSE)

Agent2Agent (A2A) lets AI agents call each other over the network. This tool checks the source code of an A2A agent, in TypeScript or Python, for three mistakes that leave it open: no authentication, webhook addresses that are fetched without a check, and secrets in the public Agent Card. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/a2a-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=a2a-auditor)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=a2a-auditor)

## Install

**Claude Code**

```bash
claude mcp add guardbee-a2a-auditor -- npx -y @guardbee/mcp-a2a-auditor
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-a2a-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-a2a-auditor"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-a2a-auditor scan ./src
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Check the A2A agent in ./src for security problems.

For this file:

```ts
async function notify(pushConfig, task) {
  await fetch(pushConfig.url, { method: "POST", body: JSON.stringify(task) });
}
```

You get a report like this one:

```
🔴 [CRITICAL] Push-notification webhook URL fetched directly from client-supplied config (webhook-ssrf)
   File           : a2a.ts:2:9
   Match          : fetch(pushConfig.url
   Recommendation : […] Validate the host against an allowlist before fetching it.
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

**Webhooks**

| Finding | Severity | Meaning |
|---|---|---|
| `webhook_url_direct_fetch_no_allowlist` | Critical | The agent calls a webhook address supplied by the client without checking the host. A caller can point it at your internal network (SSRF) |
| `webhook_url_indirect_fetch_no_allowlist` | Critical | The same, when the address goes through a variable first |

**Authentication**

| Finding | Severity | Meaning |
|---|---|---|
| `no_authentication_user_builder` | Critical | The request handler uses `UserBuilder.noAuthentication`, so anyone can call the agent |
| `empty_agent_card_security` | High | The Agent Card declares an empty list of security schemes |
| `python_agent_card_no_auth` | High | A Python `AgentCard(...)` leaves out its security arguments. The SDK accepts that silently and the agent requires no login |

**Secrets**

| Finding | Severity | Meaning |
|---|---|---|
| `agent_card_credential_in_metadata` | High | The Agent Card contains a literal key or token. The card is public, so the secret is too |

These checks come from the official A2A SDKs and their sample code, where the same shapes appear. Code copied from the samples is the usual cause.

## Use it in CI

```yaml
name: a2a-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-a2a-auditor scan ./src --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--max-files=<n>` | `5000` | Stop after this many files |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
a2a-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limits

- It recognises the naming used by the SDKs, such as `pushConfig.url` and `AgentCard`. Renamed equivalents are missed.
- It follows a webhook address through a nearby variable, not through helper functions.
- It matches patterns in the source and does not run your code. Review each finding before you act on it, and do not read a clean report as proof that the code is safe.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/a2a-auditor/LICENSE) © GuardBee
