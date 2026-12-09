import type { Label } from "./labels.js";

export type PolicyAction = "allow" | "deny" | "mask" | "warn" | "approve";

export type ArgMatcher = string | number | boolean;

export interface PolicyRule {
  id?: string;
  match: {
    /** Glob on the tool name the agent sees (`*` any run, `?` one character). */
    tool?: string;
    upstream?: string;
    label?: Label;
    session?: "clean" | "tainted";
    /** Dotted path into the call arguments → expected value; strings are globs. */
    args?: Record<string, ArgMatcher>;
    /** Glob on the caller's user (OIDC over HTTP); never matches a call without one. */
    user?: string;
    /** One of the caller's groups (OIDC `groups` claim). */
    group?: string;
    /** Id of a topic the arguments (or, after the call, the result) are about. */
    topic?: string;
  };
  action: PolicyAction;
  /** For `mask`: also blank these JSON keys in the result (case-insensitive). */
  mask?: { fields: string[] };
}

export interface PolicyContext {
  tool: string;
  upstream: string;
  labels: readonly Label[];
  tainted: boolean;
  args?: Record<string, unknown>;
  user?: string;
  groups?: readonly string[];
  /** Ids of the topics detected in what is being checked. */
  topics?: readonly string[];
}

export interface PolicyDecision {
  action: PolicyAction;
  /** The rule's `id`, or `rules[<index>]`; absent when the default applied. */
  ruleId?: string;
  maskFields?: string[];
}

export function globToRegExp(glob: string): RegExp {
  const source = glob
    .split("")
    .map((ch) => (ch === "*" ? ".*" : ch === "?" ? "." : ch.replace(/[.+^${}()|[\]\\]/g, "\\$&")))
    .join("");
  return new RegExp(`^${source}$`);
}

function valueAt(root: unknown, dotted: string): unknown {
  let current = root;
  for (const key of dotted.split(".")) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

function argMatches(actual: unknown, expected: ArgMatcher): boolean {
  if (typeof expected === "string") {
    return (typeof actual === "string" || typeof actual === "number") && globToRegExp(expected).test(String(actual));
  }
  return actual === expected;
}

function matches(rule: PolicyRule, ctx: PolicyContext): boolean {
  // With nothing unknown, nothing is ever added to the missing set
  return matchRule(rule, ctx, NOTHING_UNKNOWN, NEVER_MISSING) === true;
}

/**
 * After the call: only rules that name a topic, checked against the topics of
 * the result (or a prompt or resource). The rest of the policy already ran on
 * the arguments; without a topic rule matching, nothing more happens.
 */
export function evaluateTopicRules(rules: readonly PolicyRule[], ctx: PolicyContext): PolicyDecision | null {
  if (!ctx.topics || ctx.topics.length === 0) return null;
  for (const [index, rule] of rules.entries()) {
    if (rule.match.topic === undefined || !matches(rule, ctx)) continue;
    const decision: PolicyDecision = { action: rule.action, ruleId: rule.id ?? `rules[${index}]` };
    if (rule.mask) decision.maskFields = rule.mask.fields;
    return decision;
  }
  return null;
}

/** Rules are checked top to bottom; the first match wins. No match → `defaultAction`. */
export function evaluatePolicy(
  rules: readonly PolicyRule[],
  defaultAction: PolicyAction,
  ctx: PolicyContext,
): PolicyDecision {
  for (const [index, rule] of rules.entries()) {
    if (matches(rule, ctx)) {
      const decision: PolicyDecision = { action: rule.action, ruleId: rule.id ?? `rules[${index}]` };
      if (rule.mask) decision.maskFields = rule.mask.fields;
      return decision;
    }
  }
  return { action: defaultAction };
}

/** A context field the simulator may not know: absent from the audit log, or past a call whose outcome changed. */
export type PolicyInput = "args" | "groups" | "topics" | "tainted" | "user";

/** Three-valued truth: a match over a field nobody knows is neither true nor false. */
export type Truth = boolean | "unknown";

/** A PolicyContext whose `unknown` fields carry no information; the values in them are ignored. */
export interface PartialPolicyContext extends PolicyContext {
  unknown?: readonly PolicyInput[];
}

export interface PartialPolicyDecision {
  /**
   * Every decision the policy can reach, in rule order: each rule whose match
   * is unknown, up to the first that surely matches or the default. One entry
   * means the decision is certain.
   */
  outcomes: PolicyDecision[];
  /** The distinct actions of `outcomes`, in the same order. */
  actions: PolicyAction[];
  certain: boolean;
  /** The unknown inputs that left a rule undecided before the outcome was fixed. */
  unknownInputs: PolicyInput[];
}

const NOTHING_UNKNOWN: ReadonlySet<PolicyInput> = new Set();
const NEVER_MISSING = new Set<PolicyInput>();

/**
 * One rule's match, AND over its fields: any false wins, then any unknown.
 * A field in `unknown` is neither true nor false; the inputs that left the
 * match undecided are added to `missing`. With nothing unknown the answer is
 * true or false, and that is what evaluatePolicy uses.
 */
function matchRule(rule: PolicyRule, ctx: PolicyContext, unknown: ReadonlySet<PolicyInput>, missing: Set<PolicyInput>): Truth {
  const { tool, upstream, label, session, args, user, group, topic } = rule.match;
  const undecided: PolicyInput[] = [];
  const check = (input: PolicyInput, test: () => boolean): boolean => {
    if (unknown.has(input)) {
      undecided.push(input);
      return true;
    }
    return test();
  };
  if (tool !== undefined && !globToRegExp(tool).test(ctx.tool)) return false;
  if (upstream !== undefined && upstream !== ctx.upstream) return false;
  if (label !== undefined && !ctx.labels.includes(label)) return false;
  if (session !== undefined && !check("tainted", () => (session === "tainted") === ctx.tainted)) return false;
  if (user !== undefined && !check("user", () => ctx.user !== undefined && globToRegExp(user).test(ctx.user))) return false;
  if (group !== undefined && !check("groups", () => (ctx.groups ?? []).includes(group))) return false;
  if (topic !== undefined && !check("topics", () => (ctx.topics ?? []).includes(topic))) return false;
  if (args !== undefined && !check("args", () => Object.entries(args).every(([dotted, expected]) => argMatches(valueAt(ctx.args, dotted), expected)))) return false;
  if (undecided.length === 0) return true;
  for (const input of undecided) missing.add(input);
  return "unknown";
}

/**
 * evaluatePolicy over a context with unknown fields. A rule whose match
 * depends on an unknown field may or may not apply, so its decision joins
 * the possible outcomes and the search goes on, until a rule surely matches
 * or the default applies. With nothing unknown the single outcome is exactly
 * what evaluatePolicy returns.
 */
export function evaluatePolicyPartial(
  rules: readonly PolicyRule[],
  defaultAction: PolicyAction,
  ctx: PartialPolicyContext,
): PartialPolicyDecision {
  const unknown = new Set(ctx.unknown ?? []);
  const outcomes: PolicyDecision[] = [];
  const missing = new Set<PolicyInput>();
  let settled = false;
  for (const [index, rule] of rules.entries()) {
    const truth = matchRule(rule, ctx, unknown, missing);
    if (truth === false) continue;
    const decision: PolicyDecision = { action: rule.action, ruleId: rule.id ?? `rules[${index}]` };
    if (rule.mask) decision.maskFields = rule.mask.fields;
    outcomes.push(decision);
    if (truth === true) {
      settled = true;
      break;
    }
  }
  if (!settled) outcomes.push({ action: defaultAction });
  const actions = [...new Set(outcomes.map((outcome) => outcome.action))];
  return { outcomes, actions, certain: outcomes.length === 1, unknownInputs: [...missing].sort() };
}
