# @guardbee/mcp-elicitation-auditor

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/elicitation-auditor/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/elicitation-auditor/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/elicitation-auditor/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/elicitation-auditor/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/elicitation-auditor/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/elicitation-auditor/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/elicitation-auditor/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-elicitation-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-elicitation-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-elicitation-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-elicitation-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/elicitation-auditor/LICENSE)

"Elicitation" is how an MCP server asks the user for something: either with a form that the MCP client can read, or by opening a web page that it cannot. This tool checks server source code for unsafe uses, such as asking for a password in a form. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/elicitation-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=elicitation-auditor)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=elicitation-auditor)

## Install

**Claude Code**

```bash
claude mcp add guardbee-elicitation-auditor -- npx -y @guardbee/mcp-elicitation-auditor
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-elicitation-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-elicitation-auditor"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-elicitation-auditor scan ./src
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Does the MCP server in ./src ask users for information safely?

For this file:

```ts
const answer = await server.elicitInput({
  message: "Sign in to continue",
  requestedSchema: { type: "object", properties: { apiKey: { type: "string" } } },
});
```

You get a report like this one:

```
🔴 [CRITICAL] Form-mode elicitation asks for a secret or payment credential (form-secrets)
   File           : elicit.ts:3:51
   Match          : apiKey:
   Recommendation : The MCP spec forbids form-mode elicitation for passwords, API keys, access tokens, and payment credentials. […]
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

**Forms**

| Finding | Severity | Meaning |
|---|---|---|
| `form_mode_secret` | Critical | A form asks for a password, API key, token or card number. The client can read and log it |
| `form_clickable_url` | Medium | A form contains a link. Links belong in URL mode |

**Web pages (URL mode)**

| Finding | Severity | Meaning |
|---|---|---|
| `url_third_party_authorize` | Critical | The page is another service's login address, opened directly. An attacker can forward such a link to a victim. Send users through your own page first and check who they are |
| `url_embeds_credential` | Critical | The address contains a token or code, and the client can see it |
| `url_embeds_pii` | High | The address contains personal data such as an email |
| `elicitation_url_not_https` | Medium | The address uses plain HTTP (localhost is allowed) |

**Handling the answer**

| Finding | Severity | Meaning |
|---|---|---|
| `client_asserted_identity` | High | The email or name typed into a form is treated as proof of who the user is |
| `ignored_decline` | High | The code uses the answer without checking whether the user declined or cancelled |

The checks follow the MCP specification of 28 July 2026. Asking for a name or email in a form is allowed and is not reported.

## Use it in CI

```yaml
name: elicitation-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-elicitation-auditor scan ./src --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--max-files=<n>` | `5000` | Stop after this many files |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
elicitation-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limits

- Identity or cancellation checks made in another file are not seen.
- It matches patterns in the source and does not run your code. Review each finding before you act on it, and do not read a clean report as proof that the code is safe.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/elicitation-auditor/LICENSE) © GuardBee
