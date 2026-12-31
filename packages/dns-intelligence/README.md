# @guardbee/mcp-dns-intelligence

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dns-intelligence/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dns-intelligence/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dns-intelligence/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dns-intelligence/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dns-intelligence/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dns-intelligence/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dns-intelligence/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-dns-intelligence.svg)](https://www.npmjs.com/package/@guardbee/mcp-dns-intelligence)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-dns-intelligence.svg)](https://www.npmjs.com/package/@guardbee/mcp-dns-intelligence)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dns-intelligence/LICENSE)

Checks a domain's DNS settings from the outside: can someone send email in your name, is a forgotten subdomain open to takeover, do the name servers answer correctly? You get a grade from A to F and a suggested fix for each problem. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/dns-intelligence?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=dns-intelligence)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=dns-intelligence)

## Install

**Claude Code**

```bash
claude mcp add guardbee-dns-intelligence -- npx -y @guardbee/mcp-dns-intelligence
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-dns-intelligence": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-dns-intelligence"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-dns-intelligence check example.com
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Is anything wrong with the DNS and email settings of guardbee.ai?

You get a report like this one:

```
DNS Intelligence Report: guardbee.ai
Grade B (88/100; 1 medium, 2 low)

SPF: v=spf1 include:_spf.google.com ~all
  all-mechanism: ~all | DNS lookups: 1/10 including nested includes

DMARC: v=DMARC1; p=quarantine; […]
  policy: quarantine | pct: 100%

DKIM keys found: google (rsa 2048-bit), resend (rsa 1024-bit)
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Your DNS resolver, the domain's own name servers, `dns.google` (DNSSEC) and the domain's HTTPS address. A subdomain search also asks the public certificate logs `crt.sh` and `api.certspotter.com`, and sends one request to each subdomain it checks. `--no-http`, `--no-ct` and `--no-ns-probe` turn these off. |
| **Reads** | `guardbee.yml` when you use the CLI. |
| **Changes** | Nothing. It suggests records; you add them at your DNS provider. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

The services above see the domain name you check. **Search for subdomains only on domains you own or are allowed to test.**

## Tools

| Tool | Use it to |
|---|---|
| `enumerate_dns` | Check one domain in full, with a grade |
| `audit_domains` | Compare up to 20 domains |
| `check_email_security` | Check only SPF, DMARC and DKIM, with fixes |
| `enumerate_subdomains` | Find subdomains and those open to takeover |
| `check_takeover` | Check subdomains you name |
| `lookup_dns` | Look up one kind of record |

## What it finds

**SPF: who may send email for you**

| Finding | Severity | Meaning |
|---|---|---|
| `SPF_MISSING` | Medium or high | There is no SPF record. High when the domain receives email |
| `SPF_PERMISSIVE_ALL` | Critical | `+all` allows any server in the world to send as you |
| `SPF_NEUTRAL_ALL` | High | `?all` does not reject anyone |
| `SPF_NO_ALL` | Medium | The record does not say what to do with other senders |
| `SPF_DUPLICATE`, `SPF_INCLUDE_DUPLICATE` | High | There is more than one record, so receivers ignore them |
| `SPF_TOO_MANY_LOOKUPS`, `SPF_TOO_MANY_VOID_LOOKUPS`, `SPF_INCLUDE_LOOP`, `SPF_INCLUDE_MISSING` | High | The record is too long, loops or points to nothing, so receivers treat it as broken |
| `SPF_AT_LOOKUP_LIMIT`, `SPF_INCLUDE_UNRESOLVED`, `SPF_PTR` | Low | The record works but is at the limit, could not be fully checked, or uses an outdated option |

**DMARC: what happens to fake email**

| Finding | Severity | Meaning |
|---|---|---|
| `DMARC_MISSING`, `DMARC_NO_POLICY`, `DMARC_INVALID_POLICY`, `DMARC_MULTIPLE` | High | There is no valid DMARC record |
| `DMARC_POLICY_NONE`, `DMARC_SUBDOMAINS_NONE` | Medium | Fake email is reported but still delivered, for the domain or its subdomains |
| `DMARC_PCT_LOW`, `DMARC_NO_RUA` | Low | The policy covers only some email, or nobody receives the reports |

**DKIM: signatures on your email**

| Finding | Severity | Meaning |
|---|---|---|
| `DKIM_KEY_WEAK` | High | The key is shorter than 1024 bits |
| `DKIM_KEY_1024`, `DKIM_KEY_INVALID`, `DKIM_NOT_FOUND` | Medium | The key is short (1024 bits), unreadable, or none was found under the usual names |
| `DKIM_TESTING` | Low | The key is in test mode |

**Receiving email**

| Finding | Severity | Meaning |
|---|---|---|
| `MX_UNRESOLVABLE` | High | A mail server has no address |
| `MTA_STS_MX_MISMATCH` | High | The encryption policy leaves out a mail server, so some senders cannot deliver |
| `MTA_STS_POLICY_UNREACHABLE`, `MTA_STS_POLICY_INVALID`, `MTA_STS_MULTIPLE`, `MTA_STS_NO_ID` | Medium | The encryption policy is missing or wrong, so it is ignored |
| `MTA_STS_MISSING`, `MTA_STS_TESTING`, `MTA_STS_MODE_NONE`, `MTA_STS_MAX_AGE_SHORT` | Low | Encryption of incoming mail is not enforced |
| `TLSRPT_MISSING`, `TLSRPT_INVALID`, `TLSRPT_MULTIPLE` | Low | You will not be told about encryption problems |

**Name servers**

| Finding | Severity | Meaning |
|---|---|---|
| `DOMAIN_NOT_FOUND` | High | The domain does not exist |
| `NS_AXFR_ALLOWED` | High | Anyone can download the full list of your DNS records |
| `NS_LAME`, `NS_UNRESOLVABLE`, `NS_MISSING` | High | A name server is missing, has no address or does not answer for the domain |
| `NS_OPEN_RESOLVER`, `NS_SINGLE` | Medium | A name server answers questions for anyone, or there is only one |
| `NS_SOA_SERIAL_MISMATCH` | Low | The name servers have different versions of your records |

**DNSSEC and certificates**

| Finding | Severity | Meaning |
|---|---|---|
| `DNSSEC_BROKEN` | Critical | The signature is wrong, so many people cannot reach the domain |
| `DNSSEC_NO_DS`, `DNSSEC_WEAK_ALGORITHM` | Medium | DNSSEC is half set up or uses an outdated method |
| `DNSSEC_DISABLED`, `DNSSEC_DS_SHA1` | Low | DNSSEC is off, or uses only an old SHA-1 digest |
| `CAA_UNKNOWN_CRITICAL` | High | A rule stops every certificate authority |
| `CAA_BLOCKS_CURRENT_CA` | Medium | Your next certificate renewal will fail |
| `CAA_MISSING` | Low | Any certificate authority may issue for the domain |

A report can also contain notes without a severity effect: `DKIM_KEY_REVOKED`, `SPF_MACROS`.

One critical finding makes the grade F; the best grade is C with a high finding and B with a medium one.

## Forgotten subdomains

A subdomain that still points to a deleted cloud service can sometimes be claimed by a stranger, who then runs a site under your name.

```bash
npx @guardbee/mcp-dns-intelligence subdomains example.com
npx @guardbee/mcp-dns-intelligence takeover old.example.com shop.example.com
```

| Result | Meaning |
|---|---|
| Takeover possible (`SUBDOMAIN_TAKEOVER`) | Anyone can claim the name, for example on AWS S3, Azure, Elastic Beanstalk or Surge.sh, or because the target domain is not registered |
| Verify manually | The service is gone, but the provider may ask for proof of ownership, for example GitHub Pages, Heroku, Netlify or Vercel |
| Stale (`SUBDOMAIN_STALE_CNAME`) | The target is gone and only its owner could bring it back. Delete the record |

## Use it in CI

```yaml
name: dns-intelligence
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-dns-intelligence check example.com --fail-on=high
      - run: npx -y @guardbee/mcp-dns-intelligence subdomains example.com
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `high` | Fail on findings at this severity or above: `critical`, `high`, `medium`, `low`, `info` |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--no-http` | off | Do not contact websites |
| `--no-ct` | off | Do not use the certificate logs |
| `--no-ns-probe` | off | Do not question the name servers directly |
| `--concurrency=<n>` | `20` | Subdomains to check at the same time |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

`subdomains` returns `1` when a takeover is possible.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
dns-intelligence:
  fail-on: high
  concurrency: 20
  domains:
    - example.com
    - example.org
```

## Limits

- DKIM keys can have any name. It tries the common ones; give yours to the MCP tool as `dkimSelectors`.
- A subdomain search finds names in public logs and a short word list, not every name.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dns-intelligence/LICENSE) © GuardBee
