import type { DbAdapter } from "./types";

/**
 * Compares a table name from a tool call with one from the policy. A database
 * may open one table under several spellings (SQLite and some MySQL hosts
 * ignore case, the Prisma adapter takes "users" for the model "user"), so
 * comparing the strings would let another spelling walk past a rule.
 *
 * `same`: certainly one table; what grants access uses it.
 * `maybeSame`: also when only the case differs; what restricts access uses it,
 * so a database that ignores case cannot be used to get around a restriction.
 */
export class TableNames {
  constructor(private readonly adapter?: Pick<DbAdapter, "canonicalTable">) {}

  canonical(table: string): string {
    return this.adapter?.canonicalTable?.(table) ?? table;
  }

  /** One key for every spelling, for counters. */
  key(table: string): string {
    return this.canonical(table).toLowerCase();
  }

  same(a: string, b: string): boolean {
    return a === b || this.canonical(a) === this.canonical(b);
  }

  maybeSame(a: string, b: string): boolean {
    return this.key(a) === this.key(b);
  }

  /** The rule for a table: the one that names it, or else one whose name differs only in case. */
  find<T extends { table: string }>(rules: readonly T[], table: string): T | undefined {
    return rules.find((r) => this.same(r.table, table)) ?? rules.find((r) => this.maybeSame(r.table, table));
  }
}
