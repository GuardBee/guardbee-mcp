# @guardbee/mcp-compliance-checker

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/compliance-checker/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/compliance-checker/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/compliance-checker/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/compliance-checker/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/compliance-checker/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/compliance-checker/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/compliance-checker/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-compliance-checker.svg)](https://www.npmjs.com/package/@guardbee/mcp-compliance-checker)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-compliance-checker.svg)](https://www.npmjs.com/package/@guardbee/mcp-compliance-checker)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/compliance-checker/LICENSE)

Helps you check a website against the privacy laws KVKK (Turkey), GDPR (EU) and CCPA (California). Three of its five tools are free to use without an account: they review a privacy policy, list what each law requires and compare the laws. The other two scan a website and need a GuardBee API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/compliance-checker?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=compliance-checker)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=compliance-checker)

## Install

To use only the free tools, leave the key out. For the scanning tools, create one at [app.guardbee.ai/developers](https://app.guardbee.ai/developers).

**Claude Code**

```bash
claude mcp add guardbee-compliance-checker --env GUARDBEE_API_KEY=gb_... -- npx -y @guardbee/mcp-compliance-checker
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-compliance-checker": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-compliance-checker"],
      "env": { "GUARDBEE_API_KEY": "gb_..." }
    }
  }
}
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> What is missing from the privacy policy at https://example.com/privacy?
>
> What does the KVKK require from my website?
>
> How do the KVKK and the GDPR differ?

A privacy policy review looks like this (shortened):

```
Score : 72/100  Grade: C
✅ Data controller identity disclosed
✅ Retention periods mentioned
❌ Legal basis for processing not stated
❌ Data subject rights not listed (access, erasure, portability)
```

## Access and privacy

| | |
|---|---|
| **Connects to** | The website you name, to read its privacy policy; and `app.guardbee.ai`, only for the two scanning tools. Set `GUARDBEE_BASE_URL` to use another address. |
| **Reads** | The `GUARDBEE_API_KEY`, `GUARDBEE_BASE_URL` and `GUARDBEE_COMPLIANCE_ALLOW_PRIVATE` variables. No files. |
| **Changes** | Nothing on your computer. `check_compliance` creates a scan in your GuardBee workspace. |
| **Sends to GuardBee** | Only when you use a scanning tool: the address to scan and your filters. No usage telemetry. |
| **On install** | Runs no install scripts. |

Privacy policies are read directly from your computer and are not sent to GuardBee.

`analyze_privacy_policy` refuses private addresses such as `localhost`, `10.0.0.0/8` and `192.168.0.0/16`, also when a public name, a redirect or a link on the page leads to one, so nobody can use it to reach into your network. To check an internal site, set `GUARDBEE_COMPLIANCE_ALLOW_PRIVATE=1`. Cloud metadata addresses are always refused.

## Tools

| Tool | Use it to |
|---|---|
| `analyze_privacy_policy` | Score a privacy policy and see what it lacks. No key needed |
| `list_requirements` | See what a law requires, with article numbers. No key needed |
| `compare_frameworks` | Compare the three laws. No key needed |
| `check_compliance` | Scan a website for one of the laws. Needs a key |
| `get_compliance_findings` | Read the results of that scan. Needs a key |

## How a privacy policy is scored

It looks for ten things in the text: who is responsible for the data, why it is collected, the legal basis, how long it is kept, people's rights, a contact or data protection officer, cookies, sharing with others, security measures, and transfers abroad.

| Grade | Score |
|---|---|
| A | 90 to 100 |
| B | 75 to 89 |
| C | 60 to 74 |
| D | 45 to 59 |
| F | Below 45 |

## Limits

- **This is not legal advice.** The score shows whether topics are mentioned, not whether the text is correct or sufficient. Ask a lawyer before you rely on it.
- A policy that is loaded by JavaScript or sits in a PDF may not be read.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/compliance-checker/LICENSE) © GuardBee
