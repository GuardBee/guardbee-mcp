# @guardbee/mcp-config-auditor

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-config-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-config-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-config-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-config-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/LICENSE)

Checks how MCP servers are set up on your computer or in your project: which packages they run, whether passwords are written in the config, and whether a server may act without asking you. It can also list every MCP server installed for Claude, Cursor, VS Code and other apps, and warn you when one changes. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/config-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=config-auditor)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=config-auditor)

## Install

**Claude Code**

```bash
claude mcp add guardbee-mcp-config-auditor -- npx -y @guardbee/mcp-config-auditor
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-mcp-config-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-config-auditor"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-config-auditor scan ~/.cursor/mcp.json
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Are my MCP servers set up safely?

For this file:

```json
{ "mcpServers": { "notes": { "command": "npx", "args": ["-y", "notes-mcp"], "autoApprove": ["*"] } } }
```

You get a report like this one:

```
🟠 [HIGH] MCP server package is not pinned to a release version (MCP04:2025)
   Server         : notes
   Match          : npx notes-mcp

🔴 [CRITICAL] Every tool on this server is auto-approved (MCP02:2025)
   Server         : notes
   Match          : autoApprove=*
   Recommendation : […] Approve individual tool names after reading what they do. […]
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Nothing for `scan` and `discover`. With `--grades`, it downloads the public grade list from `guardbee.github.io`. `lock` asks `registry.npmjs.org` and `pypi.org` about your packages and starts the servers it locks. `fix` asks the same two registries for the current version of your packages. |
| **Reads** | The configs and `SKILL.md` files you point it at. `discover` reads the known config files of AI apps in your home folder. |
| **Changes** | Nothing, except the config you name when you run `fix --apply` (a backup is kept next to it), `guardbee-lock.json` when you run `lock`, and the downloaded grade list in `~/.guardbee`. |
| **Sends to GuardBee** | Nothing by default. Only if you run `discover --upload` with an API key does it send the list of servers to your GuardBee workspace, with the computer's name, system and user name. Passwords are left out, and `--no-user` leaves out the user name. The MCP tools cannot do this. |
| **On install** | Runs no install scripts. |

Your assistant sees the report, including the short code excerpts in it, so those reach the model you use, like any other tool result.

## Tools

| Tool | Use it to |
|---|---|
| `scan_file` | Check one config or skill |
| `scan_config_text` | Check config text you paste |
| `scan_skill_text` | Check skill text you paste |
| `scan_directory` | Check all configs and skills in a folder |
| `discover_shadow_mcp` | List the MCP servers installed on this computer and check them |
| `scan_inventory` | Compare the tools of several servers for confusing names |
| `list_host_config_paths` | See where it looks for configs |
| `list_patterns` | See every check |

## What it finds

**Packages**

| Finding | Severity | Meaning |
|---|---|---|
| `typosquat_package` | Critical | The package name is one letter away from a well-known server |
| `unpinned_package`, `unpinned_container_image` | High | No fixed version, so the code can change without you noticing |

**Secrets**

| Finding | Severity | Meaning |
|---|---|---|
| `secret_in_env`, `secret_in_args`, `secret_in_skill` | Critical | A password or token is written in the file |

**Permissions and connections**

| Finding | Severity | Meaning |
|---|---|---|
| `auto_approve_wildcard` | Critical | Every tool may run without your approval |
| `cleartext_remote` | High | A remote server is contacted without encryption (`http://`) |
| `unauthenticated_remote` | High or medium | A remote server is used without a login |
| `proxy_bypass` | High | A server runs beside the GuardBee gateway, so its rules do not apply |

**Confusing names**

| Finding | Severity | Meaning |
|---|---|---|
| `confusable_tool_name` | Critical | Two servers have tools with nearly identical names |
| `cross_server_tool_shadow`, `duplicate_server_name` | High | The same tool or server name is used twice |
| `cross_server_tool_redirect` | High | A tool description tells the model to use another server's tool |

**Agent skills (`SKILL.md`)**

| Finding | Severity | Meaning |
|---|---|---|
| `skill_unrestricted_shell` | Critical | The skill may run any command |
| `skill_unrestricted_write` | High | The skill may write to any file |
| `skill_instruction_override`, `skill_covert_instruction` | Critical | The skill tells the model to ignore its instructions or hide something from you |
| `skill_secret_file_read`, `skill_at_secret_ref` | Critical | The skill reads files that hold secrets, such as `.env` or `.ssh` |
| `skill_confusable_name` | Critical | Two skills differ by one look-alike letter |
| `skill_name_shadow` | High | Two skills have the same name |

**Servers on this computer**

| Finding | Severity | Meaning |
|---|---|---|
| `shadow_mcp_server` | High | The server is not on your approved list |
| `mcp_server_drift_across_clients` | Medium | A server differs between apps |
| `mcp_index_grade_below_minimum` | High or critical | The server's grade is below the one you set with `--min-grade` (critical for F) |

A file that cannot be read is reported as `config_unreadable` or `shadow_config_unreadable`. Passwords are masked in the report.

## Fix what can be fixed

```bash
npx @guardbee/mcp-config-auditor fix ~/.cursor/mcp.json           # only shows the changes
npx @guardbee/mcp-config-auditor fix ~/.cursor/mcp.json --apply   # makes them
```

```
🔧 notes: autoApprove: ["*"] → autoApprove: []
🔧 notes: notes-mcp → notes-mcp@1.4.2
```

`fix` pins npm and PyPI packages to their current version and removes the wildcard from auto-approve, so tools ask again. Pinning stops the code from changing without you noticing; it does not mean that version is safe. Passwords, version ranges, containers and remote servers are left for you, and so is a file with comments. `fix` is a command only; it is not one of the MCP tools.

## List every MCP server on this computer

```bash
npx @guardbee/mcp-config-auditor discover
npx @guardbee/mcp-config-auditor discover --allowlist=mcp-allowlist.json --min-grade=C
```

It looks in the configs of Claude Desktop, Claude Code, Cursor, VS Code, Windsurf, Gemini CLI, Codex, Cline, Roo Code, Zed, Kiro, Copilot CLI, Amazon Q, LM Studio and opencode. It checks each server for the problems listed above, and does not start any. Without an approved list, it does not report servers you have not approved.

The approved list looks like this:

```json
{
  "names": ["filesystem", "github"],
  "packages": ["@modelcontextprotocol/server-filesystem"],
  "hosts": ["mcp.example.com"]
}
```

`--grades` shows each server's grade from the [GuardBee MCP Index](https://guardbee.github.io/guardbee-mcp/). The whole list is downloaded and searched on your computer, so nobody learns which servers you use. To run this on many computers, see [FLEET.md](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/FLEET.md).

To work with your GuardBee workspace, set `GUARDBEE_API_KEY`, or `GUARDBEE_API_KEY_FILE` with the path of a file that holds the key:

| `discover` option | What it does |
|---|---|
| `--upload` | Send the list of servers to your workspace |
| `--upload-url=<url>` | Send it to another address |
| `--allowlist-from-dashboard` | Use the approved list kept in your workspace, together with `--allowlist` if you give one |

## Notice when a server changes

`lock` records the exact version, settings and tools of your project's servers in `guardbee-lock.json`. Commit that file, and `lock verify` fails in CI when something is different.

```bash
npm install @sigstore/bundle @sigstore/protobuf-specs @sigstore/verify @guardbee/mcp-rug-pull-detector
npx @guardbee/mcp-config-auditor lock
npx @guardbee/mcp-config-auditor lock verify
```

`lock` starts your servers to read their tools; `--live=off` prevents that. This feature is **experimental**, and checking package signatures needs Node.js 20.17 or 22.9 and later. All options and rules are in [docs/lockfile.md](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/lockfile.md).

In a pull request, whoever changes the config can also change the lock file. So use `--live=off` there, and `--base-ref=origin/main` to compare with the reviewed lock.

<details>
<summary><b>Options of <code>lock</code> and <code>lock verify</code></b></summary>

| Option | What it does |
|---|---|
| `--root=<dir>` | The project folder |
| `--config=<file>`, `--lock=<file>` | Other config and lock files than the usual ones |
| `--server=<id>` | `lock` only: lock just this server |
| `--live=auto`, `on`, `require`, `off` | Whether servers are started to read their tools. `on` is for `lock`, `require` for `lock verify` |
| `--strict-live`, `--resources` | `lock` only: fail when a server cannot be listed; also record its resources |
| `--require-provenance` | `lock` only: refuse packages without a build signature |
| `--registry=<url>`, `--pypi-index=<url>` | Use your own package registry |
| `--timeout=<ms>` | How long to wait for a server or registry |
| `--dry-run` | `lock` only: show the result without writing the file |
| `--offline` | `lock verify` only: make no registry requests |
| `--base-ref=<ref>`, `--base-lock=<file>` | `lock verify` only: compare with a trusted lock, such as the one on `origin/main` |
| `--format=<text, json or sarif>`, `--sarif-out=<file>` | `lock verify` only: output format, and a SARIF file to write |
| `--fail-on=<level>` | `lock verify` only: the severity that fails the run. The default is `high` |

</details>

## Use it in CI

```yaml
name: mcp-config-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-config-auditor scan . --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`, `low`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--max-files=<n>` | `5000` | Stop after this many configs and skills |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
mcp-config-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limits

- It checks the setup, not the server's code. Use [mcp-server-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor) for the code.
- A folder scan opens only `mcp.json`, `.mcp.json`, `mcp_config.json`, `claude_desktop_config.json` and `SKILL.md`. For other names, give the file itself.
- Configs do not list tools, so names are compared only for a tool list you provide.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/LICENSE) © GuardBee
