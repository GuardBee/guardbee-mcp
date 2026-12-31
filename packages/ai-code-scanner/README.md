# @guardbee/mcp-ai-code-scanner

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ai-code-scanner/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ai-code-scanner/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ai-code-scanner/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ai-code-scanner/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ai-code-scanner/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ai-code-scanner/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ai-code-scanner/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-ai-code-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-ai-code-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-ai-code-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-ai-code-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ai-code-scanner/LICENSE)

Finds common security mistakes in code that calls an LLM: running the model's answer as code, shipping an AI key to the browser, putting personal data in a prompt, or giving an agent a shell. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/ai-code-scanner?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=ai-code-scanner)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=ai-code-scanner)

## Install

**Claude Code**

```bash
claude mcp add guardbee-ai-code-scanner -- npx -y @guardbee/mcp-ai-code-scanner
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-ai-code-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-ai-code-scanner"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-ai-code-scanner scan ./src
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Scan ./src for unsafe use of AI models.

For this file:

```ts
const completion = await openai.chat.completions.create({ model, messages });
eval(completion.choices[0].message.content);
```

You get a report like this one:

```
🔴 [CRITICAL] LLM output passed to eval()/Function() (output-handling)
   File           : chat.ts:2:1
   Match          : eval(completion.choices[0].message.content
   Recommendation : Executing model output as code lets a prompt injection become arbitrary code execution. Never eval() a completion; parse it as data with strict validation.
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Nothing. It works offline. |
| **Reads** | The text, files and folders you point it at, your custom rules in `.guardbee/rules/`, and `guardbee.yml` when you use the CLI. It skips `node_modules`, `.git`, build output, binary files and files over 1 MB. |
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

**API keys in the browser**

| Finding | Severity | Meaning |
|---|---|---|
| `openai_dangerously_allow_browser` | Critical | `dangerouslyAllowBrowser` is on, so your OpenAI key reaches every visitor |
| `client_bundled_ai_api_key` | Critical | An AI key uses a `NEXT_PUBLIC_`, `VITE_` or `REACT_APP_` variable, which ends up in the browser bundle |

**Trusting the model's output**

| Finding | Severity | Meaning |
|---|---|---|
| `eval_llm_output` | Critical | The model's answer is run as code |
| `exec_llm_output` | Critical | The model's answer is passed to a shell command |
| `llm_output_dangerously_set_inner_html` | High | The model's answer is rendered as raw HTML, which allows script injection (XSS) |
| `llm_json_no_validation` | Medium | The model's JSON is parsed but not checked against a schema |

**Agents with too much power**

| Finding | Severity | Meaning |
|---|---|---|
| `excessive_agency_tool_name` | High | An agent tool can run shell commands or arbitrary code |
| `unbounded_agent_loop` | Medium | An agent loop has no visible limit, so it can run up costs |

**Prompts**

| Finding | Severity | Meaning |
|---|---|---|
| `pii_field_in_llm_prompt` | High | An email, national ID, card number or similar field goes straight into a prompt |
| `unsanitized_input_in_system_prompt` | Medium | User input is mixed into the system prompt |

## Add your own rules

Field names that carry sensitive data differ in every project. Put JSON files in `.guardbee/rules/` and they run together with the built-in checks, in the CLI and in the MCP server:

```json
{
  "id": "kvkk_musteri_tc_no",
  "name": "musteriTcNo interpolated into a prompt",
  "category": "data-privacy",
  "pattern": "musteriTcNo",
  "flags": "gi",
  "severity": "high",
  "recommendation": "Mask the national ID before it enters the prompt."
}
```

A file can hold one rule or a list. `category` is one of `client-exposure`, `output-handling`, `excessive-agency`, `data-privacy`, `prompt-injection`, `cost-control`. `pattern` is a JavaScript regular expression. A rule that is invalid or reuses an existing ID is skipped, with a message on stderr. To keep the rules elsewhere, set `rules-dir` in `guardbee.yml`.

## Use it in CI

```yaml
name: ai-code-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-ai-code-scanner scan ./src --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`, `low`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--max-files=<n>` | `5000` | Stop after this many files |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
ai-code-scanner:
  fail-on: high
  max-files: 5000
  rules-dir: .guardbee/rules
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limits

- It does not look for leaked secrets in general. Use [secret-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner) for that.
- It matches patterns in the source and does not run your code. Review each finding before you act on it, and do not read a clean report as proof that the code is safe.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ai-code-scanner/LICENSE) © GuardBee
