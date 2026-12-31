# @guardbee/mcp-server-auditor

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-server-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-server-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-server-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-server-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor/LICENSE)

Thinking of installing an MCP server, or writing one? This tool reads its source code and reports where input from the model reaches something dangerous: a shell, a database query, a file path or a web request. Works for TypeScript, JavaScript, Python and Go servers. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/server-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=server-auditor)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=server-auditor)

## Install

**Claude Code**

```bash
claude mcp add guardbee-mcp-server-auditor -- npx -y @guardbee/mcp-server-auditor
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-mcp-server-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-server-auditor"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-server-auditor scan ./src
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> I want to install the MCP server in ./some-mcp-server. Is its code safe?

For this file:

```ts
server.registerTool("run", { inputSchema: { command: z.string() } }, async (input) => {
  return execSync(input.command).toString();
});
```

You get a report like this one:

```
🔴 [CRITICAL] Tool handler passes raw tool input to a shell/process exec call (excessive-agency)
   File           : server.ts:2:10
   Match          : execSync(input.command
   Recommendation : […] Validate against a strict allowlist of commands/args instead of executing the parameter directly.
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

**Running commands and code**

| Finding | Severity | Meaning |
|---|---|---|
| `shell_exec_from_tool_input`, `python_shell_from_tool_input` | Critical | Tool input is passed to a shell or process |
| `go_shell_from_tool_input` | High or critical | The same in Go: critical through `sh -c`, high in an argument list |
| `eval_of_tool_input`, `python_eval_of_tool_input` | Critical | Tool input is run as code |
| `unrestricted_shell_tool_name`, `python_unrestricted_shell_tool_name` | High | A tool name such as `run_shell` or `execute_sql` promises unlimited access |

**Unchecked input**

| Finding | Severity | Meaning |
|---|---|---|
| `sql_injection_via_tool_input`, `python_sql_injection_via_tool_input`, `go_sql_injection_via_tool_input` | Critical | Tool input is pasted into a SQL query |
| `fs_write_from_raw_tool_input`, `python_fs_write_from_tool_input`, `go_fs_write_from_tool_input` | High | A file is written or deleted at a path taken from tool input |
| `ssrf_fetch_from_tool_input`, `python_ssrf_from_tool_input`, `go_ssrf_from_tool_input` | High | A request goes to an address taken from tool input, which can reach your internal network |
| `overly_permissive_tool_schema` | Medium | A parameter accepts anything (`z.any()`, `z.unknown()`) |

**Secrets and network**

| Finding | Severity | Meaning |
|---|---|---|
| `hardcoded_secret_in_tool_schema` | Critical | A credential is written into the tool definition as a default value |
| `full_env_exposed_to_tool_caller` | Critical | All environment variables are put into a tool result, not one by name |
| `permissive_cors_on_server` | Medium | Any website can call the server (wildcard CORS) |

In Python and Go files, input is followed through simple assignments, for example `command = f"du {directory}"`. File findings are left out when the handler checks the path against a base folder, and request findings when it checks a list of allowed hosts.

## Use it in CI

```yaml
name: mcp-server-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-server-auditor scan ./src --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`, `low`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--max-files=<n>` | `5000` | Stop after this many files |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
mcp-server-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limits

- Input that passes through helper functions or other files is not followed.
- Servers in Rust, Java, Kotlin, C# and other languages get only a few general checks.
- It looks for unsafe code, not for hidden instructions in tool descriptions. Use [tool-poisoning-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/tool-poisoning-scanner) for those.
- It matches patterns in the source and does not run your code. Review each finding before you act on it, and do not read a clean report as proof that the code is safe.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor/LICENSE) © GuardBee
