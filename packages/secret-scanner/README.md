# @guardbee/mcp-secret-scanner

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-secret-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-secret-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-secret-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-secret-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/LICENSE)

Finds API keys, passwords and private keys left in your files, in your Git history, or in the chat logs that coding agents keep on your computer. Values are masked in every report. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/secret-scanner?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=secret-scanner)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=secret-scanner)

## Install

**Claude Code**

```bash
claude mcp add guardbee-secret-scanner -- npx -y @guardbee/mcp-secret-scanner
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-secret-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-secret-scanner"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-secret-scanner scan .
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Are there any secrets in this project, including in the Git history?

You get a report like this one:

```
🔴 [CRITICAL] GitHub Personal Access Token
   File    : config.ts:1:23
   Match   : ghp_********************PZqZ
   Context : export const token = "ghp_********************PZqZ";
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Nothing, unless you run the CLI with `--verify`. That option sends each key it found to its own provider, once, to ask whether it still works. An assistant cannot use it. |
| **Reads** | The files, folders and Git repositories you point it at. `scan_agent_history` also reads the chat logs of Claude Code, Codex, Gemini CLI and Continue in your home folder, only when you ask for it. |
| **Changes** | Nothing, except the baseline file when you use `--write-baseline` (it holds hashes, not secrets) and the Git hook when you run `install-hook`. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

Your assistant sees the masked report: the first four and last four characters of a value, never the whole of it.

## Tools

| Tool | Use it to |
|---|---|
| `scan_text` | Check text you paste |
| `scan_file` | Check one file |
| `scan_directory` | Check a folder and everything in it |
| `scan_git` | Check staged changes, or every line ever committed |
| `scan_agent_history` | Check the chat logs of coding agents on this computer |
| `list_patterns` | See every kind of secret it knows |

## What it finds

78 kinds of secret, including:

| Type | Examples |
|---|---|
| Cloud and hosting | AWS, Google, Azure, DigitalOcean, Cloudflare, Vercel, Heroku, Fly.io |
| AI | OpenAI, Anthropic, Hugging Face, Groq, OpenRouter, Perplexity, Replicate |
| Code and packages | GitHub, GitLab, npm, PyPI, Docker Hub |
| Payments | Stripe, Square, Shopify, iyzico, PayTR |
| Messaging | Slack, Discord, Telegram, Twilio, SendGrid, Netgsm, İleti Merkezi |
| Databases | PostgreSQL, MySQL, MongoDB and Redis addresses that contain a password |
| Keys and tokens | Private keys (RSA, EC, OpenSSH, PGP), JWTs, Vault, 1Password |

It also reports random-looking values stored under a name such as `client_secret`, even when it does not know the provider (`high_entropy_secret`). Placeholders and references such as `${VAR}` are ignored. So are example addresses such as `postgres://user:pass@host` and a private key header with no key after it. Expired JWTs, Supabase `anon` keys and Firebase web keys are reported as low, because they are public or no longer work.

## Common tasks

```bash
# Check every commit from now on: adds a Git pre-commit hook to this repository
npx @guardbee/mcp-secret-scanner install-hook
npx @guardbee/mcp-secret-scanner uninstall-hook

# Check only what you are about to commit
npx @guardbee/mcp-secret-scanner scan --staged

# Check every commit: a deleted key is still in the history
npx @guardbee/mcp-secret-scanner scan . --history
npx @guardbee/mcp-secret-scanner scan . --history=main..HEAD

# Accept today's findings, then report only new ones
npx @guardbee/mcp-secret-scanner scan . --write-baseline=.guardbee-secrets-baseline.json
npx @guardbee/mcp-secret-scanner scan . --baseline=.guardbee-secrets-baseline.json

# Check the chat logs of coding agents
npx @guardbee/mcp-secret-scanner scan --agent-history

# Ask each provider whether the key still works, and fail only on live keys
npx @guardbee/mcp-secret-scanner scan . --verify --fail-on=live
```

`--verify` works for GitHub, GitLab, OpenAI, Anthropic, Slack, Stripe, Hugging Face, npm, SendGrid, Groq, OpenRouter and DigitalOcean.

If the repository already has a pre-commit hook, for example from Husky, `install-hook` leaves it alone and prints the line to add to it.

**Found a real key?** Revoke it at the provider first. Deleting it from the file is not enough if it was ever committed, pushed or pasted into a chat.

## Add your own patterns

Write the formats only your company uses in a JSON file and pass it with `--rules=secret-rules.json`, or name it in `guardbee.yml`:

```json
[
  { "id": "acme_token", "name": "Acme token", "pattern": "ACME-[0-9]{8}", "severity": "critical", "allowlist": ["ACME-0{8}"] }
]
```

`id` and `pattern` (a JavaScript regular expression) are required. `severity` is `high` unless you set it, `allowlist` holds patterns to ignore, and `flags` takes `i`, `m`, `s` or `u`. A mistake in the file stops the scan with an error, so a broken rule never looks like a clean result. Your own patterns work in the command line, not in the MCP tools.

## Use it in CI

```yaml
name: secret-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0 # needed for --history
      - run: npx -y @guardbee/mcp-secret-scanner scan . --history --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`, `low`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--max-files=<n>` | `5000` | Stop after this many files |
| `--no-entropy` | off | Skip the check for random-looking values |
| `--entropy` | off | With `--agent-history`: also check for random-looking values |
| `--home=<dir>` | your home folder | With `--agent-history`: look under this folder |
| `--rules=<file.json>` | none | Also look for your own patterns |
| `--max-commits=<n>` | all | Limit how far `--history` goes back |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
secret-scanner:
  fail-on: high
  max-files: 5000
  rules: ./secret-rules.json # your own patterns
  allowlist: # values to ignore
    - "EXAMPLE_KEY"
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limits

- A secret in an unknown format, stored under an ordinary name, can be missed.
- Files over 1 MB are skipped, except `.jsonl`, `.ndjson`, `.ipynb` and `.log`, which are read line by line.
- It looks for credentials, not personal data. For documents and personal data, use [document-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner).

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/LICENSE) © GuardBee
