# @guardbee/mcp-prompt-leak-scanner

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/prompt-leak-scanner/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/prompt-leak-scanner/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/prompt-leak-scanner/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/prompt-leak-scanner/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/prompt-leak-scanner/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/prompt-leak-scanner/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/prompt-leak-scanner/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-prompt-leak-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-prompt-leak-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-prompt-leak-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-prompt-leak-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/prompt-leak-scanner/LICENSE)

Stops passwords, API keys and personal data from reaching an AI provider by accident. Use it to check saved prompts, or run it as a small proxy between your app and the AI service that logs, masks or blocks such data as it is sent. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/prompt-leak-scanner?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=prompt-leak-scanner)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=prompt-leak-scanner)

## Install

**Claude Code**

```bash
claude mcp add guardbee-prompt-leak-scanner -- npx -y @guardbee/mcp-prompt-leak-scanner
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-prompt-leak-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-prompt-leak-scanner"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-prompt-leak-scanner scan ./prompts
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Do the sample requests in ./prompts contain personal data or keys?

For this file:

```json
{"messages":[{"role":"user","content":"Customer jane@example.com paid with card 4111 1111 1111 1111"}]}
```

You get a report like this one:

```
🟠 [HIGH] Credit card number (financial-pii)
   Location       : request.json:messages[0].content:1:42
   Value          : 411…11 (masked)

🟡 [MEDIUM] Email address (contact-pii)
   Location       : request.json:messages[0].content:1:10
   Value          : jan…om (masked)
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Nothing while scanning. The proxy connects only to the address you give with `--upstream`. |
| **Reads** | The text, files and folders you point it at, plus `guardbee.yml` when you use the CLI. It skips `node_modules`, `.git`, build output, binary files and files over 1 MB. |
| **Changes** | Nothing. It reports problems and leaves your files as they are. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

Findings show the first three and last two characters of a value. The proxy's log records which rule matched and where, never the value.

## Tools

| Tool | Use it to |
|---|---|
| `scan_text` | Check text you paste |
| `scan_messages` | Check a chat request in OpenAI or Anthropic format |
| `scan_file` | Check one file, text or JSON |
| `scan_directory` | Check a folder of prompts or logs |
| `list_patterns` | See every kind of data it knows |

## What it finds

**Credentials**

| Finding | Severity | Meaning |
|---|---|---|
| `openai_api_key`, `anthropic_api_key`, `google_api_key` | Critical | API key of an AI provider |
| `aws_access_key_id`, `github_pat`, `slack_token`, `stripe_secret_key` | Critical | Key or token of AWS, GitHub, Slack or Stripe |
| `private_key_block` | Critical | Private key |
| `jwt_token` | High | Login token (JWT) |

**Personal and financial data**

| Finding | Severity | Meaning |
|---|---|---|
| `tc_kimlik_no` | High | Turkish national ID number |
| `credit_card_number` | High | Card number |
| `iban` | High | Bank account number (IBAN) |
| `email_address` | Medium | Email address |
| `turkish_phone_number` | Medium | Turkish phone number |

National ID, card and IBAN numbers are reported only when their check digits are valid, so order numbers and similar values rarely trigger a finding.

## Protect a running app

Start the proxy, then point your app's base URL at it instead of the AI provider:

```bash
npx @guardbee/mcp-prompt-leak-scanner proxy --upstream=https://api.openai.com --mode=redact
# In your app: baseURL = http://localhost:8788
```

| Mode | What happens to a prompt with a finding |
|---|---|
| `monitor` (default) | It is sent unchanged and the finding is logged |
| `redact` | It is sent with the value replaced by `[REDACTED:<id>]` |
| `block` | It is not sent. `--fail-on-severity` sets the lowest severity to block (default `high`) |

`--port` changes the port (default 8788). The provider's answer, including streaming, passes through untouched.

## Use it in CI

```yaml
name: prompt-leak-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-prompt-leak-scanner scan ./prompts --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`, `low`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--max-files=<n>` | `5000` | Stop after this many files |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
prompt-leak-scanner:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limits

- The proxy reads `messages[].content` and `system`. Data in other fields, such as tool definitions, is not checked.
- Names, street addresses and other free-form personal data are not recognised.
- It matches patterns in the source and does not run your code. Review each finding before you act on it, and do not read a clean report as proof that the code is safe.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/prompt-leak-scanner/LICENSE) © GuardBee
