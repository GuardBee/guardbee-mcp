# @guardbee/mcp-vector-store-scanner

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/vector-store-scanner/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/vector-store-scanner/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/vector-store-scanner/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/vector-store-scanner/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/vector-store-scanner/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/vector-store-scanner/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/vector-store-scanner/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-vector-store-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-vector-store-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-vector-store-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-vector-store-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/vector-store-scanner/LICENSE)

AI apps often keep company documents in a vector database, and those databases are easy to leave open. This tool connects to yours without a password and reports what a stranger could read. Works with Weaviate, Qdrant, Chroma, Elasticsearch, OpenSearch, Redis and PostgreSQL (pgvector). Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/vector-store-scanner?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=vector-store-scanner)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=vector-store-scanner)

## Install

**Claude Code**

```bash
claude mcp add guardbee-vector-store-scanner -- npx -y @guardbee/mcp-vector-store-scanner
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-vector-store-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-vector-store-scanner"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-vector-store-scanner scan qdrant.internal --type=qdrant
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Can anyone read our Qdrant database at qdrant.internal without a password?

The answer names the database it found, whether it could be reached, and each thing it could read without a password.

## Access and privacy

| | |
|---|---|
| **Connects to** | Only the host you name. It can be on your private network, because that is where these databases usually are. |
| **Reads** | From the database: status, collection names and, if it is open, one stored record to prove it. From your computer: `guardbee.yml` when you use the CLI. |
| **Changes** | Nothing. It sends read requests only, and never sends or guesses a password. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

**Only check systems you own or are allowed to test.**

## Tools

| Tool | Use it to |
|---|---|
| `scan_endpoint` | Check one database |
| `list_patterns` | See the supported databases and checks |

## What it finds

| Finding | Severity | Meaning |
|---|---|---|
| `weaviate_unauthenticated_data`, `qdrant_unauthenticated_data`, `es_unauthenticated_data` | Critical | Stored documents can be read without a password |
| `redis_unauthenticated`, `postgres_unauthenticated` | Critical | The database accepts a connection without a password |
| `weaviate_unauthenticated_schema`, `qdrant_unauthenticated_collections`, `chroma_unauthenticated_collections`, `es_unauthenticated_indices` | High | The names of collections or indexes can be read |
| `weaviate_unauthenticated_meta`, `qdrant_unauthenticated_info`, `chroma_unauthenticated_heartbeat`, `es_unauthenticated_info` | Medium | The server answers strangers with its version or status |
| `postgres_no_tls` | Medium | The database does not offer an encrypted connection |
| `postgres_probe_inconclusive` | Low | The database answered in an unexpected way, so check it by hand |

## Use it in CI

```yaml
name: vector-store-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-vector-store-scanner scan staging-qdrant.example.com --type=qdrant --tls --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`, `low`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--type=<name>` | `auto` | `weaviate`, `qdrant`, `chroma`, `elasticsearch` (also for OpenSearch), `redis` or `postgres` |
| `--port=<n>` | usual port | Port to connect to |
| `--tls` | off | Use HTTPS |
| `--timeout-ms=<n>` | `4000` | How long to wait for each answer |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
vector-store-scanner:
  fail-on: high
  timeout-ms: 4000
```

## Limits

- For Chroma it checks collection names, not the documents themselves.
- Milvus is not supported.
- It checks access without a password. It does not test whether a valid key can do too much.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/vector-store-scanner/LICENSE) © GuardBee
