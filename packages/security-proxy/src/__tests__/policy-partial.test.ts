import { describe, expect, it } from "vitest";
import { evaluatePolicy, evaluatePolicyPartial, type PolicyAction, type PolicyContext, type PolicyInput, type PolicyRule } from "../gateway/policy.js";
import type { Label } from "../gateway/labels.js";

const ctx: PolicyContext = {
  tool: "mail__send",
  upstream: "mail",
  labels: ["egress"],
  tainted: false,
  args: { to: "ceo@rival.example", cc: "me@corp.example" },
  user: "alice",
  groups: ["sales"],
  topics: ["salaries"],
};

const rules: PolicyRule[] = [
  { id: "no-rival-mail", match: { tool: "mail__*", args: { to: "*@rival.example" } }, action: "deny" },
  { id: "sales-approve", match: { group: "sales", label: "egress" }, action: "approve" },
  { id: "mask-salaries", match: { topic: "salaries" }, action: "mask", mask: { fields: ["amount"] } },
  { id: "tainted-warn", match: { session: "tainted" }, action: "warn" },
];

describe("evaluatePolicyPartial", () => {
  it("returns the evaluatePolicy decision when nothing is unknown", () => {
    for (const context of [ctx, { ...ctx, args: { to: "bob@corp.example" } }, { ...ctx, labels: [], args: {}, topics: [] }]) {
      expect(evaluatePolicyPartial(rules, "allow", context)).toEqual({
        outcomes: [evaluatePolicy(rules, "allow", context)],
        actions: [evaluatePolicy(rules, "allow", context).action],
        certain: true,
        unknownInputs: [],
      });
    }
  });

  it("keeps going past a rule that depends on unknown arguments", () => {
    const result = evaluatePolicyPartial(rules, "allow", { ...ctx, unknown: ["args"] });
    expect(result.outcomes).toEqual([
      { action: "deny", ruleId: "no-rival-mail" },
      { action: "approve", ruleId: "sales-approve" },
    ]);
    expect(result.actions).toEqual(["deny", "approve"]);
    expect(result.certain).toBe(false);
    expect(result.unknownInputs).toEqual(["args"]);
  });

  it("widens to the default when every candidate rule is undecided", () => {
    const result = evaluatePolicyPartial(rules, "allow", { ...ctx, unknown: ["args", "groups", "topics", "tainted"] });
    expect(result.outcomes.map((o) => o.ruleId ?? "default")).toEqual(["no-rival-mail", "sales-approve", "mask-salaries", "tainted-warn", "default"]);
    expect(result.unknownInputs).toEqual(["args", "groups", "tainted", "topics"]);
    expect(result.outcomes[2]).toEqual({ action: "mask", ruleId: "mask-salaries", maskFields: ["amount"] });
  });

  it("is certain when a known field already rules the unknown rule out", () => {
    // The tool glob fails, so the unknown arguments do not matter
    const result = evaluatePolicyPartial(rules, "allow", { ...ctx, tool: "db__query", unknown: ["args"] });
    expect(result).toEqual({ outcomes: [{ action: "approve", ruleId: "sales-approve" }], actions: ["approve"], certain: true, unknownInputs: [] });
  });

  it("is certain when a surely matching rule comes before the unknown ones", () => {
    const first: PolicyRule[] = [{ match: { upstream: "mail" }, action: "warn" }, ...rules];
    expect(evaluatePolicyPartial(first, "allow", { ...ctx, unknown: ["args", "groups"] })).toMatchObject({
      outcomes: [{ action: "warn", ruleId: "rules[0]" }],
      certain: true,
    });
  });

  it("ignores the values in unknown fields", () => {
    const blind = { ...ctx, args: undefined, groups: undefined, unknown: ["args", "groups"] as PolicyInput[] };
    expect(evaluatePolicyPartial(rules, "allow", blind)).toEqual(evaluatePolicyPartial(rules, "allow", { ...ctx, unknown: ["args", "groups"] }));
  });

  it("treats an unknown user like any other unknown field", () => {
    const byUser: PolicyRule[] = [{ id: "admins", match: { user: "admin-*" }, action: "allow" }];
    expect(evaluatePolicyPartial(byUser, "deny", { ...ctx, user: undefined }).outcomes).toEqual([{ action: "deny" }]);
    expect(evaluatePolicyPartial(byUser, "deny", { ...ctx, unknown: ["user"] }).actions).toEqual(["allow", "deny"]);
  });
});

// --- Property checks over generated policies ---

/** mulberry32: a small seeded PRNG, so a failure reproduces from the seed. */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LABELS: Label[] = ["untrusted", "sensitive", "egress", "destructive"];
const ACTIONS: PolicyAction[] = ["allow", "deny", "mask", "warn", "approve"];
const INPUTS: PolicyInput[] = ["args", "groups", "topics", "tainted", "user"];

function generator(seed: number) {
  const random = prng(seed);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!;
  const maybe = (p: number) => random() < p;
  const subset = <T>(items: readonly T[], p: number) => items.filter(() => maybe(p));

  const rule = (): PolicyRule => {
    const match: PolicyRule["match"] = {};
    if (maybe(0.4)) match.tool = pick(["mail__*", "mail__send", "db__query", "*__delete_*", "?b__query", "*"]);
    if (maybe(0.3)) match.upstream = pick(["mail", "db", "github"]);
    if (maybe(0.3)) match.label = pick(LABELS);
    if (maybe(0.3)) match.session = pick(["clean", "tainted"] as const);
    if (maybe(0.3)) match.user = pick(["alice", "a*", "bob", "*"]);
    if (maybe(0.3)) match.group = pick(["sales", "admins", "eng"]);
    if (maybe(0.3)) match.topic = pick(["salaries", "mna"]);
    if (maybe(0.35)) {
      match.args = {};
      for (const key of subset(["to", "env", "limit", "opts.force"], 0.5)) {
        match.args[key] = pick<string | number | boolean>(["*@rival.example", "prod", "pr?d", 10, true, false, "*"]);
      }
    }
    const action = pick(ACTIONS);
    return {
      ...(maybe(0.5) ? { id: `r${Math.floor(random() * 1000)}` } : {}),
      match,
      action,
      ...(action === "mask" && maybe(0.5) ? { mask: { fields: subset(["iban", "phone", "amount"], 0.6).concat("ssn") } } : {}),
    };
  };

  const context = (): PolicyContext => ({
    tool: pick(["mail__send", "db__query", "db__delete_row", "github__get_issue"]),
    upstream: pick(["mail", "db", "github"]),
    labels: subset(LABELS, 0.4),
    tainted: maybe(0.5),
    ...(maybe(0.8)
      ? {
          args: {
            ...(maybe(0.7) ? { to: pick(["ceo@rival.example", "me@corp.example", 42]) } : {}),
            ...(maybe(0.6) ? { env: pick(["prod", "staging", "prd"]) } : {}),
            ...(maybe(0.5) ? { limit: pick([10, "10", 5]) } : {}),
            ...(maybe(0.4) ? { opts: maybe(0.7) ? { force: pick([true, false, "true"]) } : "flat" } : {}),
          },
        }
      : {}),
    ...(maybe(0.7) ? { user: pick(["alice", "bob", "anna"]) } : {}),
    ...(maybe(0.7) ? { groups: subset(["sales", "admins", "eng"], 0.5) } : {}),
    ...(maybe(0.7) ? { topics: subset(["salaries", "mna"], 0.5) } : {}),
  });

  return { random, pick, maybe, subset, rules: () => Array.from({ length: Math.floor(random() * 7) }, rule), context };
}

describe("evaluatePolicyPartial properties", () => {
  it("equals evaluatePolicy on 5000 generated policies and contexts with full information", () => {
    const gen = generator(0x5eed);
    for (let i = 0; i < 5000; i++) {
      const policy = gen.rules();
      const defaultAction = gen.pick(ACTIONS);
      const context = gen.context();
      const exact = evaluatePolicy(policy, defaultAction, context);
      const partial = evaluatePolicyPartial(policy, defaultAction, i % 2 === 0 ? context : { ...context, unknown: [] });
      expect(partial, `case ${i}`).toEqual({ outcomes: [exact], actions: [exact.action], certain: true, unknownInputs: [] });
    }
  });

  it("always counts the real decision among the outcomes when inputs are hidden", () => {
    const gen = generator(0xbee);
    let widened = 0;
    for (let i = 0; i < 5000; i++) {
      const policy = gen.rules();
      const defaultAction = gen.pick(ACTIONS);
      const context = gen.context();
      const unknown = gen.subset(INPUTS, 0.4);
      const exact = evaluatePolicy(policy, defaultAction, context);
      const partial = evaluatePolicyPartial(policy, defaultAction, { ...context, unknown });
      expect(partial.outcomes, `case ${i}`).toContainEqual(exact);
      expect(partial.actions).toContain(exact.action);
      // Only inputs that were hidden can be blamed for the uncertainty
      expect(partial.unknownInputs.every((input) => unknown.includes(input))).toBe(true);
      expect(partial.certain).toBe(partial.outcomes.length === 1);
      if (partial.certain) expect(partial.outcomes[0]).toEqual(exact);
      else widened++;
    }
    // The generator must actually exercise the unknown branch
    expect(widened).toBeGreaterThan(500);
  });
});
