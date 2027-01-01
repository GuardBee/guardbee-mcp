---
"@guardbee/mcp-db-gateway": minor
---

Security: table rules, role limits, field masking and rate limits now apply to every name that opens the same table (another letter case, or the plural and snake_case names the Prisma adapter accepts), and a denied table is no longer queried before the check. The Prisma adapter takes only plain values in a filter, like the MongoDB adapter: operator objects (`{ startsWith: … }`), relation filters and nested writes are refused; Json columns still take objects. A custom adapter that opens a table under more than one name should implement the new optional `canonicalTable`.
