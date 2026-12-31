# @guardbee/mcp-oauth-auditor

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/oauth-auditor/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/oauth-auditor/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/oauth-auditor/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/oauth-auditor/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/oauth-auditor/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/oauth-auditor/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/oauth-auditor/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-oauth-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-oauth-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-oauth-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-oauth-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/oauth-auditor/LICENSE)

Checks the login and token code of an MCP server for the OAuth mistakes that the MCP specification warns about, such as accepting a token meant for another service or passing the user's token on to one. Works for TypeScript, JavaScript, Python and Go. It can also test a running server. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/oauth-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=oauth-auditor)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=oauth-auditor)

## Install

**Claude Code**

```bash
claude mcp add guardbee-oauth-auditor -- npx -y @guardbee/mcp-oauth-auditor
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-oauth-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-oauth-auditor"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-oauth-auditor scan ./src
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Review the OAuth code in ./src against the MCP security guidance.

For this file:

```ts
app.get("/files", async (req, res) => {
  const r = await fetch("https://api.example.com/files", { headers: { Authorization: req.headers.authorization } });
});
```

You get a report like this one:

```
🔴 [CRITICAL] Incoming Authorization header forwarded unchanged to a downstream request (token-passthrough)
   File           : oauth.ts:2:19
   Match          : fetch("https://api.example.com/files", { headers: { Authorization: req.headers.authorization
   Recommendation : […] Exchange it for a token scoped to the downstream service instead of relaying the original.
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Nothing while scanning code. The `probe` command connects only to the address you type, and an assistant cannot start it. |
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

**Tokens**

| Finding | Severity | Meaning |
|---|---|---|
| `token_passthrough_to_downstream`, `python_token_passthrough_to_downstream`, `go_token_passthrough_to_downstream`, `token_passthrough_via_variable` | Critical | The user's token is sent on, unchanged, to another service |
| `missing_audience_validation`, `python_missing_audience_validation`, `go_missing_audience_validation` | High | A token is accepted without checking that it was issued for this server |
| `python_audience_verification_disabled`, `go_oidc_client_id_check_skipped` | High | That check is explicitly switched off |
| `hardcoded_oauth_client_secret`, `go_hardcoded_oauth_client_secret` | High | The OAuth client secret is written in the code |

**Login flow**

| Finding | Severity | Meaning |
|---|---|---|
| `oauth_discovery_ssrf`, `python_oauth_discovery_ssrf`, `go_oauth_discovery_ssrf` | Critical | The login provider's settings are fetched from an address the caller controls |
| `auth_url_opened_via_shell`, `go_auth_url_opened_via_shell` | Critical | A login address is opened through a shell command, which can run other commands |
| `auth_url_scheme_not_validated` | High | A login address is opened without checking its scheme, so `javascript:` or `file:` would work |
| `loose_redirect_uri_validation`, `python_loose_redirect_uri_validation`, `go_loose_redirect_uri_validation` | High | The return address is compared by its beginning or a part of it instead of in full |
| `missing_pkce_on_auth_request` | High | The login request does not use PKCE, which OAuth 2.1 requires |
| `predictable_state_handle`, `python_predictable_state_handle`, `go_predictable_state_handle` | High | The `state` or session value can be guessed (random number without security, time or counter) |
| `state_handle_not_bound_to_user` | Medium | A session value is looked up without checking that it belongs to the caller |
| `missing_iss_validation` | Medium | A login code is exchanged without checking which provider sent it (RFC 9207) |

**Local and HTTP servers**

| Finding | Severity | Meaning |
|---|---|---|
| `local_http_server_unauthenticated` | High | An HTTP MCP server accepts requests without a login |
| `missing_host_origin_check` | Medium | The `Host` and `Origin` headers are not checked, so a website can reach a local server (DNS rebinding) |
| `listen_all_interfaces` | Medium | The server listens on `0.0.0.0`, so other machines on the network can reach it |

## Test a running server

```bash
npx @guardbee/mcp-oauth-auditor probe http://127.0.0.1:3000/mcp
```

This checks whether an HTTP MCP server answers without a login (`probe_unauthenticated_access`) and whether it accepts a foreign `Host` (`probe_dns_rebinding_host_accepted`) or `Origin` (`probe_foreign_origin_accepted`). It sends only `initialize` requests and no credentials, and closes any session it opens. Public addresses are refused unless you add `--allow-public`; only do that for servers you are allowed to test.

## Use it in CI

```yaml
name: oauth-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-oauth-auditor scan ./src --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--max-files=<n>` | `5000` | Stop after this many files |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
oauth-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limits

- Each file is checked on its own. A check made in another file, such as login middleware, is not seen.
- It knows the common libraries: jsonwebtoken-style calls, PyJWT, python-jose, authlib, golang-jwt, go-oidc and x/oauth2. Others are matched only when their code looks alike.
- It matches patterns in the source and does not run your code. Review each finding before you act on it, and do not read a clean report as proof that the code is safe.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/oauth-auditor/LICENSE) © GuardBee
