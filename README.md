# GuardBee MCP

**🇬🇧 English** | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm](https://img.shields.io/npm/v/@guardbee/mcp-security-proxy.svg?label=mcp-security-proxy)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![CI](https://github.com/GuardBee/guardbee-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/GuardBee/guardbee-mcp/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/GuardBee/guardbee-mcp/badge)](https://scorecard.dev/viewer/?uri=github.com/GuardBee/guardbee-mcp)
[![Socket](https://socket.dev/api/badge/npm/package/@guardbee/mcp-security-proxy)](https://socket.dev/npm/package/@guardbee/mcp-security-proxy)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![GuardBee/guardbee-mcp MCP server](https://glama.ai/mcp/servers/GuardBee/guardbee-mcp/badges/score.svg)](https://glama.ai/mcp/servers/GuardBee/guardbee-mcp)

**Are the MCP servers on your computer safe? Find out with one command:**

```bash
npx -y @guardbee/mcp-config-auditor discover
```

MCP (Model Context Protocol) is the way apps such as Claude and Cursor connect to files, databases and other tools. Each server you add can read your data or act for you, and it is easy to forget which ones you have.

![The command lists three MCP servers and reports a package with a look-alike name, a server whose tools all run without asking, and a remote server without encryption or a login](docs/check.gif)

<sub>Recorded with a [made-up setup](examples/check). Yours will look different.</sub>

The command looks in the settings of 15 AI apps, including Claude, Cursor, VS Code and Codex. It tells you about:

- packages with a name one letter away from a well-known one
- servers whose tools all run without asking you
- passwords and tokens written in the settings
- remote servers without encryption or a login
- packages with no fixed version, which can change without you noticing

It starts no servers, changes nothing and sends nothing to GuardBee. Start with the critical and high findings. The medium and low notes about an "allowlist" are for companies that keep a list of approved servers.

## Found something? Protect it

[security-proxy](packages/security-proxy/README.md) stands between your AI app and its MCP servers. It hides personal data and passwords before the AI sees them, blocks hidden instructions, and keeps a log.

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop   # or cursor, vscode, windsurf, …
```

This moves your MCP servers behind GuardBee and backs up your settings first. Restart the app afterwards. Add `--dry-run` to see the changes without making them; `--undo` takes them back.

![An agent calls a CRM through GuardBee: personal data is masked, a prompt injection is blocked, and sending data out after reading untrusted and sensitive content is refused](docs/demo.gif)

## Other quick checks

```bash
npx -y @guardbee/mcp-secret-scanner scan . --history      # leaked keys and passwords, also in Git history
npx -y @guardbee/mcp-owasp-scan scan . --fail-on=high     # an MCP server you write, against the OWASP MCP Top 10
npx -y @guardbee/mcp-claude-usage-guard dashboard         # where your Claude limit goes
```

Or give your assistant the checks, so you can simply ask for them:

```bash
claude mcp add guardbee-security-suite -- npx -y @guardbee/security-suite serve
```

Containers, Helm, IDEs, coding agent hooks and CI are in [INSTALL.md](INSTALL.md).

## Privacy

- **No telemetry.** The packages send no usage data to GuardBee.
- **No account needed**, except for the three packages that work with your GuardBee account.
- **No install scripts** in GuardBee packages. The optional local models use `onnxruntime-node`, which has one.
- Each package's page lists what it connects to, reads and changes.

## All packages

Free and open source. Each one works on its own.

<details>
<summary><b>Show the full list</b></summary>

### Protect a running AI

| Package | What it does or checks |
|---|---|
| [security-proxy](packages/security-proxy/README.md) | Stands between your AI app and its MCP servers: hides personal data, blocks attacks, keeps a log |
| [db-gateway](packages/db-gateway/README.md) | Lets an AI work with your database without seeing everything in it |
| [injection-model](packages/injection-model/README.md) | A small local model that recognises attacks on AI ([try it in your browser](https://huggingface.co/spaces/Guardbee/prompt-injection-demo)) |
| [ner](packages/ner/README.md) | Finds names in Turkish text, so they can be masked |

### Check many things at once

| Package | What it does or checks |
|---|---|
| [security-suite](packages/security-suite/README.md) | 31 checks in one install |
| [owasp-scan](packages/owasp-scan/README.md) | An MCP server against the OWASP MCP Top 10 |

### Check your code

| Package | What it does or checks |
|---|---|
| [secret-scanner](packages/secret-scanner/README.md) | Keys and passwords in files and Git history |
| [ai-code-scanner](packages/ai-code-scanner/README.md) | Unsafe use of AI models in code |
| [agent-graph-auditor](packages/agent-graph-auditor/README.md) | Which agent can reach which dangerous tool |
| [a2a-auditor](packages/a2a-auditor/README.md) | Agent2Agent (A2A) agents |
| [memory-poisoning-scanner](packages/memory-poisoning-scanner/README.md) | Agent memory that strangers can poison |
| [unbounded-consumption-auditor](packages/unbounded-consumption-auditor/README.md) | Code that can run up a huge AI bill |
| [reverse-shield](packages/reverse-shield/README.md) | What your shipped app gives away |

### Check MCP servers you write

| Package | What it does or checks |
|---|---|
| [mcp-server-auditor](packages/mcp-server-auditor/README.md) | Unsafe code in an MCP server |
| [tool-poisoning-scanner](packages/tool-poisoning-scanner/README.md) | Dishonest tool descriptions |
| [oauth-auditor](packages/oauth-auditor/README.md) | Login and token mistakes in an MCP server |
| [audit-gap-auditor](packages/audit-gap-auditor/README.md) | Missing or unsafe logs in an MCP server |
| [context-oversharing-auditor](packages/context-oversharing-auditor/README.md) | Tools that reveal too much |
| [elicitation-auditor](packages/elicitation-auditor/README.md) | Unsafe ways of asking users for information |

### Check what you install

| Package | What it does or checks |
|---|---|
| [mcp-config-auditor](packages/mcp-config-auditor/README.md) | How your MCP servers are set up |
| [rug-pull-detector](packages/rug-pull-detector/README.md) | MCP servers that change after approval |
| [toxic-flow-auditor](packages/toxic-flow-auditor/README.md) | Tools that can be combined to steal data |
| [dependency-auditor](packages/dependency-auditor/README.md) | Packages with known security holes |
| [slopsquat-scanner](packages/slopsquat-scanner/README.md) | Package names that do not exist |
| [model-scanner](packages/model-scanner/README.md) | AI model files that can run code |

### Check documents and prompts

| Package | What it does or checks |
|---|---|
| [prompt-injection-scanner](packages/prompt-injection-scanner/README.md) | Hidden instructions in documents and web pages |
| [prompt-leak-scanner](packages/prompt-leak-scanner/README.md) | Keys and personal data in prompts |
| [document-scanner](packages/document-scanner/README.md) | Personal data in PDFs and images |
| [threat-rules](packages/threat-rules/README.md) | Text against known attacks on AI agents |

### Check websites, domains and servers

| Package | What it does or checks |
|---|---|
| [ssl-inspector](packages/ssl-inspector/README.md) | TLS certificates and settings |
| [dns-intelligence](packages/dns-intelligence/README.md) | DNS and email settings |
| [vector-store-scanner](packages/vector-store-scanner/README.md) | Vector databases open without a password |
| [llm-redteam](packages/llm-redteam/README.md) | Whether a chatbot can be tricked |

### Use your GuardBee account

| Package | What it does or checks |
|---|---|
| [vulnerability-scanner](packages/vulnerability-scanner/README.md) | Your website, with a GuardBee scan |
| [compliance-checker](packages/compliance-checker/README.md) | KVKK, GDPR and CCPA |
| [security-engineer](packages/security-engineer/README.md) | Fixes for GuardBee findings |

### Watch your Claude usage

| Package | What it does or checks |
|---|---|
| [claude-usage-guard](packages/claude-usage-guard/README.md) | Where your Claude limit goes, and whether something else uses it |
| [token-optimizer](packages/token-optimizer/README.md) | Why Claude Code uses so many tokens, and how to reduce it |

### For developers

| Package | What it does or checks |
|---|---|
| [guard-core](packages/guard-core/README.md) | The detection rules, as a library |
| [telemetry](packages/telemetry/README.md) | No longer used by any package |

</details>

What works with which systems, languages and connection types is in the [capability matrix](docs/capability-matrix.md).

## How well it works

We publish our test data and results, including where other tools do better.

| Test | What was measured | Result |
|---|---|---|
| [Turkish personal data](packages/pii-bench) | ID, card and phone numbers, IBAN, email and more | Finds all of them; 8.1% of clean documents get a false alarm |
| [Names](packages/pii-bench) | Difficult Turkish names, with the optional model | F1 score 97.1 of 100 |
| [Hidden instructions](packages/injection-bench) | Attacks caught by the built-in rules | 17% in Turkish, 12% in English, no false alarms |
| [Hidden instructions](packages/injection-bench) | With the optional [local model](packages/injection-model/README.md) | 88% in Turkish, 86% in English, at most 1% false alarms ([what it misses](https://guardbee.ai/blog/prompt-injection-in-turkish?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=main)) |
| [Attacks on MCP](packages/mcp-bench) | Dishonest tool descriptions caught by the rules | 33%. `mcp-guardian` catches 47%, with more false alarms |
| [Speed](packages/gateway-bench) | Time the gateway adds to a small call | About 0.4 ms on an Apple M1 Max |

We made these tests ourselves and some are small, so treat them as a comparison, not a promise. Each page explains its limits.

There is also a [list of security grades](https://guardbee.github.io/guardbee-mcp/) for the servers in the official MCP Registry.

## More

- [Guides for every package](https://guardbee.ai/mcp-servers?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=repo) on guardbee.ai
- [What we found in 30,282 MCP server packages](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=repo), and how often our scanner was wrong
- [Examples](examples): ready-made settings, client configs and CI files. [examples/demo](examples/demo) runs the proxy demo shown above, and [examples/check](examples/check) the first one.
- [Proxy documentation](docs/proxy) and the [lock file](docs/lockfile.md) that notices when an MCP server changes
- [CHANGELOG.md](CHANGELOG.md) for the project, and a `CHANGELOG.md` in every package

## Help

Ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) or [open an issue](https://github.com/GuardBee/guardbee-mcp/issues). Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## Development

```bash
pnpm install
pnpm build
pnpm test
```

Packages live in `packages/` and use pnpm workspaces and Turborepo. Add a changeset (`pnpm changeset`) to a pull request that changes a package; publishing is automatic after the version pull request is merged. See [CONTRIBUTING.md](CONTRIBUTING.md).

Packages at version 1.0 or later follow [semantic versioning](https://semver.org): commands, tool names, settings and exported functions break only in a new major version. New checks can arrive in minor versions, so a scan may report more than before. Packages at 0.x can change between minor versions.

The servers support MCP versions 2026-07-28 and 2025-11-25.

## License

[MIT](LICENSE)
