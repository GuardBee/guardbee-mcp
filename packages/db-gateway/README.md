# @guardbee/mcp-db-gateway

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/db-gateway/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/db-gateway/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/db-gateway/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/db-gateway/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/db-gateway/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/db-gateway/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/db-gateway/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-db-gateway.svg)](https://www.npmjs.com/package/@guardbee/mcp-db-gateway)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-db-gateway.svg)](https://www.npmjs.com/package/@guardbee/mcp-db-gateway)
[![Smithery](https://smithery.ai/badge/guardbee/mcp-db-gateway)](https://smithery.ai/servers/guardbee/mcp-db-gateway)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/db-gateway/LICENSE)

Lets an AI assistant work with your database without seeing everything in it. Your assistant asks this gateway instead of the database. The gateway masks personal data, allows only the tables you choose, limits how much can be read and keeps a log. It is read-only unless you decide otherwise.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/db-gateway?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=db-gateway)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=db-gateway)

## Install

**1. Try it with demo data.** No database needed:

```bash
claude mcp add guardbee-db-gateway -- npx -y @guardbee/mcp-db-gateway
```

**2. Connect your own database.** Write a small file that passes your connection to the gateway:

```bash
npm install @guardbee/mcp-db-gateway pg
```

```ts
// server.mjs
import { Pool } from "pg";
import { startStdioServer, createPgAdapter } from "@guardbee/mcp-db-gateway";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
await startStdioServer({}, createPgAdapter(pool));
```

Then add that file to your MCP client:

```bash
claude mcp add my-database --env DATABASE_URL=postgresql://readonly@localhost:5432/shop -- node /path/to/server.mjs
```

> The `npx` command by itself always serves demo data, even if `DATABASE_URL` is set. Your own database needs step 2.

| Database | Function | Pass it |
|---|---|---|
| PostgreSQL | `createPgAdapter` | `pg` `Pool` |
| MySQL | `createMysqlAdapter` | `mysql2/promise` pool |
| SQLite | `createSqliteAdapter` | `better-sqlite3` `Database` |
| MongoDB | `createMongoAdapter` | `mongodb` `Db` |
| Prisma | `createPrismaAdapter` | `PrismaClient` |

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Show me one user from the users table.

With the demo data you get this record, already masked:

```json
{
  "id": "user-1",
  "email": "ah***@example.com",
  "tcKimlik": "[REDACTED]",
  "firstName": "Ahmet",
  "phone": "530***67",
  "passwordHash": "[REDACTED]"
}
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Only the database whose connection you pass in. With an `http` audit log, also the address you set for it. |
| **Reads** | The tables you allow. |
| **Changes** | Nothing in the database, unless you turn on writing. With a `file` audit log, it writes that file. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

The assistant, and so its AI provider, sees the rows after masking. **Values that no rule covers are passed on**, such as the first name above. Also give the gateway a database user with as few rights as possible.

## Tools

| Tool | Use it to |
|---|---|
| `list_tables` | See which tables are available |
| `describe_table` | See a table's columns and how they are masked |
| `query_table` | Read rows |
| `query_audit_log` | See recent requests and refusals |
| `gateway_status` | See the active rules and limits |
| `insert_row` | Add a row. Only when writing is on |
| `update_row` | Change rows. Only when writing is on |
| `delete_row` | Delete rows. Only when writing is on |

## Choose what the AI may see

```ts
createServer({
  tableRules: [
    { table: "audit_logs", access: "deny" },
    { table: "orders", access: "allow", maxRows: 25 },
  ],
  fieldRules: [
    { field: "salary", strategy: "redact" },
    { field: "*Token*", strategy: "redact" },
  ],
  roles: [{ name: "ai-agent", allowTables: ["products", "orders"], maxRows: 10 }],
  activeRole: "ai-agent",
  audit: { enabled: true, sink: "file", filePath: "./audit.jsonl" },
}, adapter);
```

**Tables.** A table marked `deny` is closed to everyone. If a role has `allowTables`, it can use only those. The role is set with `activeRole` or the `GATEWAY_ROLE` variable. If that name is not in `roles`, the server does not start.

**Columns.** Common sensitive columns, such as national ID, IBAN, email, phone and password hashes, are masked from the start. The first rule that matches a column applies:

| `strategy` | Result |
|---|---|
| `redact` | `[REDACTED]` |
| `mask` | `ah***@example.com` |
| `hash` | A short SHA-256 code, the same for the same value |
| `allow` | The value unchanged |

**Free text.** Notes and descriptions can contain personal data too. `piiScan: { enabled: true, preset: "KVKK" }`, or `GATEWAY_PII_SCAN=KVKK`, also masks what it recognises inside text. It is off by default.

**Limits.** At most 50 rows per query, and 100 requests a minute of which 20 per table. Change them with `defaultMaxRows` and `rateLimit`.

**Log.** Every request is recorded, including refused ones. `audit.sink` sends the log to `console`, `file` or `http`. The assistant can read the latest 200 entries with `query_audit_log`; they are cleared on restart.

## Allow changes

Writing is off, and the writing tools are hidden, until you allow it in three places: for the gateway, for the table and for the role.

```ts
createServer({
  writesEnabled: true,
  maxAffectedRowsPerWrite: 10,
  tableRules: [{ table: "orders", access: "allow", write: { insert: true, update: true, delete: false } }],
  roles: [{ name: "ai-agent", allowTables: ["orders"], write: { insert: true, update: true, delete: false } }],
  activeRole: "ai-agent",
}, adapter);
```

Even then, the assistant cannot change masked columns, cannot update or delete without a filter, and is refused when a change would affect more than `maxAffectedRowsPerWrite` rows (10 by default). The log records which columns were written, not their values.

## Limits

- Masking depends on column names, plus `piiScan` for text. Check with `describe_table` before you use real data.
- It looks up rows by exact value. It does not run free SQL, joins or calculations.
- It is not a substitute for database permissions and backups.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/db-gateway/LICENSE) © GuardBee
