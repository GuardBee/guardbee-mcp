# @guardbee/security-suite

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-suite/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-suite/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-suite/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-suite/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-suite/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-suite/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-suite/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/security-suite.svg)](https://www.npmjs.com/package/@guardbee/security-suite)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/security-suite.svg)](https://www.npmjs.com/package/@guardbee/security-suite)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-suite/LICENSE)

All GuardBee security checks in one install: 31 tools for checking your code, packages, MCP servers, AI agents, documents, websites and domains. Use them from your AI assistant or the command line. Everything except the three `platform` packages works without an account.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/security-suite?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=security-suite)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=security-suite)

## Install

**Claude Code**

```bash
claude mcp add guardbee-security-suite -- npx -y @guardbee/security-suite serve
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-security-suite": {
      "command": "npx",
      "args": ["-y", "@guardbee/security-suite", "serve"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/security-suite owasp-scan scan ./src
```

Needs Node.js 22 or later.

## Try it

Ask your assistant:

> Check this project for leaked keys, vulnerable packages and unsafe MCP servers.

Or run one check yourself:

```bash
npx @guardbee/security-suite secret-scan .
npx @guardbee/security-suite dep-audit .
npx @guardbee/security-suite dns-check example.com
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Depends on the check. Those in the `code` group work offline by default. `dependency-auditor` asks `api.osv.dev` about your packages, and the `network` group contacts the hosts you name. |
| **Reads** | The files and folders you point it at. |
| **Changes** | Nothing in your files. Some checks save their own notes, such as a baseline or approved tool list, when you use that feature. |
| **Sends to GuardBee** | Nothing, unless you use a `platform` package with your API key. No telemetry. |
| **On install** | Runs no install scripts. |

Each package's page, linked below, lists exactly what it connects to, reads and changes.

## Choose the tools

`serve` starts with the six `recommended` packages. More tools mean more tokens in every conversation, so add only what you need:

```bash
claude mcp add guardbee-security-suite -- npx -y @guardbee/security-suite serve --tools=recommended,network
```

You can list groups and package names, or set the same list in `GUARDBEE_SUITE_TOOLS`.

| Group | For |
|---|---|
| `recommended` | The most useful checks for most projects. The default |
| `code` | Source code, documents and settings |
| `supply-chain` | Packages, model files and MCP servers you did not write |
| `network` | Websites, domains, databases and chatbots |
| `platform` | Your GuardBee account; needs `GUARDBEE_API_KEY` |
| `all` | Everything |

## Packages

| Package | What it checks | Tool names start with | Groups |
|---|---|---|---|
| [owasp-scan](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/owasp-scan) | An MCP server against the OWASP MCP Top 10 | `owasp_` | recommended, code |
| [secret-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner) | Keys and passwords in files and Git history | `secrets_` | recommended, code |
| [prompt-injection-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/prompt-injection-scanner) | Hidden instructions in documents and web pages | `injection_` | recommended, code |
| [toxic-flow-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/toxic-flow-auditor) | Tools that can be combined to steal data | `toxic_flow_` | recommended, code |
| [mcp-config-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor) | How your MCP servers are set up | `mcp_config_` | recommended, supply-chain |
| [dependency-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dependency-auditor) | Packages with known security holes | `deps_` | recommended, supply-chain |
| [mcp-server-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor) | Unsafe code in an MCP server | `server_audit_` | code |
| [tool-poisoning-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/tool-poisoning-scanner) | Dishonest tool descriptions | `poisoning_` | code |
| [oauth-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/oauth-auditor) | Login and token mistakes in an MCP server | `oauth_` | code |
| [audit-gap-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/audit-gap-auditor) | Missing or unsafe logs in an MCP server | `audit_gap_` | code |
| [context-oversharing-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/context-oversharing-auditor) | Tools that reveal too much | `oversharing_` | code |
| [elicitation-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/elicitation-auditor) | Unsafe ways of asking users for information | `elicitation_` | code |
| [ai-code-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ai-code-scanner) | Unsafe use of AI models in code | `ai_code_` | code |
| [agent-graph-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/agent-graph-auditor) | Which agent can reach which dangerous tool | `agent_graph_` | code |
| [a2a-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/a2a-auditor) | Agent2Agent (A2A) agents | `a2a_` | code |
| [memory-poisoning-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/memory-poisoning-scanner) | Agent memory that strangers can poison | `memory_` | code |
| [unbounded-consumption-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/unbounded-consumption-auditor) | Code that can run up a huge AI bill | `consumption_` | code |
| [threat-rules](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/threat-rules) | Text against known attacks on AI agents | `threat_rules_` | code |
| [prompt-leak-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/prompt-leak-scanner) | Keys and personal data in prompts | `leak_` | code |
| [document-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner) | Personal data in PDFs and images | `document_` | code |
| [reverse-shield](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/reverse-shield) | What your shipped app gives away | `reverse_` | code |
| [slopsquat-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/slopsquat-scanner) | Package names that do not exist | `slopsquat_` | supply-chain |
| [model-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/model-scanner) | AI model files that can run code | `model_` | supply-chain |
| [rug-pull-detector](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/rug-pull-detector) | MCP servers that change after approval | `rug_pull_` | supply-chain |
| [ssl-inspector](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ssl-inspector) | TLS certificates and settings | `ssl_` | network |
| [dns-intelligence](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dns-intelligence) | DNS and email settings | `dns_` | network |
| [vector-store-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/vector-store-scanner) | Vector databases open without a password | `vector_store_` | network |
| [llm-redteam](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/llm-redteam) | Whether a chatbot can be tricked | `redteam_` | network |
| [vulnerability-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/vulnerability-scanner) | Your website, with a GuardBee scan | `vuln_` | platform |
| [compliance-checker](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/compliance-checker) | KVKK, GDPR and CCPA | `compliance_` | platform |
| [security-engineer](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-engineer) | Fixes for GuardBee findings | `engineer_` | platform |

Not included, because they run between your AI and other systems: [security-proxy](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy) and [db-gateway](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/db-gateway).

## Use the command line

`guardbee <package> …` runs any package with its usual options. `guardbee list` shows them all.

```bash
npm install -g @guardbee/security-suite
guardbee secret-scanner scan . --history
guardbee mcp-config-auditor discover
```

| Shortcut | Same as |
|---|---|
| `guardbee secret-scan <path>` | `secret-scanner scan` |
| `guardbee dep-audit <folder>` | `dependency-auditor audit` |
| `guardbee ssl-inspect <domain>` | `ssl-inspector inspect` |
| `guardbee dns-check <domain>` | `dns-intelligence check` |
| `guardbee lock`, `guardbee lock verify` | `mcp-config-auditor lock`, to notice changed MCP servers |

## Use it in CI

```yaml
name: security
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/security-suite owasp-scan scan . --fail-on=high
      - run: npx -y @guardbee/security-suite dep-audit . --fail-on=high
```

## Limits

- If you need only one check, its own package installs faster and is smaller.
- These are automated checks. They find common problems and do not replace a review by a person.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-suite/LICENSE) © GuardBee
