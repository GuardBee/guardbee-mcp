import { describe, expect, it } from "vitest";
import { evaluatePolicy, evaluateTopicRules, globFinds, type PolicyRule } from "../gateway/policy.js";

const ctx = (args: Record<string, unknown>) => ({ tool: "db__query", upstream: "db", labels: [], tainted: false, args });
const action = (rules: PolicyRule[], args: Record<string, unknown>, fallback: "allow" | "deny" = "allow") => evaluatePolicy(rules, fallback, ctx(args)).action;

describe("a restriction on arguments", () => {
  const drop: PolicyRule[] = [{ match: { args: { sql: "*DROP TABLE*" } }, action: "deny" }];
  const to: PolicyRule[] = [{ match: { args: { to: "*@evil.example" } }, action: "deny" }];

  it.each(["SELECT 1; DROP TABLE users", "SELECT 1;\nDROP TABLE users", "drop table users", "x\r\nDrop Table users\n"])("denies %j", (sql) => {
    expect(action(drop, { sql })).toBe("deny");
  });

  it.each([[["a@evil.example"]], [["ok@example.com", "a@evil.example"]], [[["a@evil.example"]]], ["A@EVIL.EXAMPLE"]])("denies the recipient %j", (value) => {
    expect(action(to, { to: value })).toBe("deny");
  });

  it("looks into lists of objects along the path", () => {
    const rules: PolicyRule[] = [{ match: { args: { "mail.to": "*@evil.example" } }, action: "deny" }];
    expect(action(rules, { mail: [{ to: "ok@example.com" }, { to: ["a@evil.example"] }] })).toBe("deny");
    expect(action([{ match: { args: { "to.1": "b" } }, action: "deny" }], { to: ["a", "b"] })).toBe("deny");
  });

  it("matches a number or boolean sent as text", () => {
    expect(action([{ match: { args: { force: true } }, action: "deny" }], { force: "true" })).toBe("deny");
    expect(action([{ match: { args: { id: 7 } }, action: "deny" }], { id: "7" })).toBe("deny");
  });

  it("leaves other values alone", () => {
    expect(action(drop, { sql: "SELECT 1" })).toBe("allow");
    expect(action(drop, { other: "DROP TABLE users" })).toBe("allow");
    expect(action(to, { to: ["ok@example.com"] })).toBe("allow");
    expect(action([{ match: { args: { "a.constructor": "*" } }, action: "deny" }], { a: {} })).toBe("allow");
  });
});

describe("a loose match never opens anything", () => {
  it("allow needs the exact value", () => {
    const rules: PolicyRule[] = [{ match: { args: { command: "git *" } }, action: "allow" }];
    expect(action(rules, { command: "git status" }, "deny")).toBe("allow");
    for (const command of ["git status\nrm -rf /", "GIT status", ["git status"]]) expect(action(rules, { command }, "deny")).toBe("deny");
  });

  it.each(["warn", "mask", "approve"] as const)("%s does not replace a later deny or the default deny", (weaker) => {
    const rule: PolicyRule = { match: { args: { table: "salaries" } }, action: weaker };
    expect(action([rule, { match: {}, action: "deny" }], { table: "SALARIES" })).toBe("deny");
    expect(action([rule], { table: "SALARIES" }, "deny")).toBe("deny");
    expect(action([rule, { match: {}, action: "allow" }], { table: "SALARIES" })).toBe(weaker);
  });

  it("keeps the masking of both rules", () => {
    const rules: PolicyRule[] = [
      { match: { args: { table: "salaries" } }, action: "approve" },
      { match: {}, action: "mask", mask: { fields: ["iban"] } },
    ];
    expect(evaluatePolicy(rules, "allow", ctx({ table: "Salaries" }))).toEqual({ action: "approve", ruleId: "rules[0]", mask: true, maskFields: ["iban"] });
  });

  it("an exact match still ends the search", () => {
    const rules: PolicyRule[] = [
      { match: { args: { table: "salaries" } }, action: "warn" },
      { match: {}, action: "deny" },
    ];
    expect(action(rules, { table: "salaries" })).toBe("warn");
  });
});

it("topic rules read their arguments the same way", () => {
  const rules: PolicyRule[] = [{ match: { topic: "ma", args: { to: "*@evil.example" } }, action: "deny" }];
  expect(evaluateTopicRules(rules, { ...ctx({ to: ["A@evil.example"] }), topics: ["ma"] })?.action).toBe("deny");
  expect(evaluateTopicRules(rules, { ...ctx({ to: ["a@ok.example"] }), topics: ["ma"] })).toBeNull();
});

describe("globFinds", () => {
  it.each([
    ["*", "", true],
    ["a?c", "aXC", true],
    ["a?c", "ac", false],
    ["*ab*ab", "abxab", true],
    ["*ab*ab", "abx", false],
    ["a.c", "abc", false],
    ["", "a", false],
  ])("%j over %j → %s", (glob, text, found) => expect(globFinds(glob, text)).toBe(found));

  it("stays fast on a long argument", () => {
    const started = performance.now();
    expect(globFinds("*push*push*--force*x", "push".repeat(250_000))).toBe(false);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
