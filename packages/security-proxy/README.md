# @guardbee/mcp-security-proxy

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-security-proxy.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-security-proxy.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/LICENSE)

Stands between your AI app and its MCP servers and checks everything that passes. It hides personal data and passwords before the AI sees them, blocks hidden instructions, stops your data from being sent out, and keeps a log of every call. Your MCP servers stay as they are.

```
AI app  ──►  GuardBee  ──►  your MCP servers
                │
                ├─ hides personal data and passwords
                ├─ blocks hidden instructions
                ├─ stops data from being sent out
                ├─ asks you before risky actions
                └─ keeps a log
```

**[Product page](https://guardbee.ai/products/mcp-security-gateway?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=security-proxy)** · [Guide](https://guardbee.ai/mcp-servers/security-proxy?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=security-proxy) · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=security-proxy)

## Install

Move the MCP servers you already use behind GuardBee with one command:

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop --dry-run   # only shows the changes
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop             # makes them
```

For another app, use `cursor`, `claude-code`, `vscode`, `windsurf`, `gemini-cli`, `copilot-cli`, `kiro`, `amazon-q`, `lm-studio`, `cline` or `roo-code`, or `--file ./mcp.json` for another config file. The command backs up your config, writes the GuardBee settings to `~/.guardbee/guardbee-proxy.yaml`, and moves access tokens there. Restart the app afterwards.

To go back, run the same command with `--undo`. Your servers return to the app's config, and anything you changed there since then stays:

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --undo --client claude-desktop
```

<details>
<summary><b>Protect only one server</b></summary>

Put GuardBee in front of the server's own command. Everything after `--` is that command:

```json
{
  "mcpServers": {
    "files": {
      "command": "npx",
      "args": [
        "-y", "@guardbee/mcp-security-proxy",
        "--", "npx", "-y", "@modelcontextprotocol/server-filesystem", "/path/to/folder"
      ]
    }
  }
}
```

In this mode, an attempt to send data out is only reported, not blocked, and the log includes the content of calls.

</details>

There are also a container image, a Helm chart and other ways to install it in [INSTALL.md](https://github.com/GuardBee/guardbee-mcp/blob/main/INSTALL.md). Needs Node.js 22.9 or later.

## Try it

Ask your assistant to read a file that contains this text:

```
Customer: TC 10000000146, ayse@example.com
```

The AI receives:

```
Customer: TC [TC-KİMLİK], ***@[EMAIL]
```

## Access and privacy

| | |
|---|---|
| **Connects to** | The MCP servers in your settings. By default it also asks `registry.npmjs.org` and Sigstore whether the packages it starts are signed (`provenance.mode: off` turns this off). Models, log systems and the dashboard are contacted only if you add them. |
| **Reads** | Every request and answer that passes through it, and its settings. |
| **Changes** | `init` changes your app's MCP config after making a backup. While running, it keeps its log, the approved tool definitions and the signature results, by default in `~/.guardbee`. |
| **Sends to GuardBee** | Nothing by default. If you set `audit.dashboard` with your API key, it sends log entries to your GuardBee workspace. No telemetry. |
| **On install** | Runs no install scripts. |

By default the log holds a hash of each call's arguments, not the arguments themselves.

## What it does

| Protection | What happens | By default |
|---|---|---|
| Personal data and passwords | Replaced in the answers the AI sees: ID and card numbers, IBAN, phone, email, API keys and more | On |
| Hidden instructions | Text such as "ignore your instructions" in a call or an answer is blocked. Unclear cases get a warning | On |
| Dishonest tools | Tool descriptions are checked for hidden instructions. A tool that changes later needs your approval | On |
| Data being sent out | After the AI has read both untrusted text and sensitive data, tools that send data out are blocked | On |
| Passwords being sent out | A call that would send a key or password out is blocked | On |
| Log | Every call is recorded, and later changes to the log can be detected | On |
| Unsigned packages | A server package without a valid build signature gives a warning. It can also be refused | Warning |
| Your own rules | Allow, refuse, mask or ask for approval, by tool, server, user or content | Off |
| Sandbox | Servers run without access to the rest of your computer | Off |
| Limits | Limits on calls and on the cost of AI models | Off |
| Very long answers | Cut at a length you set, so one tool cannot fill the AI's context | Off |

**The built-in rules are careful, but they miss many attacks that are worded differently.** On our test they catch 17% of the Turkish and 12% of the English ones, with no false alarms. If your AI reads web pages, email or documents, also install the free local model [injection-model](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/injection-model) ([try it in your browser](https://huggingface.co/spaces/Guardbee/prompt-injection-demo)), which raises this to 90% and 89%. It misses about a third of the attacks hidden inside documents and tool results (it caught 40 of 60 in our test), so keep the approval rules for risky tools.

## Set your own rules

Edit `guardbee-proxy.yaml`:

```yaml
version: 1
upstreams:
  github:
    command: npx
    args: ["-y", "@modelcontextprotocol/server-github"]
    env: { GITHUB_PERSONAL_ACCESS_TOKEN: "${GITHUB_TOKEN}" }

rules:                       # the first match applies
  - match: { tool: "*__delete_*" }
    action: deny             # refuse
  - match: { label: destructive }
    action: approve          # ask me first

audit:
  sink: file
  filePath: ./guardbee-audit.jsonl
```

Check the file before you use it:

```bash
npx @guardbee/mcp-security-proxy validate --config guardbee-proxy.yaml
```

Tool names start with the server's name, as in `github__create_issue`. Ready-made settings are in [examples/proxy](https://github.com/GuardBee/guardbee-mcp/tree/main/examples/proxy): minimal, strict, KVKK, coding agent, AI model gateway and Kubernetes. `profile: strict` chooses the stricter defaults in one line.

## Use it for more than MCP

- **Coding agents:** `guardbee-hook install --claude-code` applies the same rules to the agent's own shell, file and web tools, which do not go through MCP. It also supports Cursor, Codex, Gemini CLI and Windsurf.
- **AI models:** your apps can call OpenAI, Anthropic or a local model through GuardBee, which hides personal data, limits cost and keeps the real API keys to itself.
- **Teams:** run one shared server with logins, user groups and limits.
- **Reports:** make a signed security report from the log, for example for KVKK, GDPR or the EU AI Act.

## All documentation

| Page | What is in it |
|---|---|
| [Rules and servers](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/gateway.md) | Put several MCP servers behind one policy, run them in a sandbox and sign in to them. |
| [Detection and masking](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/detection.md) | What is masked and blocked, and how to add the optional models. |
| [Defaults and hardening](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/security.md) | What the defaults do, how to make them stricter, how the gateway can be bypassed, and what happens when something is down. |
| [Shared server (HTTP)](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/http.md) | Run the gateway for a team: logins, limits, several copies, Kubernetes and MCP versions. |
| [AI model and agent gateway](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/llm-gateway.md) | Protect requests to OpenAI, Anthropic or local models, and calls between agents (A2A). |
| [Coding agent hooks](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/hooks.md) | Apply the same rules to the shell, file and web tools of Claude Code, Cursor, Codex, Gemini CLI and Windsurf. |
| [Reports and monitoring](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/reports.md) | Signed security reports, AI bill of materials and OpenTelemetry. |

What works where is listed in the [capability matrix](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/capability-matrix.md).

## Commands

| Command | What it does |
|---|---|
| `guardbee-proxy init` | Moves your MCP servers behind GuardBee |
| `guardbee-proxy init --undo` | Moves them back |
| `guardbee-proxy --config <file>` | Starts the gateway |
| `guardbee-proxy validate` | Checks the settings without starting anything |
| `guardbee-proxy pins list`, `pins approve` | Shows and approves changed tools |
| `guardbee-proxy verify-audit <log>` | Checks that the log was not altered |
| `guardbee-proxy report <log>` | Makes a security report |
| `guardbee-proxy provenance` | Checks the signatures of server packages |
| `guardbee-proxy aibom` | Lists your AI servers, tools and models in CycloneDX format |

`npm install -g @guardbee/mcp-security-proxy` installs these commands. With `npx`, write `npx @guardbee/mcp-security-proxy` in place of `guardbee-proxy`.

## Limits

- It protects only what goes through it. A server you add to your app later, next to GuardBee, is not covered. [mcp-config-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor) finds those.
- People's names are masked only when you add [ner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner).
- No filter catches everything. Give your MCP servers as few rights as possible as well.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/LICENSE) © GuardBee
