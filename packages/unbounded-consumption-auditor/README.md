# @guardbee/mcp-unbounded-consumption-auditor

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/unbounded-consumption-auditor/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/unbounded-consumption-auditor/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/unbounded-consumption-auditor/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/unbounded-consumption-auditor/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/unbounded-consumption-auditor/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/unbounded-consumption-auditor/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/unbounded-consumption-auditor/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-unbounded-consumption-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-unbounded-consumption-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-unbounded-consumption-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-unbounded-consumption-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/unbounded-consumption-auditor/LICENSE)

An agent stuck in a loop can spend a lot of money before anyone notices. This tool finds LLM code with no limit on loops, retries, output length, waiting time or number of calls. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/unbounded-consumption-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=unbounded-consumption-auditor)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=unbounded-consumption-auditor)

## Install

**Claude Code**

```bash
claude mcp add guardbee-unbounded-consumption-auditor -- npx -y @guardbee/mcp-unbounded-consumption-auditor
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-unbounded-consumption-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-unbounded-consumption-auditor"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-unbounded-consumption-auditor scan ./src
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Could anything in ./src run up a huge LLM bill?

For this file:

```python
executor = AgentExecutor(agent=agent, tools=tools, max_iterations=None)
```

You get a report like this one:

```
🟠 [HIGH] LangChain AgentExecutor max_iterations explicitly disabled (disabled-safety-limit)
   File           : agent.py:1:52
   Match          : max_iterations=None
   Recommendation : […] Set an explicit, small integer instead (and consider max_execution_time as a second, time-based bound).
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Nothing. It works offline. |
| **Reads** | The text, files and folders you point it at, plus `guardbee.yml` when you use the CLI. It skips `node_modules`, `.git`, build output, binary files and files over 1 MB. |
| **Changes** | Nothing. It reports problems and leaves your files as they are. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

Your assistant sees the report, including the short code excerpts in it, so those reach the model you use, like any other tool result.

## Tools

| Tool | Use it to |
|---|---|
| `scan_text` | Check a piece of code you paste |
| `scan_file` | Check one file |
| `scan_directory` | Check a folder and everything in it |
| `list_patterns` | See every check it knows |

## What it finds

**Loops**

| Finding | Severity | Meaning |
|---|---|---|
| `langchain_max_iterations_disabled` | High | LangChain's loop limit is switched off with `max_iterations=None` |
| `openai_agents_max_turns_disabled` | High | The OpenAI Agents SDK turn limit is switched off with `max_turns=None` |
| `unbounded_tool_calling_loop` | Medium | A `while true` loop runs tool calls with no visible limit |
| `unbounded_retry_loop` | Medium | A failed LLM call is retried forever |

**Single calls**

| Finding | Severity | Meaning |
|---|---|---|
| `openai_chat_completion_missing_max_tokens` | Medium | An OpenAI chat call sets no output limit (`max_tokens` or `max_completion_tokens`) |
| `raw_http_call_to_llm_endpoint_missing_timeout` | Medium | A direct HTTP call to an LLM API has no timeout |
| `mcp_tool_billable_call_no_rate_limit` | Medium | An MCP tool makes paid LLM calls and shows no rate limit |

These cover **OWASP LLM10:2025, Unbounded Consumption**. Anthropic calls are not checked for an output limit because the SDK already requires `max_tokens`, and official SDK clients are not checked for timeouts because they have a default.

## Use it in CI

```yaml
name: unbounded-consumption-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-unbounded-consumption-auditor scan ./src --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`, `low`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--max-files=<n>` | `5000` | Stop after this many files |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
unbounded-consumption-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limits

- It looks at the code near each loop or call. Limits set in a shared client, another file or an API gateway are not seen.
- LangGraph's `recursion_limit` is not checked.
- It matches patterns in the source and does not run your code. Review each finding before you act on it, and do not read a clean report as proof that the code is safe.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/unbounded-consumption-auditor/LICENSE) © GuardBee
