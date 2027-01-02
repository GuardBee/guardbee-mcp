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
    /**
     * Dotted path into the call arguments → expected value; strings are globs.
     * `allow` needs the exact value; the other actions also match another letter
     * case, across line breaks and any item of a list.
     */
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
  /** A `mask` rule matched as well, next to the stronger action. */
  mask?: boolean;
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

/** Every value at a dotted path, looking into each item of the lists on the way and at the end. */
function valuesAt(root: unknown, dotted: string): unknown[] {
  let current: unknown[] = [root];
  for (const key of dotted.split(".")) {
    // A rule may also name one item of a list (`to.0`)
    current = [...current, ...flat(current)].flatMap((value) =>
      value !== null && typeof value === "object" && Object.prototype.hasOwnProperty.call(value, key) ? [(value as Record<string, unknown>)[key]] : [],
    );
  }
  return flat(current);
}

function flat(values: unknown[]): unknown[] {
  return values.flat(16);
}

/**
 * A glob over text someone else wrote: letter case does not count and `*`
 * also runs over line breaks. Not a regular expression, so that a long
 * argument cannot make a pattern with several `*` take quadratic time per `*`.
 */
export function globFinds(glob: string, text: string): boolean {
  const g = glob.toLowerCase();
  const s = text.toLowerCase();
  let gi = 0;
  let si = 0;
  let star = -1;
  let retry = 0;
  while (si < s.length) {
    if (g[gi] === "*") {
      star = gi++;
      retry = si;
    } else if (gi < g.length && (g[gi] === "?" || g[gi] === s[si])) {
      gi++;
      si++;
    } else if (star >= 0) {
      gi = star + 1;
      si = ++retry;
    } else return false;
  }
  while (g[gi] === "*") gi++;
  return gi === g.length;
}

/** What an `allow` needs: the value itself, in the same letter case, `*` within one line. */
function argMatches(actual: unknown, expected: ArgMatcher): boolean {
  if (typeof expected === "string") {
    return (typeof actual === "string" || typeof actual === "number") && globToRegExp(expected).test(String(actual));
  }
  return actual === expected;
}

/** What a restriction needs: any value at the path that could be the one meant. */
function argFound(actual: unknown, expected: ArgMatcher): boolean {
  return (typeof actual === "string" || typeof actual === "number" || typeof actual === "boolean") && globFinds(typeof expected === "string" ? expected : String(expected), String(actual));
}

type Match = "exact" | "loose" | null;

/** `loose`: everything matches, but the arguments only as argFound sees them. */
function matchOf(rule: PolicyRule, ctx: PolicyContext): Match {
  const { tool, upstream, label, session, args, user, group, topic } = rule.match;
  if (tool !== undefined && !globToRegExp(tool).test(ctx.tool)) return null;
  if (upstream !== undefined && upstream !== ctx.upstream) return null;
  if (label !== undefined && !ctx.labels.includes(label)) return null;
  if (session !== undefined && (session === "tainted") !== ctx.tainted) return null;
  if (user !== undefined && (ctx.user === undefined || !globToRegExp(user).test(ctx.user))) return null;
  if (group !== undefined && !(ctx.groups ?? []).includes(group)) return null;
  if (topic !== undefined && !(ctx.topics ?? []).includes(topic)) return null;
  let match: Match = "exact";
  for (const [dotted, expected] of Object.entries(args ?? {})) {
    if (argMatches(valueAt(ctx.args, dotted), expected)) continue;
    if (rule.action === "allow" || !valuesAt(ctx.args, dotted).some((value) => argFound(value, expected))) return null;
    match = "loose";
  }
  return match;
}

const STRENGTH: Record<PolicyAction, number> = { allow: 0, warn: 1, mask: 2, approve: 3, deny: 4 };

/** The stronger of two decisions; masking that either one asks for stays. */
function stronger(a: PolicyDecision, b: PolicyDecision): PolicyDecision {
  const [kept, other] = STRENGTH[a.action] >= STRENGTH[b.action] ? [a, b] : [b, a];
  const fields = [...new Set([...(kept.maskFields ?? []), ...(other.maskFields ?? [])])];
  const masks = kept.action !== "mask" && (other.action === "mask" || kept.mask || other.mask);
  return { ...kept, ...(masks ? { mask: true } : {}), ...(fields.length > 0 ? { maskFields: fields } : {}) };
}

/**
 * First exact match wins. A loose match on the way (another letter case, a
 * line break, an item of a list) does not end the search, since a later rule
 * may be stricter; it is applied if what follows is weaker. So it can only
 * ever restrict a call further.
 */
function decide(rules: Iterable<[number, PolicyRule]>, ctx: PolicyContext, fallback: PolicyDecision | null): PolicyDecision | null {
  let held: PolicyDecision | null = null;
  let final = fallback;
  for (const [index, rule] of rules) {
    const match = matchOf(rule, ctx);
    if (!match) continue;
    const decision: PolicyDecision = { action: rule.action, ruleId: rule.id ?? `rules[${index}]` };
    if (rule.mask) decision.maskFields = rule.mask.fields;
    if (match === "exact") {
      final = decision;
      break;
    }
    held = held ? stronger(held, decision) : decision;
  }
  return held && final ? stronger(held, final) : (held ?? final);
}

/**
 * After the call: only rules that name a topic, checked against the topics of
 * the result (or a prompt or resource). The rest of the policy already ran on
 * the arguments; without a topic rule matching, nothing more happens.
 */
export function evaluateTopicRules(rules: readonly PolicyRule[], ctx: PolicyContext): PolicyDecision | null {
  if (!ctx.topics || ctx.topics.length === 0) return null;
  return decide([...rules.entries()].filter(([, rule]) => rule.match.topic !== undefined), ctx, null);
}

/** Rules are checked top to bottom; the first match wins (see `decide`). No match → `defaultAction`. */
export function evaluatePolicy(
  rules: readonly PolicyRule[],
  defaultAction: PolicyAction,
  ctx: PolicyContext,
): PolicyDecision {
  return decide(rules.entries(), ctx, { action: defaultAction })!;
}
