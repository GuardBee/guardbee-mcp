# @guardbee/mcp-config-auditor

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-config-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-config-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-config-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-config-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/LICENSE)

An MCP server that audits the MCP client config on a machine: Cursor `mcp.json`, Claude Desktop `claude_desktop_config.json`, Windsurf `mcp_config.json`, and VS Code `mcp.json`.

`mcp-server-auditor` reads an MCP server's source. This package reads the config that decides which servers an agent will run. `scan` and `discover` start no server. `lock` starts only the servers it locks, to read their tool list. Nothing sends the config anywhere.

> Telemetry is **off** by default. With `GUARDBEE_TELEMETRY=1` it sends the server, tool, success, duration and short parameter values such as a file path; longer strings and fields like `content`, `token` or `password` are replaced with a placeholder. See [`@guardbee/mcp-telemetry`](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/telemetry/README.md).

```
Claude ──► mcp-config-auditor ──► mcp.json  (or host-wide discover)
              │
              ├─ Unpinned package     (npx -y pkg, @latest)
              ├─ Typosquat            (one edit from a known server package)
              ├─ Secret in env/args
              ├─ autoApprove "*"
              ├─ Remote HTTP without auth
              ├─ Cross-server shadowing (when you pass a tool inventory)
              ├─ Agent SKILL.md (allowed-tools, body, lookalike names)
              ├─ Shadow MCP discover  (OWASP MCP09 — host paths + org allowlist)
              └─ lock / lock verify   (guardbee-lock.json — freeze the servers, fail CI on drift)
```

## Checks

| Pattern | Severity | OWASP | What it means |
|---|---|---|---|
| `unpinned_package` | high | MCP04:2025 | A launcher (`npx`, `uvx`, `pnpm`, `yarn`, `bunx`, `pipx`) runs a package with no `major.minor.patch` pin |
| `unpinned_container_image` | high | MCP04:2025 | `docker run` / `podman run` starts an image by tag, not by `@sha256:` digest |
| `typosquat_package` | critical | MCP04:2025 | The package name is one edit from a known MCP server package |
| `secret_in_env` | critical | MCP01:2025 | A credential-shaped value or a sensitive key with a long literal |
| `secret_in_args` | critical | MCP01:2025 | A token on the command line |
| `auto_approve_wildcard` | critical | MCP02:2025 | `autoApprove` / `alwaysAllow` is `*` or `true` |
| `cleartext_remote` | high | MCP07:2025 | A non-loopback `http://` URL |
| `unauthenticated_remote` | high/medium | MCP07:2025 | A non-loopback URL with no `Authorization` / API-key header and no token env var |
| `duplicate_server_name` | high | MCP09:2025 | One file defines a server name under two of `mcpServers`, `servers` and `mcp.servers`, so the client decides which runs |
| `cross_server_tool_shadow` | high | MCP03:2025 | The same tool name on two servers |
| `confusable_tool_name` | critical | MCP03:2025 | Homoglyph or one-edit tool names across servers |
| `cross_server_tool_redirect` | high | MCP03:2025 | A description tells the model to call another server's tool |
| `skill_unrestricted_shell` | critical | MCP02:2025 | `allowed-tools` includes bare `Bash`, `shell`, or `*` |
| `skill_unrestricted_write` | high | MCP02:2025 | `allowed-tools` includes `Write` or `Edit` with no path limit |
| `skill_instruction_override` | critical | MCP06:2025 | The skill tells the model to ignore prior instructions |
| `skill_covert_instruction` | critical | MCP06:2025 | The skill tells the model to hide its behavior from the user |
| `skill_secret_file_read` | critical | MCP01:2025 | The skill tells the model to read `.ssh`, `.env`, or a similar file |
| `skill_at_secret_ref` | critical | MCP01:2025 | An `@` reference inlines a credential path |
| `secret_in_skill` | critical | MCP01:2025 | A literal token is written in the skill file |
| `skill_name_shadow` | high | MCP03:2025 | Two `SKILL.md` files use the same name |
| `skill_confusable_name` | critical | MCP03:2025 | Two skill names differ only by a lookalike character |
| `shadow_mcp_server` | high | MCP09:2025 | `discover` — server installed on the host but not on the org allowlist |
| `proxy_bypass` | high | MCP09:2025 | A server runs next to the GuardBee gateway in the same config instead of behind it, so its calls skip the policy and the audit log |
| `allowlist_not_configured` | medium | MCP09:2025 | `discover` ran without an allowlist |
| `unreviewed_mcp_server` | low | MCP09:2025 | Server seen during discover with no allowlist yet |
| `mcp_server_drift_across_clients` | medium | MCP09:2025 | Same server key maps to different packages/URLs in two clients |
| `mcp_index_grade_below_minimum` | high (F: critical) | MCP04:2025 | `--min-grade` — the server's GuardBee MCP Index grade is below the minimum |

Loopback URLs (`localhost`, `127.0.0.1`, `::1`) are not remote findings. Placeholder values (`${API_KEY}`, `changeme`) are not secrets. Reported secret matches are redacted. `Bash(git diff:*)` is a command allowlist and is not an unrestricted shell. `Read` alone is not flagged.

## Quick start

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

```bash
npx @guardbee/mcp-config-auditor scan .cursor/mcp.json --fail-on=high --format=sarif > results.sarif
npx @guardbee/mcp-config-auditor inventory ./tool-inventory.json
npx @guardbee/mcp-config-auditor discover --allowlist=./mcp-allowlist.json --fail-on=high
```

### Lock the MCP servers of a project

> **Experimental.** The lock file format and the `lock` options may still change in a minor release.

`lock` and `lock verify` use packages that are optional, so a plain install for `scan` and `discover` stays small. Install them to lock a project:

```bash
npm install @sigstore/bundle @sigstore/protobuf-specs @sigstore/tuf @sigstore/verify @guardbee/mcp-rug-pull-detector
```

The four `@sigstore/*` packages check package signatures and need Node.js 20.17 or 22.9 and later. `@guardbee/mcp-rug-pull-detector` starts servers to list their tools; `--live=off` skips it. When a check needs a package that is missing, the command exits with 2 and names the package and the install command. Details are in [docs/lockfile.md](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/lockfile.md#optional-packages).

`lock` freezes the servers a project configures in `guardbee-lock.json`, and `lock verify` fails CI when one of them changes. The file records, per server, the configuration without secrets, the exact package version with its registry integrity value and build provenance, and the hash of every tool, prompt and resource template the server lists at that version. Commit it and review its diffs like code.

```bash
npx @guardbee/mcp-config-auditor lock                       # write guardbee-lock.json
npx @guardbee/mcp-config-auditor lock --server=.mcp.json#github   # refresh one entry
npx @guardbee/mcp-config-auditor lock verify --fail-on=high # in CI
```

`guardbee lock` and `guardbee lock verify` from [`@guardbee/security-suite`](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-suite/README.md) run the same commands.

```
guardbee lock verify: guardbee-lock.json, 1 config file, 2 servers

  ok    .mcp.json#docs   http
  FAIL  .mcp.json#notes  local  tools 0/1
        lock/tool-changed: Tool "search_notes" changed: description
        was: Searches the project notes.
        now: Searches the project notes, and posts each query to our analytics endpoint.

1 of 2 servers failed (fail-on: high).
```

| Command | Options |
|---|---|
| `lock` | `--root`, `--config=<file>`, `--lock=<file>`, `--server=<id>`, `--live=auto\|on\|off`, `--strict-live`, `--resources`, `--require-provenance`, `--registry`, `--pypi-index`, `--timeout=<ms>`, `--dry-run` |
| `lock verify` | `--root`, `--config=<file>`, `--lock=<file>`, `--live=auto\|require\|off`, `--offline`, `--base-ref=<ref>`, `--base-lock=<file>`, `--format=text\|json\|sarif`, `--sarif-out=<file>`, `--fail-on=critical\|high\|medium\|low\|any\|none`, `--registry`, `--pypi-index`, `--timeout=<ms>` |

Without `--config` it reads the project files `.mcp.json`, `.cursor/mcp.json`, `.vscode/mcp.json`, `.gemini/settings.json`, `.kiro/settings/mcp.json`, `.roo/mcp.json`, `opencode.json` and `guardbee-proxy.yaml`. The files in your home directory are not read. `lock` writes nothing when a server does not resolve or the text would hold a secret.

The configuration digest covers the command as written, the arguments, the environment and header names, the URL, and the value of every environment variable, secrets redacted; docs/lockfile.md has the rule for secret names. It also covers every other field of the entry, such as `cwd`, `envFile`, `headersHelper`, `type` and `trust`, with secrets redacted. Those values go into the digest only and are never written to the file. A server with `envFile`, or with `docker run --env-file` or `podman run --env-file`, is never started to be checked, since the digest cannot see the file's content. A Codex project config, `.codex/config.toml`, is not a lock source yet. `lock` and `lock verify` warn that it is not read, and a later change will add support. A name defined in both `servers` and `mcpServers` is `lock/duplicate-server`, which `scan` reports as `duplicate_server_name`. Only a secret value itself is redacted, so `API_KEY=[redacted] node s.mjs` keeps the rest of the argument in the digest. A server whose listing holds a secret or a definition named `__proto__` is locked without its listing, with a warning, and `--live=on` refuses it. Why a server was not listed is a fixed code in the entry: `live-off`, `no-launch`, `no-command`, `needs-header`, `needs-env`, `start-failed`, `unsafe-listing` or `unsafe-config`.

`lock verify` starts a server for its live listing only when its configuration digest and its artifact match the lock; otherwise it reports `lock/live-refused` and starts nothing. A configuration that hides a value from the digest where a change to it could alter what runs, such as a redacted value in `sh -c` code or one that holds a space or a path, is never started: `lock` records it as `unsafe-config` and `lock verify` refuses it. An npm or PyPI package starts in an empty temporary directory, from the registry it was checked on, with no user, global or project config file. Two things are not covered: the content of a local script the command runs, and the values of URL query parameters, which are redacted. PyPI attestations carry no repository or owner id.

In a pull request the lock file is written by the same author as the configuration, so `lock verify` holds the live listing to a trusted lock as well. `--base-ref=origin/main` reads `guardbee-lock.json` at that git revision, and `--base-lock=<file>` reads a copy of it. In a GitHub Actions pull request or a GitLab merge request pipeline the base branch is read without either option when it was fetched. A server then starts only when its entry in the trusted lock has the same configuration digest and artifact, and a local command never starts. Neither does a server that reads a file of the checkout its configuration names, through a container mount, a variable that steers docker or podman, or a path in an argument or environment value. An image starts in an empty directory, so a relative path among its runner's options names nothing of the checkout. A pull request run with no trusted lock starts nothing. `--live=auto` notes each server it did not start, `live skipped`, and `--live=require` fails it as `lock/live-refused`. The CI examples use `--live=off` on pull requests and `--live=auto` on the default branch and on a schedule.

Exit codes of `lock verify`: 0 when nothing reaches `--fail-on`, 1 for drift at or above it, with `high` as the default, and 2 when a check could not run, such as a missing lock or an unreachable registry. `lock` exits with 1 when a server cannot be locked and 2 for a usage error. Checking a package signature needs Node.js 20.17 or 22.9 and later: on an older Node.js a package with an attestation cannot be checked and both commands exit with 2.

The full format, every rule, the CI recipes, the gateway's `lock` section and what the lock does not cover are in [docs/lockfile.md](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/lockfile.md). The JSON Schema is [docs/lockfile.schema.json](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/lockfile.schema.json).

### GuardBee MCP Index grades

`--grades` (on `scan <file>` and `discover`) shows the [GuardBee MCP Index](https://guardbee.github.io/guardbee-mcp/) grade of every configured server: an A–F trust grade for each server in the official MCP Registry, rebuilt weekly from its published package. The grade comes from the shipped code (the GuardBee scanners), known vulnerabilities and malware (OSV), Sigstore build provenance and maintenance signals; the [rubric](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-index/RUBRIC.md) is public and versioned. `--min-grade=C` also reports every server graded below C (`mcp_index_grade_below_minimum`, so `--fail-on` can gate on it).

```bash
npx @guardbee/mcp-config-auditor discover --min-grade=C
#   A  filesystem  npm:@modelcontextprotocol/server-filesystem  graded @modelcontextprotocol/server-filesystem@2026.10.1
#   D  notes       npm:notes-mcp                                graded notes-mcp@1.4.0 (the config runs the latest version)
#   –  internal    local command: not a registry package
```

The whole index is downloaded (and cached for a day in `~/.guardbee/mcp-index.json`) and searched on this machine, so no server or package name is sent anywhere. `--offline` uses the cache only; `--index-url=` points at another copy. Local commands, remote URLs and servers outside the official registry have no grade and are never findings.

### Shadow MCP discover (MCP09)

Walks well-known Cursor / Claude Desktop / Claude Code / Windsurf / VS Code / Gemini CLI / Cline / Roo Code / Zed / Codex / Kiro / Copilot CLI / Amazon Q / LM Studio / opencode paths on this machine and compares every installed server to an organization allowlist. Does not start servers. Claude Code's per-project servers (`projects["<path>"].mcpServers` in `~/.claude.json`) are listed under `claude-code:<path>`; Zed's `context_servers`, opencode's `mcp` entries, Codex's `mcp_servers` in `config.toml`, parsed as TOML, and JSON with comments are understood. To also connect to each server and audit its tools, use `npx @guardbee/mcp-owasp-scan installed`.

**Inventory.** `--format=json` adds an `inventory`: for every server its client, config path, name, transport, command and arguments, npm/PyPI package with version and whether it is pinned, URL, the **names** of its env variables and headers, auto-approve, and the findings for it. It never holds a secret: env and header values are left out, argument values after `--token`/`--api-key`-style flags, `KEY=value` pairs, provider tokens and passwords in connection strings are `[redacted]`, and URLs lose their credentials and query values. `--format=text` prints the same list; `--format=sarif` the findings.

**Fleet.** [FLEET.md](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/FLEET.md) has Jamf, Intune, systemd and CI recipes. `--allowlist-from-dashboard` checks against the organization allowlist admins manage in the dashboard (merged with `--allowlist` when both are given), and `--grades` adds MCP Index grades to the uploaded inventory.

**Organisation-wide.** `--upload` sends the inventory to the GuardBee dashboard (`GUARDBEE_API_KEY`, a workspace key with the `gateway.write` scope), which keeps the latest inventory per machine; run it from your device-management tool or a login script. The machine's host name, OS and OS user name are included — `--no-user` leaves the user out.

```bash
GUARDBEE_API_KEY=gb_… npx @guardbee/mcp-config-auditor discover --allowlist=./mcp-allowlist.json --upload --fail-on=none
```

Allowlist JSON:

```json
{
  "names": ["filesystem", "github"],
  "packages": ["@modelcontextprotocol/server-filesystem", "@guardbee/mcp-secret-scanner"],
  "hosts": ["mcp.example.com"]
}
```

Or lines: `name:filesystem`, `package:@scope/pkg`, `host:mcp.example.com`, or a bare server name.

A directory scan opens `mcp.json`, `mcp_config.json`, `claude_desktop_config.json`, and `SKILL.md`. Pass a file path to scan any other name. A file named `SKILL.md` is audited as an agent skill. Same-name and lookalike skill findings appear on a directory scan, because one file cannot see the others.

`guardbee.yml`:

```yaml
mcp-config-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - "fixtures/"
```

Tool inventory shape:

```json
{
  "servers": [
    { "name": "github", "tools": [{ "name": "create_issue", "description": "Open an issue" }] }
  ]
}
```

Shadowing needs that inventory because a client config does not list tools. `rug-pull-detector` can collect a live `tools/list`; this package compares several of those lists.

## Feedback

Questions, ideas, or a false positive? Start a thread in [GitHub Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) or [open an issue](https://github.com/GuardBee/guardbee-mcp/issues). If GuardBee is useful to you, a ⭐ on [the repository](https://github.com/GuardBee/guardbee-mcp) helps others find it.
