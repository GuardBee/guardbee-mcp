# @guardbee/mcp-security-engineer

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-engineer/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-engineer/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-engineer/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-engineer/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-engineer/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-engineer/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-engineer/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-security-engineer.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-engineer)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-security-engineer.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-engineer)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-engineer/LICENSE)

Connects your coding agent to the findings of GuardBee AI Security Engineer. The agent reads a finding, finds the right config file in your repository, prepares the fix for you to approve, and after you deploy asks GuardBee to check the live site again. Needs a GuardBee account.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/security-engineer?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=security-engineer)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=security-engineer)

## Install

In GuardBee, open **Developers → API keys** and create a key with the `remediations.read` and `remediations.write` scopes.

**Claude Code**

```bash
claude mcp add guardbee-security-engineer --env GUARDBEE_API_KEY=gb_... -- npx -y @guardbee/mcp-security-engineer
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-security-engineer": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-security-engineer"],
      "env": { "GUARDBEE_API_KEY": "gb_..." }
    }
  }
}
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Fix the top GuardBee findings of my latest assessment in this repository.

What happens next:

1. The agent reads your latest assessment and works out which platform you use, such as Next.js and Nginx.
2. It gets a fix for each finding and shows you the change. **You approve it.**
3. After you commit, it records the commit or pull request in GuardBee.
4. After you deploy, GuardBee checks the live site again and closes the finding if it is fixed.

## Access and privacy

| | |
|---|---|
| **Connects to** | `app.guardbee.ai`, with your API key. Set `GUARDBEE_BASE_URL` to use another address. |
| **Reads** | A few known files in your repository, such as `package.json`, `Dockerfile` and `vercel.json`, to detect the platform; and the config file you name. It refuses paths outside the project folder. |
| **Changes** | Nothing by itself. Your coding agent edits files, with your approval. Applied and verified fixes are recorded in GuardBee. |
| **Sends to GuardBee** | Which finding to fix and for which platform, the content of the Nginx or Apache config you choose to include, the commit or pull request link, and requests to check again. No usage telemetry. |
| **On install** | Runs no install scripts. |

Remove secrets from a config file before you include it. Every action appears in your GuardBee activity log.

## Tools

| Tool | Use it to |
|---|---|
| `list_assessments` | List your recent assessments |
| `get_assessment` | Read the findings, most important first |
| `detect_stack` | Find out which platform this repository uses: Next.js, Express, Nginx, Apache or Cloudflare |
| `get_fix` | Get a fix for one finding; with your Nginx or Apache config you get an exact diff |
| `report_applied` | Record that you applied the fix |
| `verify_fix` | Check the live site again after you deploy |

## Limits

- It fixes findings that GuardBee has already reported. It does not look for new ones.
- Fixes are available for Next.js, Express, Nginx, Apache and Cloudflare.
- `verify_fix` checks the live site, so it can succeed only after you deploy.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-engineer/LICENSE) © GuardBee
