# @guardbee/mcp-dependency-auditor

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dependency-auditor/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dependency-auditor/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dependency-auditor/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dependency-auditor/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dependency-auditor/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dependency-auditor/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dependency-auditor/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-dependency-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-dependency-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-dependency-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-dependency-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dependency-auditor/LICENSE)

Checks the packages your project uses for known security holes and malicious releases, puts the ones attackers really use first, and tells you which single upgrade fixes each package. Covers npm, Python, Rust, Go, Ruby and PHP projects. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/dependency-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=dependency-auditor)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=dependency-auditor)

## Install

**Claude Code**

```bash
claude mcp add guardbee-dependency-auditor -- npx -y @guardbee/mcp-dependency-auditor
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-dependency-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-dependency-auditor"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-dependency-auditor audit .
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Does this project use any packages with known vulnerabilities? What should I upgrade first?

You get a report like this one:

```
🛠  Fix plan — one upgrade per package:
   lodash 4.17.20 → 4.18.0  (fixes 4/4)

[HIGH] lodash@4.17.20
  ID      : GHSA-35jh-r3h4-6jhm (CVE-2021-23337)
  Summary : Command Injection in lodash
  EPSS    : 20.6% chance of exploitation in the next 30 days (top 2% of CVEs)
  Fix     : upgrade to lodash@4.17.21
  Details : https://nvd.nist.gov/vuln/detail/CVE-2021-23337
```

## Access and privacy

| | |
|---|---|
| **Connects to** | `api.osv.dev` with package names and versions; `api.first.org` with CVE numbers; and a public list from `cisa.gov`. Private package names are sent to OSV too. `--no-exploit-data` turns off the last two. |
| **Reads** | Lockfiles and manifests in the folder you name, plus `guardbee.yml`. |
| **Changes** | Nothing. It suggests upgrades and does not install them. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

## Tools

| Tool | Use it to |
|---|---|
| `audit_npm` | Check an npm, pnpm, Yarn or Bun project |
| `audit_pip` | Check a Python project |
| `audit_package` | Check one package and version before you use it |
| `audit_directory` | Check everything it recognises in a folder |

`audit_package` works for npm, PyPI, crates.io, Maven, Go and RubyGems.

## What it reads

| Language | Files |
|---|---|
| JavaScript | `package-lock.json`, `npm-shrinkwrap.json`, `pnpm-lock.yaml`, `yarn.lock`, `bun.lock`, otherwise `package.json` |
| Python | `uv.lock`, `poetry.lock`, `Pipfile.lock`, otherwise `requirements.txt` or `pyproject.toml` |
| Rust, Go, Ruby, PHP | `Cargo.lock`, `go.mod`, `Gemfile.lock`, `composer.lock` |

With a lockfile, packages that your packages depend on are checked too, and the report shows how each one got into your project.

## In what order it reports

1. **Malicious releases**, always critical. Remove the package and change any passwords or keys it could reach.
2. **Holes that attackers are using now**, according to the US agency CISA (the KEV list).
3. **The rest by severity**, then by EPSS, an estimate of how likely an attack is in the next 30 days.

The fix plan gives the smallest version that closes every known hole in a package and marks upgrades to a new major version, which can break your code.

## Use it in CI

```yaml
name: dependency-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-dependency-auditor audit . --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `high` | Fail on findings at this severity or above: `critical`, `high`, `medium`, `low`. `none` turns this off |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--fail-on-kev` | off | Fail when attackers are known to use the hole |
| `--fail-on-epss=<0-1>` | off | Fail when the EPSS estimate is at least this high |
| `--include-dev` | off | Include development packages |
| `--no-exploit-data` | off | Do not fetch the CISA and EPSS data |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

A folder without dependencies exits with `0` and says that nothing was checked. A manifest that is there but cannot be read is an error.

Malicious packages fail the run at every threshold. To fail only on holes in active use, combine `--fail-on=none --fail-on-kev`.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
dependency-auditor:
  fail-on: high
  fail-on-kev: true
  include-dev: false
  ignore:
    - "CVE-2023-12345"
```

## Limits

- It knows only published problems. A new or private hole is not in the database.
- It does not check whether your code uses the vulnerable part of a package.
- Package names that do not exist are not reported. Use [slopsquat-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/slopsquat-scanner) for those.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dependency-auditor/LICENSE) © GuardBee
