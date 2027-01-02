# @guardbee/mcp-token-optimizer

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-token-optimizer.svg)](https://www.npmjs.com/package/@guardbee/mcp-token-optimizer)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer/LICENSE)

Finds out why your Claude Code limit runs out so fast, and helps you fix it. The usual reason is a long conversation: Claude reads all of it again with every message. This tool points out sessions that have grown too large, unused MCP servers and forgotten sessions, and can put your usage in the status line. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/token-optimizer?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=token-optimizer)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=token-optimizer)

## Install

**Claude Code**

```bash
claude mcp add guardbee-token-optimizer -- npx -y @guardbee/mcp-token-optimizer
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-token-optimizer": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-token-optimizer"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-token-optimizer report
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Why am I using so many Claude Code tokens?

You get a report like this one:

```
🔴 [HIGH] This session's context is 334k tokens
   Each further message here re-reads it.
   → Run /compact here once this task is done

🟠 [MEDIUM] 1 MCP server(s) unused in the last 7 days
   old-gateway (local, ~/code/legacy-app)
   → disable_mcp_servers (dry run first); restore_mcp_servers brings them back
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Nothing for reports. `measure_mcp_definitions` starts or contacts the MCP servers in your Claude Code settings to measure their tools. |
| **Reads** | Claude Code's settings and session logs under `~/.claude` and `~/.claude.json`, `.mcp.json` in your project, and the list of running programs (`ps`). |
| **Changes** | Only what you ask for: Claude Code settings, and stopping sessions. **Every change is shown first and is made only when you confirm it** (`--apply`). Settings files are backed up to `~/.guardbee/token-optimizer/backups` first. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

Your assistant sees the report, which contains project names and token counts, not the text of your chats.

## Tools

| Tool | Use it to |
|---|---|
| `optimize_report` | See what uses the most tokens and what to do about it |
| `list_sessions` | See the Claude Code sessions that are running |
| `stop_sessions` | Stop forgotten sessions |
| `audit_mcp_servers` | See how much each MCP server is used |
| `disable_mcp_servers` | Turn off servers you do not use |
| `restore_mcp_servers` | Turn them on again |
| `measure_mcp_definitions` | Measure how many tokens each server's tool list takes |
| `install_statusline` | Show usage in the status line |
| `uninstall_statusline` | Remove it |
| `install_hooks` | Get a warning when a session grows too large |
| `uninstall_hooks` | Remove the warnings |

A stopped session is not lost: `claude --resume` opens it again. The session you are working in is never stopped.

## Show usage in the status line

```
Opus 5.5 · ctx 314k/1M (~1.6%/msg) · 5h 42% ↻2h30m → 100% at 13:55 · 7d 18%
session 42 calls · in 310k · out 67k · cache 96% · subagents 12% · ~4.7% of a 5h limit
```

The first line shows the size of the conversation and what the next message will cost, then your 5-hour and 7-day limits, when the 5-hour one resets, and when you will reach it at this pace. `--detail` adds the second line, about the session.

```bash
npm i -g @guardbee/mcp-token-optimizer
guardbee-token-optimizer install-statusline --detail           # only shows the change
guardbee-token-optimizer install-statusline --detail --apply
```

It uses no tokens. A status line you already have is kept unless you add `--force`. Installing the package globally makes it faster than `npx`.

## Get a warning in time

```bash
guardbee-token-optimizer install-hooks --apply
```

You see a message when a conversation passes 200,000 tokens (`--threshold`), or when a single tool result adds more than 10,000 (`--tool-threshold`). Only you see it; it does not use tokens.

## Commands

| Command | What it does |
|---|---|
| `report` | The report above |
| `sessions` | Running sessions |
| `stop <pid>` or `stop --idle-hours 6` | Stop sessions |
| `mcp` | MCP servers and how much they are used |
| `disable <scope> <name>`, `restore <scope> <name>` | Turn a server off or on. The scope is `user`, `local`, `project` or `plugin` |
| `measure-mcp` | Measure the tool lists |

`report` and `mcp` take `--hours N` to choose how far back to look.

`stop`, `disable`, `restore` and every `install` or `uninstall` command need `--apply` to make the change. `--lang tr` switches the status line and warnings to Turkish.

## Limits

- It works with Claude Code only.
- Changes apply to new sessions. Close and reopen the ones that are running.
- Connectors added on claude.ai are listed, but you have to turn them off there.
- Sessions cannot be listed or stopped on Windows.
- To find out whether another device uses your plan, use [claude-usage-guard](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard).

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer/LICENSE) © GuardBee
