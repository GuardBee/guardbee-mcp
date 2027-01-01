import { describe, expect, it } from "vitest";
import { createPrismaAdapter } from "../adapters/prisma";
import { loadConfig, type GatewayConfig } from "../config";
import { GatewayPipeline } from "../gateway/pipeline";
import { TableNames } from "../table-names";
import { describeTableAccessError } from "../tools/db-tools";

const rows = [{ id: 1, note: "x" }];
const delegate = { findMany: async () => rows };
const prisma = createPrismaAdapter({ user: delegate, order: delegate, auditLog: delegate });

function pipelineFor(config: Partial<GatewayConfig>, adapter?: typeof prisma) {
  return new GatewayPipeline(loadConfig(config), new TableNames(adapter));
}

describe("a denied table under another spelling", () => {
  it.each(["secrets", "SECRETS", "Secrets"])("denies %s and never runs the query", async (table) => {
    let queried = false;
    const result = await pipelineFor({ tableRules: [{ table: "secrets", access: "deny" }] }).process("query_table", table, {}, async () => {
      queried = true;
      return rows;
    });
    expect("denied" in result).toBe(true);
    expect(queried).toBe(false);
  });

  it.each([
    ["user", "users"],
    ["users", "user"],
    ["audit_logs", "auditLog"],
    ["auditLog", "audit_logs"],
  ])("Prisma: a rule for %s denies %s", async (rule, asked) => {
    const pipeline = pipelineFor({ tableRules: [{ table: rule, access: "deny" }] }, prisma);
    expect("denied" in (await pipeline.process("query_table", asked, {}, rows))).toBe(true);
    expect(describeTableAccessError(loadConfig({}), pipeline, asked)).not.toBeNull();
  });

  it("covers a role's denyTables", async () => {
    const pipeline = pipelineFor({ activeRole: "r", roles: [{ name: "r", denyTables: ["user"] }] }, prisma);
    expect("denied" in (await pipeline.process("query_table", "users", {}, rows))).toBe(true);
    expect(pipeline.filterTables(["user", "order"])).toEqual(["order"]);
  });
});

describe("what grants access stays exact", () => {
  it("a role's allowTables does not open a table whose name differs in case", async () => {
    const pipeline = pipelineFor({ activeRole: "r", roles: [{ name: "r", allowTables: ["users"] }] });
    expect("denied" in (await pipeline.process("query_table", "users", {}, rows))).toBe(false);
    expect("denied" in (await pipeline.process("query_table", "Users", {}, rows))).toBe(true);
  });

  it("a write grant does not reach a table whose name differs in case", async () => {
    const pipeline = pipelineFor({ writesEnabled: true, tableRules: [{ table: "orders", access: "allow", write: { insert: true, update: false, delete: false } }] });
    expect("denied" in (await pipeline.authorizeWrite("insert_row", "orders", "insert", undefined, { a: 1 }))).toBe(false);
    expect("denied" in (await pipeline.authorizeWrite("insert_row", "ORDERS", "insert", undefined, { a: 1 }))).toBe(true);
  });

  it("an exact rule wins over one that differs in case", async () => {
    const pipeline = pipelineFor({ tableRules: [{ table: "Users", access: "deny" }, { table: "users", access: "allow" }] });
    expect("denied" in (await pipeline.process("query_table", "users", {}, rows))).toBe(false);
  });
});

describe("limits and masking under another spelling", () => {
  it("applies a table's field rule and row limit", async () => {
    const result = await pipelineFor({
      fieldRules: [{ table: "orders", field: "note", strategy: "redact" }],
      tableRules: [{ table: "orders", access: "allow", maxRows: 1 }],
    }).process("query_table", "ORDERS", {}, [...rows, ...rows]);
    expect(result).toMatchObject({ rows: [{ note: "[REDACTED]" }], truncated: true });
  });

  it("counts every spelling against one table limit", async () => {
    const pipeline = pipelineFor({ rateLimit: { enabled: true, windowMs: 60_000, maxRequests: 100, maxRequestsPerTable: 1, maxWrites: 20, maxWritesPerTable: 5 } });
    expect("denied" in (await pipeline.process("query_table", "orders", {}, rows))).toBe(false);
    expect("denied" in (await pipeline.process("query_table", "ORDERS", {}, rows))).toBe(true);
  });
});

describe("Prisma values", () => {
  const seen: unknown[] = [];
  const client = {
    user: { findMany: async () => [], create: async (a: unknown) => (seen.push(a), {}), updateMany: async () => ({ count: 0 }), deleteMany: async () => ({ count: 0 }) },
    _runtimeDataModel: { models: { User: { fields: [{ name: "settings", kind: "scalar" }, { name: "orders", kind: "object" }] } } },
  };
  const adapter = createPrismaAdapter(client);

  it.each([{ passwordHash: { startsWith: "a" } }, { user: { passwordHash: { startsWith: "a" } } }, { OR: [{ id: 1 }] }])("refuses the filter %j", async (filter) => {
    await expect(adapter.query("user", filter, 1)).rejects.toThrow(/only exact scalar values/);
    await expect(adapter.update!("user", filter, { a: 1 })).rejects.toThrow(/only exact scalar values/);
    await expect(adapter.delete!("user", filter)).rejects.toThrow(/only exact scalar values/);
  });

  it("refuses a nested write, and takes an object for a Json column", async () => {
    await expect(adapter.insert!("user", { orders: { create: { total: 1 } } })).rejects.toThrow(/nested writes/);
    await expect(adapter.insert!("user", { unknown: { create: {} } })).rejects.toThrow(/nested writes/);
    await expect(adapter.update!("user", { id: 1 }, { orders: { create: {} } })).rejects.toThrow(/nested writes/);
    await adapter.insert!("user", { settings: { theme: "dark" } });
    expect(seen).toEqual([{ data: { settings: { theme: "dark" } } }]);
  });
});
