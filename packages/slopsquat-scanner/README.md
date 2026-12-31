# @guardbee/mcp-slopsquat-scanner

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/slopsquat-scanner/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/slopsquat-scanner/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/slopsquat-scanner/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/slopsquat-scanner/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/slopsquat-scanner/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/slopsquat-scanner/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/slopsquat-scanner/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-slopsquat-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-slopsquat-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-slopsquat-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-slopsquat-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/slopsquat-scanner/LICENSE)

AI coding assistants sometimes suggest packages that do not exist. Attackers register those invented names and wait for someone to install them, which is called slopsquatting. This tool looks up every package in your project on npm or PyPI and reports names that do not exist or appeared only recently. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/slopsquat-scanner?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=slopsquat-scanner)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=slopsquat-scanner)

## Install

**Claude Code**

```bash
claude mcp add guardbee-slopsquat-scanner -- npx -y @guardbee/mcp-slopsquat-scanner
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-slopsquat-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-slopsquat-scanner"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-slopsquat-scanner scan .
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Do all the packages in this project really exist?

For this file:

```json
{
  "dependencies": {
    "lodash": "^4.17.21",
    "react-secure-form-validator-ai": "^1.0.0"
  }
}
```

You get a report like this one:

```
⚠️  1 finding(s) across 2 dependencies
   Critical (does not exist): 1  Low (recently published): 0

🔴 [CRITICAL] react-secure-form-validator-ai (npm)
   Declared npm dependency does not exist on the real registry
   Recommendation : […] Verify the correct package name before installing […]
```

## Access and privacy

| | |
|---|---|
| **Connects to** | `registry.npmjs.org` and `pypi.org`, to look up package names. Your private package names are sent there too if they are listed in the project. |
| **Reads** | `package.json`, `requirements.txt` and `pyproject.toml` in the folder you name, plus `guardbee.yml`. |
| **Changes** | Nothing. It installs nothing and does not edit your files. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

## Tools

| Tool | Use it to |
|---|---|
| `scan_npm` | Check the packages in `package.json` |
| `scan_pip` | Check the packages in `requirements.txt` or `pyproject.toml` |
| `check_package` | Check one name before you install it |
| `scan_directory` | Check both kinds of project at once |

## What it finds

| Finding | Severity | Meaning |
|---|---|---|
| `dependency_not_found` | Critical | No package with this name exists. Check the name before anyone installs it |
| `dependency_recently_published` | Low | The package is less than 30 days old. That is often fine, but worth a look |

## Use it in CI

```yaml
name: slopsquat-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-slopsquat-scanner scan .
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `critical` | Fail on findings at this severity or above: `critical`, `low`. `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
slopsquat-scanner:
  fail-on: critical
  include-dev: false
```

## Limits

- It checks the packages your project lists, not the ones those packages depend on.
- A private package that is not on the public registry is reported as missing.
- A package that exists can still be malicious. For known problems in existing packages, use [dependency-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dependency-auditor).

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/slopsquat-scanner/LICENSE) © GuardBee
