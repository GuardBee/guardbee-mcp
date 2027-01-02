# @guardbee/mcp-claude-usage-guard

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-claude-usage-guard.svg)](https://www.npmjs.com/package/@guardbee/mcp-claude-usage-guard)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/LICENSE)

Shows where your Claude plan limit goes, and tells you when something other than this computer is using it. Your 5-hour and 7-day limits are shared by every device and app signed in to your account, so a forgotten script or a shared login can use them up without you noticing. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/claude-usage-guard?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=claude-usage-guard)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=claude-usage-guard)

## Install

**Claude Code**

```bash
claude mcp add guardbee-claude-usage-guard -- npx -y @guardbee/mcp-claude-usage-guard
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-claude-usage-guard": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-claude-usage-guard"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-claude-usage-guard dashboard
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Show my Claude usage. Is all of it coming from this computer?

You get a report like this one:

```
PLAN (whole account, all devices) · read 0m ago
  5-hour  █████░░░░░░░░░░░░░░░░░░░  22%  resets in 2h 19m · 11.6 pt/hour · ~49% at reset
  7-day   ██░░░░░░░░░░░░░░░░░░░░░░  10%  resets in 12h 39m · 4.0 pt/day · ~12% at reset

SESSION 850f3194 · my-app · claude-opus-5-6
  context 296k · last call 96k (~0.8%) · 75 calls · length 1h 44m
  weighted 2.9M · 25.5% of a 5-hour limit · cache hit 96%
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Nothing. It works offline. |
| **Reads** | Claude Code's own files: the plan meters and account in `~/.claude.json`, and the session logs in `~/.claude/projects`. It also asks the system who is logged in to this computer (`who`). |
| **Changes** | It saves plan readings in `~/.guardbee/claude-usage-guard`. It adds hooks to `~/.claude/settings.json` only when you ask for them, after making a backup. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

Your assistant sees the report, which contains project names, session IDs and token counts, not the text of your chats.

## Tools

| Tool | Use it to |
|---|---|
| `usage_dashboard` | See everything at once: limits, current session, tokens, top models and projects |
| `detect_foreign_usage` | Find out whether something else uses your plan |
| `usage_report` | See usage by session, day, project or model |
| `plan_forecast` | See whether you will reach the limit before it resets |
| `account_status` | See which account is signed in, and its limits |
| `install_hooks` | Record readings automatically and get a warning. Shows the change first |
| `uninstall_hooks` | Remove the hooks |

## Watch it live

```bash
npx @guardbee/mcp-claude-usage-guard dashboard --watch        # updates every 10 seconds
npx @guardbee/mcp-claude-usage-guard dashboard --hours 168    # last 7 days
npx @guardbee/mcp-claude-usage-guard report --by project
```

`--session <id>` shows one session in the dashboard, `--lang tr` switches to Turkish, `--json` prints the data.

## Get a warning automatically

One reading is not enough to notice a pattern. Hooks record a reading when a Claude Code session starts and after each answer, and show a message when usage appears that this computer cannot explain:

```bash
npx @guardbee/mcp-claude-usage-guard install-hooks                    # only shows the change
npx @guardbee/mcp-claude-usage-guard install-hooks --notify --apply   # makes it, with desktop notifications
npx @guardbee/mcp-claude-usage-guard uninstall-hooks --apply
```

Your own hooks stay as they are. The status line of [token-optimizer](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer) gives a reading with every message.

## How it decides

It compares how much the account's limit moved with how much Claude Code used on this computer in the same time. If the limit moves while this computer is idle, or much more than its own use explains, the usage came from somewhere else.

**That is not always another person.** Your own chats on claude.ai, the desktop app and your phone share the same limit. If you do not recognise the usage, sign out of all devices in your Claude account settings and change your password.

`detect` returns exit code `2` when other usage is likely.

## Limits

- It sees only Claude Code on this computer. It can tell that something else used the plan, but not which device or person.
- Token costs are estimates based on public prices. Percentages of your limit become more accurate as readings are collected.
- The plan meters come from an internal Claude Code file. If Claude Code changes it, that part stops working and the report says so.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/LICENSE) © GuardBee
