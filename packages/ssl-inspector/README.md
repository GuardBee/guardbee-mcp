# @guardbee/mcp-ssl-inspector

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ssl-inspector/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ssl-inspector/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ssl-inspector/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ssl-inspector/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ssl-inspector/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ssl-inspector/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ssl-inspector/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-ssl-inspector.svg)](https://www.npmjs.com/package/@guardbee/mcp-ssl-inspector)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-ssl-inspector.svg)](https://www.npmjs.com/package/@guardbee/mcp-ssl-inspector)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ssl-inspector/LICENSE)

Check a site's TLS setup from your AI assistant or your CI: is the certificate valid, when does it expire, and does the server still accept old protocols or weak ciphers? Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/ssl-inspector?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=ssl-inspector)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=ssl-inspector)

## Install

**Claude Code**

```bash
claude mcp add guardbee-ssl-inspector -- npx -y @guardbee/mcp-ssl-inspector
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-ssl-inspector": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-ssl-inspector"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-ssl-inspector inspect example.com
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Is guardbee.ai's certificate valid, and does the server accept anything outdated?

You get a report like this one (shortened):

```
┌─ guardbee.ai:443
│  Protocol  : TLSv1.3
│  Chain     : depth=3 valid=yes
│  Accepts   : TLS 1.2, TLS 1.3
│  Validity  : Dec  4 12:55:54 2026 GMT → Mar  4 12:55:53 2027 GMT (expires in 71 days)
│  HSTS      : enabled (max-age=63072000, includeSubdomains)
│  ⚠️  2 issue(s) found:
│    [LOW] The server does not staple an OCSP response (clients must ask the CA themselves)
│    [LOW] No CAA DNS record: any certificate authority may issue certificates for this domain
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Only the hosts you name, plus your DNS resolver. It makes TLS handshakes and one HTTPS `HEAD` request to read the HSTS header. |
| **Reads** | `guardbee.yml` in the current folder or up to four folders above it, when you use the CLI. |
| **Changes** | Nothing, on your machine or on the server it checks. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

The MCP server refuses private addresses such as `localhost`, `10.0.0.0/8` and `192.168.0.0/16`, even when a public name resolves to one, so nobody can use it to reach into your network. To check internal services, set `GUARDBEE_SSL_ALLOW_PRIVATE=1` in the server's `env`. Cloud metadata addresses are always refused. The CLI can reach private addresses without the setting, because you run it yourself.

## Tools

| Tool | Use it to |
|---|---|
| `inspect_ssl` | Check one host in full: certificate, protocols, ciphers and HSTS |
| `inspect_ssl_bulk` | Check several hosts at once |
| `check_cert_expiry` | See when the certificates of several hosts expire |
| `get_cert_info` | Read one certificate's details: names, issuer, serial number, fingerprint |

A normal connection only shows the best protocol both sides support, so a server that *also* accepts TLS 1.0 looks fine. `inspect_ssl` therefore makes about eight extra handshakes, each offering one outdated option. `inspect_ssl_bulk` skips them unless you ask for them with `probes: true`.

## What it finds

**Certificate**

| Finding | Severity | Meaning |
|---|---|---|
| `CERT_EXPIRED` | Critical | The certificate has expired |
| `CERT_EXPIRY_CRITICAL` | Critical | Less than 7 days left |
| `CERT_EXPIRY_SOON` | High | Less than 21 days left. Automatic renewal usually happens at 30, so it is probably failing |
| `CERT_EXPIRY_WARN` | Medium | Less than 30 days left |
| `HOSTNAME_MISMATCH` | Critical | The certificate is for another name |
| `CERT_REVOKED` | Critical | The issuer has revoked it |
| `CERT_SELF_SIGNED` | High | Browsers will not trust it |
| `CERT_CHAIN_INCOMPLETE` | High | The server does not send its intermediate certificate |
| `CERT_CHAIN_INVALID` | High | The chain fails for another reason |
| `WEAK_KEY` | High or critical | RSA under 2048 bits (critical under 1024) or EC under 256 |
| `WEAK_SIGNATURE` | High | Signed with SHA-1 or MD5 |
| `CERT_NO_SAN` | Medium | The certificate lists no host names |

**Server configuration**

| Finding | Severity | Meaning |
|---|---|---|
| `OBSOLETE_PROTOCOL` | Critical | Uses SSLv2 or SSLv3 |
| `DEPRECATED_PROTOCOL` | High | Accepts TLS 1.0 or 1.1 |
| `WEAK_CIPHER` | High or critical | Accepts NULL, EXPORT or RC4 (critical) or 3DES (high) |
| `WEAK_CIPHER_STRENGTH` | High | The negotiated cipher uses a key under 128 bits |
| `WEAK_DH` | High or critical | Diffie-Hellman group under 2048 bits (critical under 1024) |
| `NO_FORWARD_SECRECY` | Medium | Accepts RSA key exchange, so a stolen key can decrypt recorded traffic |
| `NO_HSTS` | Medium | Browsers are not told to always use HTTPS |
| `HSTS_SHORT_MAX_AGE` | Low | HSTS lasts less than 180 days |
| `NO_TLS13` | Low | TLS 1.3 is not supported |
| `NO_OCSP_STAPLING` | Low | Clients must ask the issuer about revocation themselves |
| `NO_CAA` | Low | Any certificate authority may issue for the domain |

**Connection**

| Finding | Severity | Meaning |
|---|---|---|
| `CONNECTION_ERROR`, `TIMEOUT` | High | The host could not be checked |
| `ADDRESS_REFUSED` | High | The address is private or reserved, so no connection was made |

## Use it in CI

```yaml
name: Certificates
on:
  schedule:
    - cron: "0 9 * * 1" # Mondays at 09:00

jobs:
  tls:
    runs-on: ubuntu-latest
    steps:
      - run: npx -y @guardbee/mcp-ssl-inspector inspect example.com api.example.com --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `high` | Fail on findings at this severity or above: `critical`, `high`, `medium`, `low` |
| `--port=<n>` | `443` | Port for hosts given without one. `example.com:8443` also works |
| `--no-probes` | off | Skip the extra handshakes |
| `--format=json` | `text` | Machine-readable output |

`expiry` instead of `inspect` checks only the dates. Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
ssl-inspector:
  fail-on: high
  hosts:
    - example.com
    - api.example.com
```

## Limits

- It checks TLS on the ports you name. It does not scan for open ports or test the application behind them.
- Node.js 22 cannot offer 3DES, RC4 or EXPORT ciphers, so it cannot test for them. The report lists these under `Not tested` instead of calling them safe.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ssl-inspector/LICENSE) © GuardBee
