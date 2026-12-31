# @guardbee/mcp-agent-graph-auditor

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/agent-graph-auditor/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/agent-graph-auditor/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/agent-graph-auditor/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/agent-graph-auditor/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/agent-graph-auditor/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/agent-graph-auditor/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/agent-graph-auditor/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-agent-graph-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-agent-graph-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-agent-graph-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-agent-graph-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/agent-graph-auditor/LICENSE)

In a multi-agent system, an agent with only harmless tools can still run a shell command if it may delegate to an agent that has one. This tool reads your LangGraph, CrewAI or AutoGen (Python) code, maps which agent can reach which tool, and reports the dangerous paths. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/agent-graph-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=agent-graph-auditor)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=agent-graph-auditor)

## Install

**Claude Code**

```bash
claude mcp add guardbee-agent-graph-auditor -- npx -y @guardbee/mcp-agent-graph-auditor
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-agent-graph-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-agent-graph-auditor"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-agent-graph-auditor scan ./agents
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Which of my agents in ./agents can reach a shell, directly or through another agent?

For this file:

```python
researcher = Agent(role="Researcher", tools=[web_search_tool], allow_delegation=True)
ops = Agent(role="Ops Engineer", tools=[shell_tool], allow_delegation=False)
crew = Crew(agents=[researcher, ops], tasks=[])
```

You get a report like this one:

```
🔴 [CRITICAL] Transitive excessive agency: reaches shell_tool (process-execution)
   Path           : Researcher → Ops Engineer → shell_tool

🔴 [CRITICAL] Direct excessive agency: reaches shell_tool (process-execution)
   Path           : Ops Engineer → shell_tool
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Nothing. It works offline. |
| **Reads** | Python (`.py`) files you point it at, plus `guardbee.yml` when you use the CLI. It skips `node_modules`, `.git`, build output and files over 1 MB. |
| **Changes** | Nothing. It reports problems and leaves your files as they are. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

Your assistant sees the report, including the short code excerpts in it, so those reach the model you use, like any other tool result.

## Tools

| Tool | Use it to |
|---|---|
| `scan_text` | Check Python code you paste |
| `scan_file` | Check one `.py` file |
| `scan_directory` | Check every `.py` file in a folder |
| `list_patterns` | See which tool names count as dangerous |

## What it finds

| Finding | Severity | Meaning |
|---|---|---|
| `Code`, `execution` | Critical | Tools that run code |
| `Process`, `execution` | Critical | Shell and terminal tools |
| `Credentials`, `access` | Critical | Tools that read secrets |
| `Filesystem`, `write` | High | Tools that write or delete files |
| `Network` | Medium | Tools that make arbitrary network requests |

A **direct** finding means the agent holds the tool itself; its severity is the one in the table. A **transitive** finding means it reaches the tool through another agent and is always critical, because nobody chose to give that agent the tool.

## Supported frameworks

| Framework | How paths are found | Reliability |
|---|---|---|
| LangGraph | `add_node` and `add_edge` calls | High: the graph is written in the code |
| CrewAI | Tools, `allow_delegation` and crew membership | Estimated from how the framework behaves |
| AutoGen / ag2 | `GroupChat` members, `code_execution_config`, `register_function` | Estimated; every member of a group chat is assumed to reach every other |

## Use it in CI

```yaml
name: agent-graph-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-agent-graph-auditor scan ./agents --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--max-files=<n>` | `2000` | Stop after this many files |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
agent-graph-auditor:
  fail-on: high
  max-files: 2000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limits

- Each file is analysed on its own. A crew that uses agents defined in another file is not connected to them.
- Tools are judged by name. A `search_tool` that runs a shell inside is missed.
- JavaScript and TypeScript agents are not supported yet.
- It matches patterns in the source and does not run your code. Review each finding before you act on it, and do not read a clean report as proof that the code is safe.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/agent-graph-auditor/LICENSE) © GuardBee
