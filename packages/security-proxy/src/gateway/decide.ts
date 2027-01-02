import {
  detectTopics,
  maskPiiInValue,
  MODEL_PII,
  MODEL_PII_REPLACEMENT,
  PERSONAL_DATA_CATEGORIES,
  PII_PATTERNS,
  scanForPromptInjection,
  SPECIAL_CATEGORIES,
  SPECIAL_CATEGORY_REPLACEMENT,
  stringsIn,
} from "@guardbee/guard-core";
import type { AuditEvent } from "../types.js";
import type { Anomaly } from "./anomaly.js";
import type { ApprovalOutcome } from "./approval.js";
import { CONNECT_TOOL } from "./authenticated-upstream.js";
import { applyClassifierReading, classifierText, type ClassifierReading } from "./classifier.js";
import type { GatewayConfig, ToolExposure } from "./config.js";
import type { DataMatch } from "./fingerprints.js";
import { applyJudgeReading, type JudgeReading } from "./judge.js";
import type { Label } from "./labels.js";
import { evaluatePolicy, globToRegExp, type PolicyDecision } from "./policy.js";
import type { QuotaRefusal } from "./quota.js";
import { TaintTracker } from "./taint.js";

/**
 * The decision core of a tool call: every check the gateway runs before a
 * call goes to its server, with no I/O. It writes no log, asks nobody, reads
 * no clock and calls no model. What is not deterministic — the classifier's
 * score, the judge's verdict, the anomaly and quota counters, a person's
 * approval, the live tool list, the session's taint — comes in as a reading.
 *
 * decideCall() is a generator: it yields a step each time it needs a reading
 * or has an event to record, and returns the decision. The gateway answers
 * the steps live (Gateway.handleCall), so the order of checks, audit events
 * and side effects is exactly the gateway's. decideCallWith() answers them
 * from recorded readings instead. Inputs, steps, readings and the decision
 * are plain data.
 */

/** Pattern names that are personal data; every other PII pattern is a credential and counts as "secret". */
export const PERSONAL_DATA: ReadonlySet<string> = new Set<string>([...PERSONAL_DATA_CATEGORIES, ...MODEL_PII, ...SPECIAL_CATEGORIES]);

const PII_PLACEHOLDERS: ReadonlyMap<string, string> = new Map<string, string>([
  ...PII_PATTERNS.map((p) => [p.name, p.replacement] as const),
  ...Object.entries(MODEL_PII_REPLACEMENT),
  ...Object.entries(SPECIAL_CATEGORY_REPLACEMENT),
]);

/** What a detected value is masked with. Turkish IBANs and phone numbers keep their own placeholder; both kinds share the detector name. */
export function piiPlaceholder(name: string, match: string): string {
  if (name === "iban") return /^TR/i.test(match) ? "TR**[IBAN]" : "[IBAN]";
  if (name === "phone_tr" && /^\+(?!90)/.test(match)) return "[TELEFON]";
  return PII_PLACEHOLDERS.get(name) ?? "[REDACTED]";
}

/** The parts of the gateway config a call decision reads. */
export type DecisionConfig = Pick<GatewayConfig, "tools" | "rules" | "defaults" | "topics" | "taint" | "quotas" | "interceptors" | "judge" | "classifier">;

/** One tool call as the core sees it. */
export interface CallInput {
  /** The tool name the agent sees: `<upstream>__<tool>` when namespaced. */
  tool: string;
  /** The tool's name on its own server. */
  upstreamTool: string;
  upstream: string;
  labels: readonly Label[];
  args: Record<string, unknown>;
  /** Why the tool's definition is held back as poisoned; absent when it is clean. */
  poisoned?: string;
  /** A later round of a 2026-07-28 approval: the anomaly checks already counted this call. */
  retry?: boolean;
  /** The topics of the arguments, detected once for the whole call; used while the config's topics and rules are the ones they were detected under. */
  topics?: CallTopics;
  /**
   * Read at the moment each stage runs, never copied up front: the gateway
   * passes its live config, which a dashboard policy update may change while
   * a call waits for an approval.
   */
  config: DecisionConfig;
}

/** Topic ids found in a call's arguments, with the topic list and rules they were found under. */
export interface CallTopics {
  topics: DecisionConfig["topics"];
  rules: DecisionConfig["rules"];
  ids: string[];
}

/** Who calls and what the session's earlier results brought in. */
export interface SessionState {
  /** Where each leg of the lethal trifecta came from, as TaintTracker.toJSON() gives it. */
  taint: { untrustedFrom: string | null; sensitiveFrom: string | null };
  /** The caller behind an OIDC token; absent over stdio and for API keys. */
  identity?: { user: string; groups: readonly string[] };
}

/** The stage of the pipeline that refused a call. */
export type CallStage = "exposure" | "poisoning" | "anomaly" | "injection" | "pin" | "drift" | "policy" | "toxic-flow" | "egress" | "quota";

/** An audit event the core asks to record; the gateway adds the time, session, user and taint. */
export type DecisionEvent = Omit<AuditEvent, "ts" | "taint" | "sessionId" | "user" | "prevHash" | "hash">;

/** The session's anomaly detector: its lock, and the checks this call trips. */
export interface AnomalyReading {
  /** Why the session is locked after repeated blocks; null when it is not. */
  locked: string | null;
  /** The checks the call tripped; empty when locked, or when the call was not counted. */
  found: readonly Anomaly[];
  /** interceptors.anomaly.action is block. */
  blocking: boolean;
}

/** A definition change waiting for approval under persistent pins. A removed tool never reaches the core. */
export interface PinReading {
  /** `duplicate`: a name listed twice, held back only when a lock baseline blocks. */
  kind: "changed" | "added" | "duplicate";
  /** describeChange() of the change. */
  summary: string;
  /**
   * What the pin store does with it, set only when the store overrides
   * interceptors.definitionDrift.onChange, as a lock baseline under enforce
   * does. Without it the policy's onChange decides.
   */
  action?: "block" | "approve" | "warn";
  /** Default `pin:<kind>`. */
  ruleId?: string;
  /** The command that accepts the change; default `guardbee-proxy pins approve <upstream> <tool>`. */
  fix?: string;
}

/** The live definition re-checked against the session pin. */
export type DriftReading =
  | { status: "skipped" }
  | { status: "same" }
  | { status: "drifted"; reason: string }
  | { status: "failed"; error: string };

/** The session as a stage reads it; `carried` only when the step asked for it. */
export interface SessionReading extends SessionState {
  /** Data this session's earlier results held that the arguments carry, PII tokens counted as their values. */
  carried?: DataMatch | null;
}

/** PII tokens in the arguments. */
export interface TokenReading {
  /** The arguments with this session's tokens put back; null when they hold none. */
  detokenized: Record<string, unknown> | null;
}

/** What the core needs or records next. Each step has one answer type, in StepAnswers. */
export type DecisionStep =
  /** Read the anomaly lock; unless locked, count the call when `count`. */
  | { kind: "anomaly"; count: boolean }
  /** Score `text` with the classifier configured for tool arguments. */
  | { kind: "classifier"; text: string }
  /** Ask the judge about `text`, a tool argument the rules found borderline. */
  | { kind: "judge"; text: string }
  /** A pending definition change for this tool, if any. */
  | { kind: "pin" }
  /** Ask a person; `reason` is what they are shown. */
  | { kind: "approval"; stage: "pin" | "policy" | "toxic-flow"; reason: string; ruleId?: string }
  /** A person approved the changed definition: pin it. Answer: undefined. */
  | { kind: "pin-approved" }
  /** Re-read the tool list and compare it with the session pin; only after a tools/list_changed when `onlyIfChanged`. */
  | { kind: "drift"; onlyIfChanged: boolean }
  /** Read the session now; also look for carried data when `carried`. */
  | { kind: "session"; carried: boolean }
  /** Look for this session's PII tokens in the arguments. */
  | { kind: "tokens" }
  /** Count the call against the quotas; the refusal when one is full. */
  | { kind: "quota" }
  /** Record an audit event. Answer: undefined. */
  | { kind: "log"; event: DecisionEvent };

/** The answer each step kind takes. */
export interface StepAnswers {
  anomaly: AnomalyReading;
  classifier: ClassifierReading;
  judge: JudgeReading;
  pin: PinReading | null;
  approval: ApprovalOutcome;
  "pin-approved": undefined;
  drift: DriftReading;
  session: SessionReading;
  tokens: TokenReading;
  quota: QuotaRefusal | null;
  log: undefined;
}

export type StepAnswer = StepAnswers[keyof StepAnswers];

/** An approval asked on the way, with its answer. */
export interface ApprovalRecord {
  stage: "pin" | "policy" | "toxic-flow";
  reason: string;
  ruleId?: string;
  outcome: ApprovalOutcome;
}

/** What the toxic-flow check makes of a call. */
export interface ToxicFlowVerdict {
  action: "allow" | "warn" | "approve" | "block";
  /** The flow, with its sources; absent when the call completes none. */
  reason?: string;
}

/** How the call's result is masked, from the policy rule that matched. */
export interface MaskDecision {
  /** A `mask` rule matched: PII masking runs even when piiMasking is off. */
  force: boolean;
  /** JSON keys to blank in the result. */
  fields?: string[];
}

/** The outcome of decideCall(). */
export interface CallDecision {
  /** forward: the call goes to its server. block: the gateway refused it, or a person did not approve it. */
  action: "forward" | "block";
  /** The stage that refused the call; absent when it goes ahead. */
  stage?: CallStage;
  /** A block: the rule behind it, such as `anomaly:call_burst`, `quota:<id>` or a policy rule. A forward: the policy rule that matched. Absent when none did. */
  ruleId?: string;
  /** A block: why, as the audit log says it. Absent for a forward. */
  reason?: string;
  /** A block: what the agent is told, without the gateway's prefix. */
  message?: string;
  /** The policy rules' decision, once the call reached that stage. */
  policy?: PolicyDecision;
  /** The toxic-flow check's verdict, once the call reached that stage. */
  toxicFlow?: ToxicFlowVerdict;
  /** Approvals asked, in order. */
  approvals: ApprovalRecord[];
  /** The answer that stopped the call, when a person did not approve. `input-required` means: ask the 2026-07-28 client and wait for the retry. */
  approval?: ApprovalOutcome;
  mask: MaskDecision;
  /** A forward: the arguments the server receives, PII tokens put back where allowed. */
  forwardArgs?: Record<string, unknown>;
  /** The refusal counts toward anomaly.repeatedBlocks. */
  countsAsRefusal: boolean;
}

/** Left out of tools/list and refused: not in `tools.expose` when that is set, or in `tools.hide`. */
export function isHidden(tools: Pick<ToolExposure, "expose" | "hide">, name: string): boolean {
  const { expose, hide } = tools;
  const matches = (glob: string) => globToRegExp(glob).test(name);
  return (expose !== undefined && !expose.some(matches)) || hide.some(matches);
}

/** Ids of the topics a value is about; none while no rule names a topic. */
export function topicsIn(config: Pick<DecisionConfig, "topics" | "rules">, value: unknown): string[] {
  const topics = config.topics ?? [];
  if (topics.length === 0 || !config.rules.some((rule) => rule.match.topic !== undefined)) return [];
  return detectTopics(value, topics).map((hit) => hit.id);
}

/** Credential pattern names in a value; personal data is left to PII masking. */
export function credentialsIn(value: unknown): string[] {
  const names = new Set<string>();
  maskPiiInValue(value, (name) => {
    if (!PERSONAL_DATA.has(name)) names.add(name);
    return "";
  });
  return [...names];
}

/** The policy rules on a call's arguments: first match wins, `defaults.action` when none does. */
export function policyStage(
  config: Pick<DecisionConfig, "rules" | "defaults" | "topics">,
  call: Pick<CallInput, "tool" | "upstream" | "labels" | "args" | "topics">,
  session: SessionState,
): PolicyDecision {
  // A dashboard update may have replaced the topics or rules since they were detected
  const known = call.topics && call.topics.topics === config.topics && call.topics.rules === config.rules ? call.topics.ids : undefined;
  return evaluatePolicy(config.rules, config.defaults.action, {
    tool: call.tool,
    upstream: call.upstream,
    labels: call.labels,
    tainted: TaintTracker.restore(session.taint).tainted,
    args: call.args,
    topics: known ?? topicsIn(config, call.args),
    ...(session.identity ? { user: session.identity.user, groups: session.identity.groups } : {}),
  });
}

/**
 * The toxic-flow check: untrusted and sensitive data already in the session,
 * and this call can send data out. With `taint.basis: data` the arguments
 * must also carry data an earlier result held (`carried`).
 */
export function toxicFlowStage(
  config: Pick<DecisionConfig, "taint">,
  tool: string,
  labels: readonly Label[],
  taint: SessionState["taint"],
  carried: DataMatch | null,
): ToxicFlowVerdict {
  const mode = config.taint.mode;
  const tracker = TaintTracker.restore(taint);
  const toxic = config.taint.basis === "data" ? labels.includes("egress") && tracker.sawUntrusted && carried !== null : tracker.completesTrifecta(labels);
  if (mode === "off" || !toxic) return { action: "allow" };
  const reason = carried ? tracker.describeData(tool, carried) : tracker.describe(tool);
  return { action: mode === "strict" ? "block" : mode === "approve" ? "approve" : "warn", reason };
}

type Steps<T> = Generator<DecisionStep, T, StepAnswer>;

/**
 * Decide one tool call, stage by stage, in the gateway's order: exposure,
 * poisoning, session anomalies, injection in the arguments through the rules,
 * the classifier and the judge, a pending definition change, definition drift, policy rules, toxic
 * flow, PII tokens, credentials leaving, quotas. Yields a step for every
 * reading it needs and every audit event; give each step the answer type
 * StepAnswers names for its kind. Returns the decision.
 */
export function* decideCall(input: CallInput): Steps<CallDecision> {
  const { tool, upstream, labels, args } = input;
  const base = { tool, server: upstream, upstream, labels: labels as Label[] };
  const approvals: ApprovalRecord[] = [];
  let policy: PolicyDecision | undefined;
  let toxicFlow: ToxicFlowVerdict | undefined;

  const decision = (fields: Partial<CallDecision> & Pick<CallDecision, "action">): CallDecision => ({
    approvals,
    mask: policy ? { force: policy.action === "mask" || policy.mask === true, ...(policy.maskFields ? { fields: policy.maskFields } : {}) } : { force: false },
    countsAsRefusal: false,
    ...(policy ? { policy } : {}),
    ...(toxicFlow ? { toxicFlow } : {}),
    ...fields,
  });
  const log = (event: DecisionEvent): DecisionStep => ({ kind: "log", event });
  /** Refused by the gateway: logged as blocked. */
  function* block(stage: CallStage, reason: string, extra: Partial<DecisionEvent> = {}, counts = true): Steps<CallDecision> {
    yield log({ ...base, type: "blocked", stage, action: "block", input: args, reason, ...extra });
    return decision({ action: "block", stage, ...(extra.ruleId !== undefined ? { ruleId: extra.ruleId } : {}), reason, message: `Tool call blocked: ${reason}`, countsAsRefusal: counts });
  }
  /** null when approved; otherwise the decision that stops the call. */
  function* approval(stage: ApprovalRecord["stage"], reason: string, extra: { ruleId?: string; pin?: AuditEvent["pin"] } = {}): Steps<CallDecision | null> {
    const outcome = (yield { kind: "approval", stage, reason, ...(extra.ruleId !== undefined ? { ruleId: extra.ruleId } : {}) }) as ApprovalOutcome;
    approvals.push({ stage, reason, ...(extra.ruleId !== undefined ? { ruleId: extra.ruleId } : {}), outcome });
    yield log({ ...base, type: "approval", stage, action: "approve", input: args, reason: `${outcome}: ${reason}`, ...extra });
    if (outcome === "approved") return null;
    const message =
      outcome === "unavailable"
        ? `Tool call blocked: it needs a person's approval, but this client cannot show an approval prompt (MCP elicitation). ${reason}`
        : `Tool call not approved (${outcome}): ${reason}`;
    // A client that cannot show the prompt is not probing the policy; input-required is asked again
    const counts = outcome !== "unavailable" && outcome !== "input-required";
    return decision({ action: "block", stage, ...(extra.ruleId !== undefined ? { ruleId: extra.ruleId } : {}), reason, message, approval: outcome, countsAsRefusal: counts });
  }

  // 0. A hidden tool is not there for the agent; asking for it anyway counts as probing
  if (isHidden(input.config.tools, tool)) return yield* block("exposure", `"${tool}" is not exposed by this gateway (tools.expose / tools.hide)`);
  if (input.poisoned) return yield* block("poisoning", `${input.poisoned} — the tool is held back`);

  // Session behaviour: a locked session, a burst, a sweep of sensitive reads
  if (input.config.interceptors.anomaly?.enabled) {
    const anomaly = (yield { kind: "anomaly", count: !input.retry }) as AnomalyReading;
    if (anomaly.locked) return yield* block("anomaly", anomaly.locked, { ruleId: "anomaly:repeated_blocks" }, false);
    for (const found of anomaly.found) {
      const ruleId = `anomaly:${found.kind}`;
      if (anomaly.blocking) return yield* block("anomaly", found.reason, { ruleId }, false);
      if (found.fresh) yield log({ ...base, type: "warn", stage: "anomaly", action: "warn", ruleId, input: args, reason: found.reason });
    }
  }

  // 1. Prompt injection in the arguments
  if (input.config.interceptors.promptInjection?.enabled !== false) {
    const mode = input.config.interceptors.promptInjection?.action ?? "block";
    let scan = scanForPromptInjection(args, mode);
    if (scan.action === "block") return yield* block("injection", scan.reason);
    // The classifier, when configured: a fast first pass over what the rules let through
    const classifierConfig = input.config.classifier;
    let classified: AuditEvent["classifier"];
    if (classifierConfig?.apply.includes("arguments")) {
      const text = classifierText(args);
      if (text) {
        const result = applyClassifierReading(classifierConfig, (yield { kind: "classifier", text }) as ClassifierReading, scan, mode);
        if (result.audit) classified = result.audit;
        scan = result.scan;
      }
      if (scan.action === "block") return yield* block("injection", scan.reason, { ruleId: "classifier:injection", ...(classified ? { classifier: classified } : {}) });
    }
    if (scan.action === "warn") {
      // Borderline: the judge, when configured, gives a second opinion
      const judgeConfig = input.config.judge;
      const second = judgeConfig ? applyJudgeReading(judgeConfig, (yield { kind: "judge", text: stringsIn(args).join("\n") }) as JudgeReading, scan.reason, mode) : undefined;
      if (second?.action === "block") return yield* block("injection", second.reason, { ruleId: "judge:injection", judge: second.judge, ...(classified ? { classifier: classified } : {}) });
      yield log({ ...base, type: "warn", stage: "injection", action: "warn", input: args, reason: second?.reason ?? scan.reason, ...(second ? { judge: second.judge } : {}), ...(classified ? { classifier: classified } : {}) });
    }
  }

  // 1b. A definition that changed since it was approved, under persistent pins
  const pin = (yield { kind: "pin" }) as PinReading | null;
  if (pin) {
    const reason = `${pin.summary}\n(MCP03:2025; or run: ${pin.fix ?? `guardbee-proxy pins approve ${upstream} ${input.upstreamTool}`})`;
    const ruleId = pin.ruleId ?? `pin:${pin.kind}`;
    // The change and an action the pin store set go on record, so the decision can be made again under another onChange
    const pinned: AuditEvent["pin"] = { kind: pin.kind, ...(pin.action !== undefined ? { action: pin.action } : {}) };
    if ((pin.action ?? input.config.interceptors.definitionDrift?.onChange ?? "approve") === "block") return yield* block("pin", reason.replace(/\n/g, " "), { ruleId, pin: pinned });
    const refused = yield* approval("pin", reason, { ruleId, pin: pinned });
    if (refused) return refused;
    // The approval event above is the record; from now on this definition is the pinned one
    yield { kind: "pin-approved" };
  }

  // 2. The live definition must still match the session pin
  const recheck = input.config.interceptors.definitionDrift?.recheck ?? "every-call";
  // The connect placeholder of a per-user upstream is not a pinned definition
  if (input.config.interceptors.definitionDrift?.enabled !== false && input.upstreamTool !== CONNECT_TOOL) {
    const drift = (yield { kind: "drift", onlyIfChanged: recheck !== "every-call" }) as DriftReading;
    if (drift.status === "drifted") {
      const action = input.config.interceptors.definitionDrift?.action ?? input.config.interceptors.promptInjection?.action ?? "block";
      if (action === "block") return yield* block("drift", drift.reason);
      yield log({ ...base, type: "warn", stage: "drift", action: "warn", input: args, reason: drift.reason });
    } else if (drift.status === "failed") {
      yield log({ ...base, type: "warn", stage: "drift", action: "warn", reason: `definition re-check failed: ${drift.error}` });
    }
  }

  // 3. Policy rules
  const session = (yield { kind: "session", carried: false }) as SessionReading;
  policy = policyStage(input.config, input, session);
  const rule = policy.ruleId ?? "defaults.action";
  if (policy.action === "deny") return yield* block("policy", `denied by policy rule ${rule}`, { ruleId: policy.ruleId });
  if (policy.action === "warn") yield log({ ...base, type: "warn", stage: "policy", action: "warn", ruleId: policy.ruleId, input: args, reason: `policy rule ${rule}` });
  if (policy.action === "approve") {
    const refused = yield* approval("policy", `policy rule ${rule} requires approval`, { ruleId: policy.ruleId });
    if (refused) return refused;
  }

  // 4. Toxic flow: untrusted + sensitive already in context, and this call can send data out
  const taintMode = input.config.taint.mode;
  if (taintMode !== "off") {
    const now = (yield { kind: "session", carried: labels.includes("egress") }) as SessionReading;
    toxicFlow = toxicFlowStage(input.config, tool, labels, now.taint, now.carried ?? null);
    const reason = toxicFlow.reason ?? "";
    if (toxicFlow.action === "block") {
      yield log({ ...base, type: "toxic_flow", stage: "toxic-flow", action: "block", input: args, reason: `${reason} — blocked (taint.mode=strict)` });
      return decision({ action: "block", stage: "toxic-flow", reason, message: `Tool call blocked: ${reason}. Start a new session to use this tool, or relabel it in the proxy config.`, countsAsRefusal: true });
    }
    if (toxicFlow.action === "approve") {
      yield log({ ...base, type: "toxic_flow", stage: "toxic-flow", action: "approve", input: args, reason: `${reason} — asking for approval (taint.mode=approve)` });
      const refused = yield* approval("toxic-flow", reason);
      if (refused) return refused;
    } else if (toxicFlow.action === "warn") {
      yield log({ ...base, type: "toxic_flow", stage: "toxic-flow", action: "warn", input: args, reason: `${reason} — allowed (taint.mode=warn)` });
    }
  }

  // 5. PII tokens go back to real values — but not into a tool that can send them out
  let forwardArgs = args;
  const tokens = (yield { kind: "tokens" }) as TokenReading;
  if (tokens.detokenized) {
    if (labels.includes("egress") && !input.config.interceptors.piiMasking?.detokenizeForEgress) {
      yield log({ ...base, type: "warn", stage: "tokens", action: "warn", reason: "PII tokens passed on as-is: the tool can send data out (piiMasking.detokenizeForEgress is off)" });
    } else {
      forwardArgs = tokens.detokenized;
    }
  }

  // 5b. A credential on its way out: what the server would actually receive
  const egressSecrets = input.config.interceptors.egressSecrets;
  if (labels.includes("egress") && egressSecrets?.enabled !== false) {
    const found = credentialsIn(forwardArgs);
    const exempt = (egressSecrets?.allowTools ?? []).some((glob) => globToRegExp(glob).test(tool));
    if (found.length > 0 && !exempt) {
      const reason = `credential in the arguments of "${tool}", which can send data out (${found.join(", ")})`;
      // Never write the credential itself into the audit log
      const masked = maskPiiInValue(args, piiPlaceholder);
      if ((egressSecrets?.action ?? input.config.interceptors.promptInjection?.action ?? "block") === "block") {
        return yield* block("egress", reason, { ruleId: "egress:credential", input: masked });
      }
      yield log({ ...base, type: "warn", stage: "egress", action: "warn", ruleId: "egress:credential", input: masked, reason });
    }
  }

  // 5c. Quotas: only a call that is about to go out counts
  if (input.config.quotas.length > 0) {
    const over = (yield { kind: "quota" }) as QuotaRefusal | null;
    // A full quota is not probing: it does not count toward anomaly.repeatedBlocks
    if (over) return yield* block("quota", over.reason, { ruleId: `quota:${over.ruleId}` }, false);
  }

  return decision({ action: "forward", ...(policy.ruleId !== undefined ? { ruleId: policy.ruleId } : {}), forwardArgs });
}

/** Recorded or assumed answers for decideCallWith(). */
export interface CallReadings {
  /** The session, for every stage that reads it. */
  session: SessionReading;
  /** Default: not locked, nothing tripped. */
  anomaly?: AnomalyReading;
  /** Needed when the classifier is asked; there is no neutral default. */
  classifier?: ClassifierReading;
  /** Needed when the judge is asked; there is no neutral default. */
  judge?: JudgeReading;
  /** Default: no pending definition change. */
  pin?: PinReading | null;
  /** The answer to every approval; needed when one is asked. */
  approval?: ApprovalOutcome;
  /** Default: skipped. */
  drift?: DriftReading;
  /** Default: no PII tokens. */
  tokens?: TokenReading;
  /** Default: every quota has room. */
  quota?: QuotaRefusal | null;
}

/** decideCallWith() needed a reading it was not given; the decision depends on it. */
export class MissingReadingError extends Error {
  constructor(readonly step: "classifier" | "judge" | "approval") {
    super(`the decision needs a ${step} reading that was not given`);
    this.name = "MissingReadingError";
  }
}

/** One readings-driven run of decideCall(): its decision and the audit events it asked to record. */
export interface CallTrace {
  decision: CallDecision;
  events: DecisionEvent[];
}

/**
 * Run decideCall() to the end with fixed readings, synchronously. The same
 * input and readings always give the same trace. Throws MissingReadingError
 * when a stage needs a classifier, judge or approval answer it was not given.
 */
export function decideCallWith(input: CallInput, readings: CallReadings): CallTrace {
  const events: DecisionEvent[] = [];
  const answer = (step: DecisionStep): StepAnswer => {
    switch (step.kind) {
      case "log":
        events.push(step.event);
        return undefined;
      case "pin-approved":
        return undefined;
      case "session":
        return step.carried ? readings.session : { taint: readings.session.taint, ...(readings.session.identity ? { identity: readings.session.identity } : {}) };
      case "anomaly":
        return readings.anomaly ?? { locked: null, found: [], blocking: false };
      case "pin":
        return readings.pin ?? null;
      case "drift":
        return readings.drift ?? { status: "skipped" };
      case "tokens":
        return readings.tokens ?? { detokenized: null };
      case "quota":
        return readings.quota ?? null;
      case "classifier":
      case "judge":
      case "approval": {
        const reading = readings[step.kind];
        if (reading === undefined) throw new MissingReadingError(step.kind);
        return reading;
      }
    }
  };
  const steps = decideCall(input);
  let next = steps.next();
  while (!next.done) next = steps.next(answer(next.value));
  return { decision: next.value, events };
}
