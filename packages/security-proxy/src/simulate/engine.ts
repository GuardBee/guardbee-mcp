import type { GatewayPolicy } from "@guardbee/guard-core";
import { holdsMaskedCredential } from "../audit/logger.js";
import { hashGroup, hashTopic, policyHash, saltId } from "../audit/simulation.js";
import { stable } from "../interceptors/definition-drift.js";
import { ANOMALY_DEFAULTS, AnomalyDetector, type AnomalyConfig, type AnomalyKind } from "../gateway/anomaly.js";
import type { ApprovalOutcome } from "../gateway/approval.js";
import type { ClassifierReading } from "../gateway/classifier.js";
import type { ClassifierThresholds, JudgeThresholds } from "../gateway/config.js";
import {
  decideCall,
  topicsIn,
  type AnomalyReading,
  type CallDecision,
  type CallInput,
  type CallStage,
  type DecisionConfig,
  type DecisionStep,
  type DriftReading,
  type PinReading,
  type SessionReading,
  type StepAnswer,
} from "../gateway/decide.js";
import type { JudgeReading } from "../gateway/judge.js";
import { LABELS, type Label } from "../gateway/labels.js";
import { evaluatePolicyPartial, globToRegExp, type PolicyAction, type PolicyDecision, type PolicyInput, type PolicyRule, type Truth } from "../gateway/policy.js";
import { QuotaStore, type QuotaRefusal } from "../gateway/quota.js";
import { TaintTracker } from "../gateway/taint.js";
import { hookDecision, type AgentCall } from "../hooks/engine.js";
import type { AuditLogRead, CallRecord, LoggedEvent, SessionRecord } from "./reader.js";

/**
 * The simulation engine: replays every tool call of an audit log through the
 * gateway's own decision core, once under the baseline policy and once under
 * the candidate, and says for each call what each policy decides.
 *
 * The candidate is taken to replace the baseline at the start of the period:
 * what happened before it, the session's taint and the counters, is what the
 * log shows. Nothing is called that the gateway would call. Judge, classifier
 * and people are answered from what the log recorded. What the log does not
 * hold is not guessed: the engine tries every answer the missing input could
 * give and keeps every decision those answers lead to. One decision is a
 * certain result, several are possible ones, and the inputs that were
 * missing say why. A decision is certain only when nothing it rests on was
 * guessed or approximated.
 */

/** A policy to simulate: a PolicyFile, or the same fields built by hand. */
export interface SimulatedPolicy {
  policy: GatewayPolicy;
  file?: string;
  sha256?: string;
  judge?: JudgeThresholds;
  classifier?: ClassifierThresholds;
}

/** A decision input the log did not hold, or that the engine could only approximate. */
export type UnknownInput =
  | PolicyInput
  /** The tool's labels came from a heuristic over its definition, which the log does not hold. */
  | "labels"
  /** A person's answer to an approval that was never asked. */
  | "approval"
  /** A classifier score that was not recorded. */
  | "classifier"
  /** A judge verdict that was not recorded, or one from another model. */
  | "judge"
  /** Quota and anomaly counters the log cannot answer for, recounted from timestamps. */
  | "clock"
  /** The checks on tool results differ between the policies: whether a result got through, and what it brought in. */
  | "result"
  /** A check on tool definitions the gateway did not run: poisoning, a pending change, drift. */
  | "definitions";

/** What a policy does with one call, before it reaches its server. */
export interface Verdict {
  outcome: "forward" | "block";
  /** The stage that refused the call; absent for a forward. */
  stage?: CallStage;
  /** The rule behind the outcome: the policy rule that matched, or the check that refused. */
  ruleId?: string;
  /** What the policy rules decided, once the call got that far. */
  policy?: PolicyAction;
  /** What the toxic-flow check decided, when it did more than allow. */
  toxicFlow?: "warn" | "approve" | "block";
  /** Approvals the call needs, as `stage` or `stage:ruleId`, in order. */
  approvals: string[];
  /** The approval answer that refused the call. */
  approval?: ApprovalOutcome;
  /** A forward whose result is masked: by PII masking forced by a rule, and these fields. */
  mask?: { force: boolean; fields: string[] };
}

/** The session's taint before a call: each leg of the lethal trifecta seen, not seen, or not known. */
export interface TaintView {
  untrusted: Truth;
  sensitive: Truth;
}

/** One policy's decision on one call. */
export interface Evaluation {
  /** Every decision the call can get, distinct, the most likely first. */
  verdicts: Verdict[];
  /** One verdict, reached without approximation. */
  certain: boolean;
  /** What kept the decision from being certain; empty when it is. */
  unknown: UnknownInput[];
  taint: TaintView;
}

/** Whether the baseline reproduced what the log recorded. */
export type Fidelity =
  /** The baseline decides exactly what the gateway did. */
  | "reproduced"
  /** One of the baseline's possible decisions is what the gateway did, or not every one was tried. */
  | "undetermined"
  /** The baseline decides something else: the policy changed, or the log misses context. */
  | "mismatch"
  /** The baseline is the log itself. */
  | "not-checked";

export interface CallSimulation {
  id: string;
  /** Line of the call's first event in the log. */
  line: number;
  ts: string;
  sessionId?: string;
  user?: string;
  tool: string;
  upstream?: string;
  /** What the gateway did, read from the log. */
  recorded: Verdict;
  baseline: Evaluation;
  candidate: Evaluation;
  /**
   * The pairs of decisions that can happen together: indexes into
   * baseline.verdicts and candidate.verdicts, one pair per distinct world of
   * answers to the missing inputs. Both policies see the same answers.
   */
  worlds: [number, number][];
  fidelity: Fidelity;
  /**
   * An earlier call of the session went differently under the candidate than
   * in the log. The agent saw other answers from then on, so what it asked
   * next is not what it would have asked: the decision is counterfactual.
   */
  downstream: boolean;
  /** The call was decided under a policy other than the baseline, by its logged policyHash. */
  policyChanged?: boolean;
  /**
   * More decision paths than `maxPaths`: not every world was tried, so the
   * decisions listed may not be all there are. Nothing about the call is exact.
   */
  truncated?: boolean;
}

export interface EngineOptions {
  /**
   * The answer to an approval the log never recorded: one the candidate asks
   * and the gateway did not. `unknown`, the default, tries both.
   */
  assumeApproval?: "approved" | "declined" | "unknown";
  /**
   * The salt the gateway hashed group names and topics with:
   * GUARDBEE_AUDIT_GROUP_SALT, or the file the gateway keeps for the log in
   * its state directory. Without it, group and topic conditions stay
   * possible.
   */
  groupSalt?: string;
  /** The most decision paths tried per call, both policies together; past it the call is undetermined. Default 64. */
  maxPaths?: number;
}

export interface EngineInput {
  log: AuditLogRead;
  /** The policy the log was written under, or `recorded` to take the logged decisions as they are. */
  baseline: SimulatedPolicy | "recorded";
  candidate: SimulatedPolicy;
  options?: EngineOptions;
}

export interface EngineRun {
  /** Every call with a logged decision, in log order. */
  calls: CallSimulation[];
  /** Calls the log left without a decision, such as a hook that asked the person. */
  open: number;
  /** policyHash of each policy, and which of them the log's events carry. */
  policyHashes: { baseline?: string; candidate: string; logged: string[]; baselineLogged: boolean | null };
  /** Whether the checks on tool results differ between the policies. */
  resultChecksDiffer: boolean;
}

/** The pipeline order of the stages; a refusal at an earlier stage wins. */
const STAGE_ORDER: Record<CallStage, number> = {
  exposure: 0,
  poisoning: 1,
  anomaly: 2,
  injection: 3,
  pin: 4,
  drift: 5,
  policy: 6,
  "toxic-flow": 7,
  egress: 8,
  quota: 9,
};
const CALL_STAGES = new Set<string>(Object.keys(STAGE_ORDER));
const APPROVAL_ANSWER = /^(approved|declined|timed-out|unavailable|input-required|asked):\s*/;

/** The rules a lock baseline names a definition change by, in place of `pin:<kind>`. */
const PIN_RULES_OF_A_LOCK = new Map<string, PinReading["kind"]>([
  ["lock:tool-changed", "changed"],
  ["lock:tool-added", "added"],
  ["lock:duplicate-name", "duplicate"],
]);

const approvalKey = (stage: string, ruleId?: string): string => (ruleId === undefined ? stage : `${stage}:${ruleId}`);

/** The stage that wrote an event, from its `stage` field or, in an older log, from how the gateway words it. */
export function stageOf(event: LoggedEvent): CallStage | "result" | "topic" | undefined {
  if (event.stage !== undefined) {
    if (CALL_STAGES.has(event.stage) || event.stage === "result" || event.stage === "topic") return event.stage as CallStage | "result" | "topic";
    return undefined;
  }
  const ruleId = event.ruleId ?? "";
  const reason = event.reason ?? "";
  if (event.type === "toxic_flow") return "toxic-flow";
  if (ruleId.startsWith("pin:") || PIN_RULES_OF_A_LOCK.has(ruleId)) return "pin";
  if (event.type === "approval") return /policy rule .* requires approval$/.test(reason) ? "policy" : /^\w[\w-]*: it is about /.test(reason) ? "topic" : "toxic-flow";
  if (event.type !== "blocked" && event.type !== "warn") return undefined;
  if (event.output !== undefined) return "result";
  if (ruleId.startsWith("anomaly:")) return "anomaly";
  if (ruleId === "classifier:injection" || ruleId === "judge:injection") return "injection";
  if (ruleId === "egress:credential") return "egress";
  if (ruleId.startsWith("quota:")) return "quota";
  if (reason.startsWith("withheld: ")) return "topic";
  if (/^(denied by )?policy rule /.test(reason)) return "policy";
  if (reason.includes("is not exposed by this gateway")) return "exposure";
  if (reason.endsWith("the tool is held back")) return "poisoning";
  if (reason.includes("(MCP03:2025)") || reason.startsWith("definition re-check failed")) return "drift";
  if (reason.startsWith("PII tokens passed on")) return undefined;
  return "injection";
}

/** What the toxic-flow check did, from its event. */
function toxicActionOf(event: LoggedEvent): Verdict["toxicFlow"] {
  if (event.action === "warn" || event.action === "approve" || event.action === "block") return event.action;
  const reason = event.reason ?? "";
  if (reason.endsWith("(taint.mode=strict)")) return "block";
  if (reason.endsWith("(taint.mode=warn)")) return "warn";
  return "approve";
}

/** What the log holds about one call: the gateway's decision and the readings it was made with. */
interface Recording {
  call: CallRecord;
  verdict: Verdict;
  /** Events written before the call went out, or all of them for a refused call. */
  before: LoggedEvent[];
  /** The stage that refused the call before it went out; absent for a forward. */
  refusalStage?: CallStage;
  approvals: { key: string; outcome: ApprovalOutcome }[];
  classifier?: ClassifierReading;
  judge?: JudgeReading;
  pin?: PinReading;
  drift?: DriftReading;
  poisoned?: string;
  /** Whether the egress check found a credential: known only when it ran. */
  credential: Truth;
  /** The result brought in personal data or a credential; unknown without a logged response. */
  piiFound: Truth;
  /** Whether a check on the result refused it; unknown when the log shows neither an answer nor such a refusal. */
  refusedAfterCall: Truth;
  /** The arguments, or a stand-in that tells different arguments apart for the anomaly checks. */
  argsKey: Record<string, unknown>;
  /** The arguments as the gateway saw them; absent when only a hash, or a masked copy, was logged. */
  args?: Record<string, unknown>;
  /** The line where the decision was made: the forward, the refusal, or a hook's question. */
  decided: number;
  /**
   * The call was decided under the reference policy, the baseline, by its
   * logged policyHash: what the log recorded at each stage is that policy's.
   * False under --baseline recorded, where that policy is not known.
   */
  trusted: boolean;
  /** Also no reload earlier in the period: the counters the log implies are the reference policy's. */
  countersTrusted: boolean;
}

function record(call: CallRecord): Recording | null {
  if (call.outcome === "open") return null;
  const asked = call.hook ? call.events.filter((entry) => entry.event.type === "approval" && (entry.event.reason ?? "").startsWith("asked:")) : [];
  // A hook question the person answered by letting the tool run
  const forwarded = call.call !== undefined || (asked.length > 0 && (call.response !== undefined || call.refusedAfterCall === true));
  const preRefusal = call.refusal && !call.refusedAfterCall ? call.refusal : undefined;
  if (!forwarded && !preRefusal) return null;
  const decided = call.call?.line ?? preRefusal?.line ?? asked[asked.length - 1]!.line;
  const before = call.events.filter((entry) => entry.line <= decided).map((entry) => entry.event);
  const approvals: Recording["approvals"] = [];
  const verdict: Verdict = { outcome: forwarded ? "forward" : "block", approvals: [] };
  let classifier: ClassifierReading | undefined;
  let judge: JudgeReading | undefined;
  let pin: PinReading | undefined;
  let pinFromCore = false;
  let drift: DriftReading | undefined;
  let credential: Truth = "unknown";
  for (const event of before) {
    const stage = stageOf(event);
    if (event.type === "approval" && (stage === "policy" || stage === "toxic-flow" || stage === "pin")) {
      const answer = APPROVAL_ANSWER.exec(event.reason ?? "")?.[1];
      const key = approvalKey(stage, event.ruleId);
      verdict.approvals.push(key);
      if (answer && answer !== "asked") approvals.push({ key, outcome: answer as ApprovalOutcome });
      else if (answer === "asked" && forwarded) approvals.push({ key, outcome: "approved" });
    }
    if (event.type === "toxic_flow") verdict.toxicFlow = toxicActionOf(event);
    if (event.type === "warn" && stage === "policy") verdict.policy = "warn";
    if (stage === "egress") credential = true;
    if (stage === "injection" && event.classifier && !classifier) {
      const audit = event.classifier;
      classifier = { ...(audit.score !== undefined ? { score: audit.score } : {}), audit };
    }
    if (stage === "injection" && event.judge && !judge) judge = judgeReading(event.judge);
    // The core's own pin event carries a stage; a tools/list finding never does, and the core's event, which follows it, wins
    if (stage === "pin" && event.ruleId && (!pin || (event.stage === "pin" && !pinFromCore))) {
      pinFromCore = event.stage === "pin";
      // The event's pin field names the change and an action a lock set; an older log has only the rule
      const kind = event.pin?.kind ?? PIN_RULES_OF_A_LOCK.get(event.ruleId) ?? (event.ruleId === "pin:added" ? "added" : "changed");
      pin = {
        kind,
        summary: (event.reason ?? "").replace(APPROVAL_ANSWER, "").split("\n")[0]!,
        ruleId: event.ruleId,
        ...(event.pin?.action ? { action: event.pin.action } : {}),
      };
    }
    if (stage === "drift" && !(event.reason ?? "").startsWith("definition re-check failed")) drift = { status: "drifted", reason: event.reason ?? "" };
  }
  let refusalStage: CallStage | undefined;
  let poisoned: string | undefined;
  if (preRefusal) {
    const event = preRefusal.event;
    const stage = stageOf(event);
    refusalStage = stage !== undefined && CALL_STAGES.has(stage) ? (stage as CallStage) : "injection";
    verdict.stage = refusalStage;
    if (event.ruleId !== undefined) verdict.ruleId = event.ruleId;
    if (event.type === "approval") {
      const answer = APPROVAL_ANSWER.exec(event.reason ?? "")?.[1];
      if (answer && answer !== "asked" && answer !== "approved") verdict.approval = answer as ApprovalOutcome;
    }
    if (refusalStage === "poisoning") poisoned = (event.reason ?? "").replace(/ — the tool is held back$/, "");
  } else if (call.call?.event.ruleId !== undefined) {
    verdict.ruleId = call.call.event.ruleId;
  } else if (!call.call) {
    const ruleId = before.find((event) => event.type === "approval" && event.ruleId !== undefined)?.ruleId;
    if (ruleId !== undefined) verdict.ruleId = ruleId;
  }
  const hits = call.response?.event.piiHits;
  const piiFound: Truth = call.response ? hits !== undefined && Object.values(hits).some((count) => count > 0) : "unknown";
  // A call the gateway refused before it went out has no result the log could show
  const refusedAfterCall: Truth = !forwarded ? "unknown" : call.refusedAfterCall ? true : call.response ? false : "unknown";
  const args = call.args && !holdsMaskedCredential(call.args) ? call.args : undefined;
  return {
    call,
    verdict,
    before,
    ...(refusalStage ? { refusalStage } : {}),
    approvals,
    ...(classifier ? { classifier } : {}),
    ...(judge ? { judge } : {}),
    ...(pin ? { pin } : {}),
    ...(drift ? { drift } : {}),
    ...(poisoned !== undefined ? { poisoned } : {}),
    credential,
    piiFound,
    refusedAfterCall,
    argsKey: call.args ?? { inputHash: call.inputHash ?? call.id },
    ...(args ? { args } : {}),
    decided,
    trusted: false,
    countersTrusted: false,
  };
}

/** Whether a person approved a changed definition in this decision, which pins it for every later call. */
const approvedPin = (verdict: Verdict): boolean => verdict.approvals.some((key) => key === "pin" || key.startsWith("pin:")) && !(verdict.outcome === "block" && verdict.stage === "pin");

const driftOn = (simulated: SimulatedPolicy): boolean => simulated.policy.interceptors.definitionDrift?.enabled !== false;

/**
 * What decides which definition of a changed tool the gateway shows the
 * agent, and holds back: with the checks on, onChange for a change since
 * the tool was pinned, and the drift action for one during the session.
 * Two policies that agree on it show the same definition over the same
 * history. The shown definition is what the poisoning check scans, what
 * the session pins and later re-checks against, and what the label
 * heuristic reads.
 */
function shownBy(simulated: SimulatedPolicy): string {
  const { definitionDrift, promptInjection } = simulated.policy.interceptors;
  if (definitionDrift?.enabled === false) return "off";
  return `${definitionDrift?.onChange ?? "approve"}/${definitionDrift?.action ?? promptInjection?.action ?? "block"}`;
}

/** The labels a policy's decision on a call reads: those its rules and quotas name, and those its checks look for. */
function labelsRead(simulated: SimulatedPolicy): Set<Label> {
  const { rules, quotas, taint, interceptors } = simulated.policy;
  const read = new Set<Label>();
  for (const rule of rules) if (rule.match.label !== undefined) read.add(rule.match.label as Label);
  for (const quota of quotas) if (quota.match.label !== undefined) read.add(quota.match.label as Label);
  // The toxic-flow check and the egress check read whether the tool can send data out
  if (taint.mode !== "off" || interceptors.egressSecrets?.enabled !== false) read.add("egress");
  // The anomaly checks count sensitive reads and destructive calls
  if ((interceptors.anomaly as AnomalyConfig | undefined)?.enabled) {
    read.add("sensitive");
    read.add("destructive");
  }
  return read;
}

/** How far the recorded run got at a stage: past it, refused there, or it never got there. */
function recordedAt(recording: Recording, stage: CallStage): "passed" | "refused" | "unknown" {
  if (recording.verdict.outcome === "forward") return "passed";
  const at = STAGE_ORDER[recording.refusalStage ?? "exposure"];
  const here = STAGE_ORDER[stage];
  return here < at ? "passed" : here === at ? "refused" : "unknown";
}

function judgeReading(logged: NonNullable<LoggedEvent["judge"]>): JudgeReading {
  if (logged.error !== undefined || logged.verdict === undefined || logged.confidence === undefined) return { error: logged.error ?? "no verdict recorded" };
  return {
    verdict: logged.verdict,
    confidence: logged.confidence,
    reason: "",
    model: { name: logged.model, ...(logged.version ? { version: logged.version } : {}) } as Extract<JudgeReading, { verdict: unknown }>["model"],
    latencyMs: logged.latencyMs ?? 0,
    cached: logged.cached ?? false,
  };
}

/** The decision config the core reads, from a simulated policy; judge and classifier get no endpoint, as none is called. */
function decisionConfig(simulated: SimulatedPolicy): DecisionConfig {
  const { tools, rules, defaults, topics, taint, quotas, interceptors } = simulated.policy;
  return {
    tools,
    rules: rules as PolicyRule[],
    defaults,
    topics,
    taint,
    quotas,
    interceptors,
    ...(simulated.judge ? { judge: { ...simulated.judge, endpoint: "", allowRemote: false, budgetMs: 0, cacheSize: 0 } } : {}),
    ...(simulated.classifier ? { classifier: { ...simulated.classifier, timeoutMs: 0 } } : {}),
  } as DecisionConfig;
}

/** The settings of the injection checks on arguments: when equal, a recorded outcome stands for both policies. */
function injectionSettings(simulated: SimulatedPolicy): string {
  const { interceptors } = simulated.policy;
  const classifier = simulated.classifier?.apply.includes("arguments") ? { warnAt: simulated.classifier.warnAt, blockAt: simulated.classifier.blockAt, onError: simulated.classifier.onError } : null;
  return stable({ promptInjection: interceptors.promptInjection ?? null, classifier, judge: simulated.judge ?? null });
}

/** What decides whether the egress check finds a credential, apart from its action. */
function egressDetection(simulated: SimulatedPolicy): string {
  const { interceptors } = simulated.policy;
  return stable({ enabled: interceptors.egressSecrets?.enabled !== false, allowTools: interceptors.egressSecrets?.allowTools ?? [], detokenize: interceptors.piiMasking?.detokenizeForEgress ?? false });
}

/**
 * How a policy's quotas compare with the recording's: the same, the same
 * with limits no lower, which passes every call the recording passed, or
 * otherwise.
 */
function quotaRelation(policy: SimulatedPolicy, reference: SimulatedPolicy): "same" | "looser" | "other" {
  const mine = policy.policy.quotas;
  const theirs = reference.policy.quotas;
  if (stable(mine) === stable(theirs)) return "same";
  if (mine.length !== theirs.length) return "other";
  const looser = mine.every((rule, index) => rule.limit >= theirs[index]!.limit && stable({ ...rule, limit: 0 }) === stable({ ...theirs[index]!, limit: 0 }));
  return looser ? "looser" : "other";
}
const anomalySettings = (simulated: SimulatedPolicy): string => stable(simulated.policy.interceptors.anomaly ?? null);

/** What a tool's poisoning check reads: its settings, its action, which falls back to promptInjection's, and the description the policy sets. */
const poisoningSettings = (simulated: SimulatedPolicy, tool: string): string => {
  const { toolPoisoning, promptInjection } = simulated.policy.interceptors;
  return stable({ toolPoisoning: toolPoisoning ?? null, action: toolPoisoning?.action ?? promptInjection?.action ?? "block", description: simulated.policy.tools.descriptions[tool] ?? null });
};

/** What decides whether a definition re-check runs and what it finds, apart from its action. */
const driftSettings = (simulated: SimulatedPolicy): string => {
  const drift = simulated.policy.interceptors.definitionDrift;
  return stable({ enabled: drift?.enabled !== false, recheck: drift?.recheck ?? "every-call" });
};

/**
 * What decides what happens to a tool result or a resource, the judge
 * aside: injection and topic checks on it, and what counts as personal data.
 * When two policies agree on all of it, a result the log shows is the result
 * both would have let through, with the same personal data in it.
 */
function resultSettings(simulated: SimulatedPolicy): string {
  const { interceptors, rules, topics } = simulated.policy;
  const classifier = simulated.classifier;
  return stable({
    toolResultInjection: interceptors.toolResultInjection ?? null,
    promptInjection: interceptors.promptInjection?.action ?? null,
    documents: interceptors.documents ?? null,
    piiMasking: interceptors.piiMasking ?? null,
    classifier: classifier && (classifier.apply.includes("results") || classifier.apply.includes("resources")) ? { warnAt: classifier.warnAt, blockAt: classifier.blockAt, onError: classifier.onError, apply: classifier.apply } : null,
    topicRules: rules.filter((rule) => rule.match.topic !== undefined),
    topics: rules.some((rule) => rule.match.topic !== undefined) ? topics : [],
  });
}

/** The judge asks about a tool result only when its checks found it borderline, or with scope: results about every one. */
const judgeSettings = (simulated: SimulatedPolicy): string => stable(simulated.judge ?? null);

/**
 * How a policy's settings compare with the reference's, the policy the log's
 * outcomes came from. Where a setting is the same, what the log recorded at
 * that stage stands for the policy. Without a reference every comparison
 * fails: an outcome the log recorded under settings nobody knows stands for
 * no policy.
 */
interface Comparison {
  reference: SimulatedPolicy | null;
  injection: boolean;
  egress: boolean;
  quotas: "same" | "looser" | "other";
  anomaly: boolean;
  drift: boolean;
  /** The checks on results, the judge aside. */
  result: boolean;
  judge: boolean;
  /** Either policy's judge may ask about every tool result. */
  judgeOnResults: boolean;
  /** Topic hashes in the log name the topics this policy defines. */
  topics: boolean;
}

function compare(policy: SimulatedPolicy, reference: SimulatedPolicy | null): Comparison {
  if (!reference) return { reference, injection: false, egress: false, quotas: "other", anomaly: false, drift: false, result: false, judge: false, judgeOnResults: true, topics: false };
  return {
    reference,
    injection: injectionSettings(policy) === injectionSettings(reference),
    egress: egressDetection(policy) === egressDetection(reference),
    quotas: quotaRelation(policy, reference),
    anomaly: anomalySettings(policy) === anomalySettings(reference),
    drift: driftSettings(policy) === driftSettings(reference),
    result: resultSettings(policy) === resultSettings(reference),
    judge: judgeSettings(policy) === judgeSettings(reference),
    judgeOnResults: policy.judge?.scope === "results" || reference.judge?.scope === "results",
    topics: stable(policy.policy.topics) === stable(reference.policy.topics) && reference.policy.rules.some((rule) => rule.match.topic !== undefined),
  };
}

/** Arguments that may hold PII tokens: the gateway puts values back before the egress check, so the logged arguments are not what it checked. */
const holdsTokens = (value: unknown): boolean => /<pii:[a-z0-9_]+:[0-9a-f]{8}>/.test(JSON.stringify(value));

/** Group names the policy's rules and quotas test for. */
function groupNames(simulated: SimulatedPolicy): string[] {
  const names = new Set<string>();
  for (const rule of simulated.policy.rules) if (rule.match.group !== undefined) names.add(rule.match.group);
  for (const quota of simulated.policy.quotas) if (quota.match.group !== undefined) names.add(quota.match.group);
  return [...names].sort();
}

/**
 * One leg of the lethal trifecta in one policy's session. An unknown leg
 * carries why it is unknown: the facts it hangs on. Two unknown legs with the
 * same facts have the same value, so both policies, and both stages of one
 * call, branch on it together.
 */
interface Leg {
  seen: Truth;
  why: Set<string>;
  from: string | null;
}

const legOf = (seen: boolean): Leg => ({ seen, why: new Set(), from: seen ? "an earlier call" : null });
const unknownLeg = (why: string, from: string | null = null): Leg => ({ seen: "unknown", why: new Set([why]), from });

/** One session as one policy sees it. */
interface SessionSim {
  untrusted: Leg;
  sensitive: Leg;
  /** The legs were set from the log's first snapshot of the session in the period. */
  started: boolean;
  anomaly: AnomalyDetector | null;
  /** How the calls and refusals the anomaly checks counted differ from the log's. */
  anomalyCounts: AnomalyDrift;
}

/**
 * The anomaly checks count calls and refusals separately. Extra refusals
 * alone leave every check but repeated blocks where the gateway had it;
 * whether they lock the session is bounded from the refusals in its window.
 */
interface AnomalyDrift {
  /** Calls counted that the gateway did not count. */
  moreCalls: boolean;
  /** Refusals counted that the gateway did not count. */
  moreBlocks: boolean;
  fewer: boolean;
  /** The extra refusals may have locked the session. */
  mayLock: boolean;
  /** When this policy may have counted a refusal, in milliseconds. */
  refusals: number[];
  /** The recount counted a call or a refusal that some world of answers did not: it no longer stands for every world. */
  unsure: boolean;
}

/**
 * How what a policy counted differs from what the gateway counted: events
 * it counted that the gateway did not, and the other way round. With
 * neither, the gateway's readings stand for the policy. With fewer only, a
 * check the gateway passed cannot trip: every count is at most the
 * gateway's at the same moment, and the checks trip only above a limit.
 */
interface CountDrift {
  more: boolean;
  fewer: boolean;
  /**
   * The recount counted a call in a way some world of answers did not: one
   * that went out in one world and not in another, or that the recount took
   * while the call was refused at a later look. The recount alone no longer
   * stands for every world.
   */
  unsure: boolean;
}

/** What the engine knows of a session beyond its calls. */
interface SessionInfo {
  /** One process wrote it: its taint never reset in the middle. */
  oneProcess: boolean;
  /** The log holds the session from its start: its counters start at zero. */
  complete: boolean;
  /** Events that may raise its taint, by line, in order, with when they were written in milliseconds. */
  taintLines: { line: number; at: number }[];
}

/** The legs a decision reads: the policy rules early, the toxic-flow check after any question they asked. */
interface DecisionLegs {
  late: { untrusted: Leg; sensitive: Leg };
  /** What the policy rules may have seen, when a result may have come in between them and the toxic-flow check. */
  early: { untrusted: Leg | null; sensitive: Leg | null };
}

/**
 * A missing input the engine branches on: each option is one possible answer.
 * `key` names the fact, so both policies see the same answer in one world:
 * the same approval, the same score, the same arguments.
 */
type Choose = <T>(key: string, options: readonly T[], input: UnknownInput | readonly UnknownInput[]) => T;

interface PathResult {
  verdict: Verdict;
  countsAsRefusal: boolean;
  /** Inputs this path approximated rather than branched on. */
  approximated: UnknownInput[];
}

/** One policy's answers to the missing inputs, and the decision they lead to. */
interface Explored<R> {
  answers: Map<string, number>;
  result: R;
}

/**
 * Run `run` once for every combination of answers its choose() calls can
 * take that extends `start`, depth first, the first option first, while the
 * budget lasts. `branched` collects the inputs it branched on.
 */
async function explore<R>(run: (choose: Choose) => Promise<R>, start: Map<string, number>, budget: { left: number }, branched: Set<UnknownInput>): Promise<{ results: Explored<R>[]; truncated: boolean }> {
  const results: Explored<R>[] = [];
  const pending: Map<string, number>[] = [new Map(start)];
  while (pending.length > 0) {
    if (budget.left <= 0) return { results, truncated: true };
    budget.left--;
    const answers = new Map(pending.pop()!);
    const choose: Choose = (key, options, input) => {
      if (options.length === 0) throw new Error(`nothing to choose for ${key}`);
      if (options.length === 1) return options[0]!;
      for (const name of typeof input === "string" ? [input] : input) branched.add(name);
      const known = answers.get(key);
      if (known !== undefined) return options[Math.min(known, options.length - 1)]!;
      for (let index = options.length - 1; index >= 1; index--) pending.push(new Map([...answers, [key, index]]));
      answers.set(key, 0);
      return options[0]!;
    };
    const result = await run(choose);
    results.push({ answers, result });
  }
  return { results, truncated: false };
}

const verdictKey = (verdict: Verdict): string => stable(verdict);

function toVerdict(decision: CallDecision): Verdict {
  const verdict: Verdict = {
    outcome: decision.action,
    approvals: decision.approvals.map((asked) => approvalKey(asked.stage, asked.ruleId)),
  };
  if (decision.stage) verdict.stage = decision.stage;
  if (decision.ruleId !== undefined) verdict.ruleId = decision.ruleId;
  if (decision.policy) verdict.policy = decision.policy.action;
  if (decision.toxicFlow && decision.toxicFlow.action !== "allow") verdict.toxicFlow = decision.toxicFlow.action;
  if (decision.approval) verdict.approval = decision.approval;
  if (decision.action === "forward" && (decision.mask.force || decision.mask.fields)) verdict.mask = { force: decision.mask.force, fields: [...(decision.mask.fields ?? [])].sort() };
  return verdict;
}

/** Scores to try for a classifier reading that was not logged: the ends of what is known and every threshold between. */
function classifierScores(range: [number, number], thresholds: readonly number[]): number[] {
  const [low, high] = range;
  const below = high >= 1 ? 1 : Math.max(low, high - 1e-6);
  const scores = new Set([low, ...thresholds.filter((t) => t >= low && t < high), below]);
  return [...scores].sort((a, b) => a - b);
}

const unknownJudge = (model: string): JudgeReading[] =>
  (["benign", "suspicious", "malicious"] as const).map((verdict) => ({
    verdict,
    confidence: 1,
    reason: "",
    model: { name: model } as Extract<JudgeReading, { verdict: unknown }>["model"],
    latencyMs: 0,
    cached: false,
  }));

/** Whether a refusal at this stage counts toward anomaly.repeatedBlocks, as the gateway counts it. */
function recordedCountsAsRefusal(recording: Recording): boolean {
  const { verdict } = recording;
  if (verdict.outcome === "forward") return false;
  if (verdict.stage === "anomaly" || verdict.stage === "quota") return false;
  return verdict.approval !== "unavailable" && verdict.approval !== "input-required";
}

/**
 * What else the anomaly checks may have found, beside a recount that cannot
 * see every call: nothing, any check the call can trip, or a session locked
 * by repeated blocks.
 */
function anomalyOthers(recount: AnomalyReading, labels: readonly Label[]): AnomalyReading[] {
  const kinds: AnomalyKind[] = ["call_burst", ...(labels.includes("sensitive") ? (["sensitive_sweep"] as const) : []), ...(labels.includes("destructive") ? (["destructive_burst"] as const) : [])];
  const others: AnomalyReading[] = [
    { locked: null, found: [], blocking: true },
    ...kinds.map((kind): AnomalyReading => ({ locked: null, found: [{ kind, reason: "", fresh: true }], blocking: true })),
    { locked: "repeated blocks the log does not show", found: [], blocking: true },
  ];
  const same = (reading: AnomalyReading) => (reading.locked !== null) === (recount.locked !== null) && stable(reading.found.map((found) => found.kind)) === stable(recount.found.map((found) => found.kind));
  return others.filter((reading) => !same(reading));
}

/** A refusal before a stage means the call never got there. */
const reaches = (verdict: Verdict, stage: CallStage): boolean => verdict.outcome === "forward" || STAGE_ORDER[verdict.stage!] >= STAGE_ORDER[stage];

/** Taint the log shows for the session at a point: before the call for a decision, after the event for a result or resource. */
type Snapshot = { sawUntrusted: boolean; sawSensitive: boolean } | undefined;

/** One policy replayed over the whole log: its own taint per session, its own counters. */
class PolicyReplay {
  readonly config: DecisionConfig;
  private readonly sessions = new Map<string, SessionSim>();
  private readonly quotas: QuotaStore;
  /** Quota counters, by rule and who shares them, whose calls differ from the log's. */
  private readonly quotaCounts = new Map<string, CountDrift>();
  /** Per call: whether the quota recount counted it. */
  private readonly recountTook = new Map<string, boolean>();
  /** Per call: whether it went out under this policy, and how sure its result is. */
  private readonly outcomes = new Map<string, { forward: Truth; resultKnown: boolean }>();
  private readonly groups: string[];
  /** This policy against the reference, for what the log recorded under it. */
  readonly known: Comparison;
  /** This policy against settings nobody knows: what the log recorded under another policy, or under --baseline recorded. */
  private readonly unknown: Comparison;
  private readonly judgeModel: string | undefined;
  /** Tools whose pinned definition this policy may have approved otherwise than the log did: what is pending for them is no longer the log's. */
  private readonly pinsDiverged = new Set<string>();
  /** The labels this policy's decisions read. */
  private readonly labelsRead: Set<Label>;
  /** Calls whose labels this policy tried every way, since the definition they come from is not known. */
  private readonly labelsVaried = new Set<string>();

  constructor(
    readonly policy: SimulatedPolicy,
    readonly role: "baseline" | "candidate",
    /** The policy the log was written under; null when only the log itself is known. */
    recording: SimulatedPolicy | null,
    private readonly clock: { now: number },
    private readonly info: Map<string, SessionInfo>,
    /** When the period starts, in milliseconds: the log shows nothing earlier. */
    private readonly periodStart: number,
    /** The processes that wrote the period, as the reader found them. */
    private readonly processes: AuditLogRead["processes"],
    private readonly options: Required<Pick<EngineOptions, "assumeApproval">> & Pick<EngineOptions, "groupSalt"> & { thresholds: number[] },
    /** The tools the log shows a definition change for, and those a lock baseline found. */
    private readonly changes: { tools: ReadonlySet<string>; locked: ReadonlySet<string>; complete: boolean },
  ) {
    this.config = decisionConfig(policy);
    this.quotas = new QuotaStore(() => clock.now);
    this.groups = groupNames(policy);
    // Without the recording policy nothing the log recorded stands for a setting: it may have been anything
    this.known = compare(policy, recording);
    this.unknown = compare(policy, null);
    this.judgeModel = policy.judge?.model;
    this.labelsRead = labelsRead(policy);
  }

  /**
   * A lock under enforce refused the call at the pin stage. The lock sets
   * the action whatever onChange says: the gateway holds the change back,
   * shows the pinned definition and blocks the call, under any policy that
   * keeps the definition checks on. So the call, and every stage before
   * the pin stage, does not depend on onChange.
   */
  private lockRefused(recording: Recording): boolean {
    return recording.pin?.action === "block" && recordedAt(recording, "pin") === "refused" && driftOn(this.policy);
  }

  /**
   * Whether the definition the gateway shows this policy for the call's
   * tool, and the change it holds back, may differ from what the log shows.
   * Only a tool whose definition changed can differ, and only when the
   * policy may show it otherwise than the log did: under another onChange
   * or drift action, under settings the log does not name, after a reload
   * that may have moved them, after an approval of the change that this
   * policy may have decided otherwise, or in a session that began before
   * the period, which may list the tools again when the policy takes over.
   * A change logged before the log starts is not seen, so a log that does
   * not hold every process of the period from its start leaves every tool
   * in doubt under another onChange.
   */
  private definitionUnknown(sessionKey: string, recording: Recording): boolean {
    const { call } = recording;
    if (call.hook) return false;
    const seen = this.changes.tools.has(call.tool);
    if (!seen && this.changes.complete) return false;
    if (this.lockRefused(recording)) return false;
    // An approval this policy may not have made pins the new definition, and a later tools/list shows it
    if (this.pinsDiverged.has(call.tool)) return true;
    // A session that began before the period may list the tools again when the policy takes over, as after a
    // policy update, and find them changed since: an approval in another session pinned the new definition
    if (seen && !this.info.get(sessionKey)!.complete) return true;
    const { reference } = this.against(recording.trusted);
    if (!reference || shownBy(this.policy) !== shownBy(reference)) return true;
    return seen && !recording.countersTrusted;
  }

  /** What the log recorded about a call, or a resource read, stands for the reference's settings only when it was decided under them. */
  private against(trusted: boolean): Comparison {
    return trusted ? this.known : this.unknown;
  }

  /** The same for counters: a reload earlier in the period may have reset or moved them. */
  private countersAgainst(recording: Recording): Comparison {
    return recording.countersTrusted ? this.known : this.unknown;
  }

  private session(key: string): SessionSim {
    let session = this.sessions.get(key);
    if (!session) {
      const anomaly = this.policy.policy.interceptors.anomaly as AnomalyConfig | undefined;
      session = {
        untrusted: legOf(false),
        sensitive: legOf(false),
        started: false,
        anomaly: anomaly?.enabled ? new AnomalyDetector(anomaly, () => this.clock.now) : null,
        anomalyCounts: { moreCalls: false, moreBlocks: false, fewer: false, mayLock: false, refusals: [], unsure: false },
      };
      this.sessions.set(key, session);
    }
    return session;
  }

  /**
   * The session's taint at its first point in the period is the log's: the
   * candidate takes over from there. Without a snapshot it is not known.
   * Returns true when this point started the session.
   */
  private begin(key: string, snapshot: Snapshot): boolean {
    const session = this.session(key);
    if (session.started) return false;
    session.started = true;
    session.untrusted = snapshot ? legOf(snapshot.sawUntrusted) : unknownLeg(`snapshot:${key}`);
    session.sensitive = snapshot ? legOf(snapshot.sawSensitive) : unknownLeg(`snapshot:${key}`);
    return true;
  }

  /** The tool's labels under this policy, and whether they are only the logged ones standing in for a heuristic. */
  labels(call: CallRecord, trusted: boolean): { labels: Label[]; approximate: boolean } {
    // A hook labels the agent's tools by itself; the policy's labels do not apply
    if (call.hook) return { labels: call.labels as Label[], approximate: false };
    const own = this.policy.policy.labels[call.tool];
    if (own) return { labels: [...own] as Label[], approximate: false };
    // The log has the labels of the recording policy: an override there, or in a policy nobody knows, hides the heuristic's
    const { reference } = this.against(trusted);
    const overridden = reference === null || (reference !== this.policy && reference.policy.labels[call.tool] !== undefined);
    return { labels: call.labels as Label[], approximate: overridden };
  }

  /** Whether the call's groups and topics were hashed with the salt the simulator has. */
  private salted(call: CallRecord): boolean {
    const { groupSalt } = this.options;
    return groupSalt !== undefined && call.saltId !== undefined && call.saltId === saltId(groupSalt);
  }

  /** The caller's groups that the policy tests for, or unknown. */
  private groupsOf(call: CallRecord): string[] | "unknown" {
    if (this.groups.length === 0 || call.user === undefined) return [];
    if (!this.salted(call)) return "unknown";
    const salt = this.options.groupSalt!;
    // Written with this salt: no groups means the caller had none
    return this.groups.filter((name) => call.groups?.includes(hashGroup(name, salt)));
  }

  private topicsOf(call: CallRecord, args: Record<string, unknown> | undefined, same: Comparison): string[] | "unknown" {
    if (!this.config.rules.some((rule) => rule.match.topic !== undefined)) return [];
    if (args) return topicsIn(this.config, args);
    if (!same.topics || !this.salted(call)) return "unknown";
    const salt = this.options.groupSalt!;
    return (this.config.topics ?? []).map((topic) => topic.id).filter((id) => call.topics?.includes(hashTopic(id, salt)));
  }

  /**
   * The taint a decision may see: the session's legs, made unknown where the
   * log cannot vouch for them. A result of another call of the session that
   * arrives while this one is being decided may or may not count: one logged
   * after the call's first event, or, when that event is the answer to a
   * question the policy rules asked, one logged while the question may have
   * been open. Such a result may come in after the policy rules read the
   * taint and before the toxic-flow check does, so the rules get an early
   * leg of their own, never seen when the late one is not. In a log whose
   * processes cannot be told apart, a leg the log shows clean may be clean
   * because the process restarted.
   */
  private legsFor(sessionKey: string, recording: Recording, begun: boolean): DecisionLegs {
    const session = this.session(sessionKey);
    const { call } = recording;
    const info = this.info.get(sessionKey)!;
    const first = call.events[0]!;
    const lines = info.taintLines;
    const after = (line: number) => {
      let low = 0;
      let high = lines.length;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (lines[mid]!.line <= line) low = mid + 1;
        else high = mid;
      }
      return low;
    };
    // Results of other calls between this call's first event and its decision
    const next = after(first.line);
    const concurrent = next < lines.length && lines[next]!.line < recording.decided;
    // The rules asked before anything was logged: the question was open for at most the approval timeout
    const asked = first.event.type === "approval" && stageOf(first.event) === "policy";
    let earlyFrom = next;
    if (asked) {
      // Without the reference, the question may have been open since the session began
      const { reference } = this.against(recording.trusted);
      const timeout = reference ? (reference.policy.approval?.timeoutSeconds ?? 120) * 1000 : Infinity;
      const since = Date.parse(first.event.ts) - timeout - 1000;
      while (earlyFrom > 0 && lines[earlyFrom - 1]!.at >= since) earlyFrom--;
    }
    const adjust = (leg: Leg, logged: boolean | undefined): Leg => {
      if (leg.seen === true) {
        if (info.oneProcess || logged === true) return leg;
        return unknownLeg(`${this.role}:process:${call.id}`, leg.from);
      }
      if (concurrent) return { seen: "unknown", why: new Set([...leg.why, `${this.role}:concurrent:${call.id}`]), from: leg.from ?? "a call in parallel" };
      if (leg.seen === "unknown" && !info.oneProcess && logged !== true) return { ...leg, why: new Set([...leg.why, `${this.role}:process:${call.id}`]) };
      return leg;
    };
    const late = { untrusted: adjust(session.untrusted, call.taint?.sawUntrusted), sensitive: adjust(session.sensitive, call.taint?.sawSensitive) };
    const early: DecisionLegs["early"] = { untrusted: null, sensitive: null };
    // Nothing came in while the decision ran: the rules saw what the check saw
    if (!concurrent && earlyFrom === next && !(asked && begun)) return { late, early };
    // The legs before the first result that may have come in late; a session that began here began from a snapshot taken after the question
    const before = earlyFrom < next ? this.legsBefore(sessionKey, lines[earlyFrom]!.line) : { untrusted: session.untrusted, sensitive: session.sensitive };
    for (const name of ["untrusted", "sensitive"] as const) {
      const leg = asked && begun && before[name].seen === true ? unknownLeg(`snapshot:${call.id}`) : before[name];
      early[name] = leg.seen === true ? null : leg;
    }
    return { late, early };
  }

  /** Per session, the legs just before each event that may raise them, in log order. */
  private readonly marks = new Map<string, { line: number; untrusted: Leg; sensitive: Leg }[]>();

  /** Remember the session's legs before the event at `line` may raise them. */
  mark(sessionKey: string, line: number): void {
    const session = this.session(sessionKey);
    let marks = this.marks.get(sessionKey);
    if (!marks) this.marks.set(sessionKey, (marks = []));
    marks.push({ line, untrusted: session.untrusted, sensitive: session.sensitive });
  }

  /** The session's legs just before the event at `line`. */
  private legsBefore(sessionKey: string, line: number): { untrusted: Leg; sensitive: Leg } {
    const marks = this.marks.get(sessionKey) ?? [];
    const found = marks.find((mark) => mark.line >= line);
    const session = this.session(sessionKey);
    return found ? { untrusted: found.untrusted, sensitive: found.sensitive } : { untrusted: session.untrusted, sensitive: session.sensitive };
  }

  /**
   * Get ready to decide one call under this policy: `path` decides it in one
   * world of answers to the missing inputs, `finish` gathers the decisions
   * of every world and does what the gateway does after deciding.
   */
  prepare(sessionKey: string, recording: Recording): { path: (choose: Choose) => Promise<PathResult>; finish: (results: PathResult[], branched: Set<UnknownInput>, truncated: boolean) => Evaluation } {
    const { call } = recording;
    const begun = this.begin(sessionKey, call.taint);
    const legs = this.legsFor(sessionKey, recording, begun);
    const taint: TaintView = { untrusted: legs.late.untrusted.seen, sensitive: legs.late.sensitive.seen };
    const { labels, approximate } = this.labels(call, recording.trusted);
    const unknownDefinition = this.definitionUnknown(sessionKey, recording);
    // Labels the policy does not set come from the definition shown: when that is not known, they are tried every way
    const varyLabels = unknownDefinition && this.policy.policy.labels[call.tool] === undefined;
    if (varyLabels) this.labelsVaried.add(call.id);
    const sameLabels = !varyLabels && stable([...labels].sort()) === stable([...call.labels].sort());
    const path = call.hook ? this.hookPath(recording, legs, labels) : this.gatewayPath(sessionKey, recording, legs, labels, sameLabels, unknownDefinition, varyLabels);

    const finish = (results: PathResult[], branched: Set<UnknownInput>, truncated: boolean): Evaluation => {
      const verdicts: Verdict[] = [];
      const seen = new Set<string>();
      for (const { verdict } of results) {
        const key = verdictKey(verdict);
        if (!seen.has(key)) {
          seen.add(key);
          verdicts.push(verdict);
        }
      }
      const approximations = new Set<UnknownInput>(results.flatMap((result) => result.approximated));
      if (approximate) approximations.add("labels");
      // Worlds nobody tried may go either way
      const forward: Truth = truncated ? "unknown" : verdicts.every((v) => v.outcome === "forward") ? true : verdicts.every((v) => v.outcome === "block") ? false : "unknown";
      // A result this policy lets through is the logged one only when it checks results as the recording did
      const sameResult = this.resultChecksSame(recording);
      if (forward !== false && !sameResult) approximations.add("result");
      const resultKnown = !truncated && sameResult && verdicts.every((verdict) => verdict.outcome === "block" || this.sameResultFor(verdict, recording, taint));
      this.outcomes.set(call.id, { forward, resultKnown });
      // Labels tried every way may have counted under any quota and in any anomaly check, as untried worlds may
      if (!call.hook) this.count(sessionKey, recording, results, varyLabels ? [...LABELS] : labels, sameLabels, forward, resultKnown, truncated || varyLabels);
      // An approval of a changed definition is stored and holds for every later call of the tool
      const pinned = approvedPin(recording.verdict);
      if (!call.hook && this.changes.tools.has(call.tool) && (truncated || results.some((result) => approvedPin(result.verdict) !== pinned))) this.pinsDiverged.add(call.tool);

      const certain = verdicts.length === 1 && !truncated && approximations.size === 0;
      const unknown = certain ? [] : [...new Set<UnknownInput>([...(verdicts.length > 1 || truncated ? branched : []), ...approximations])].sort();
      return { verdicts, certain, unknown, taint };
    };
    return { path, finish };
  }

  /**
   * Whether this policy checks the call's result as the recording did. A
   * different judge only matters for a result the checks found borderline,
   * which the log shows, or when a judge asks about every result.
   */
  resultChecksSame(recording: Recording): boolean {
    const same = this.against(recording.trusted);
    if (!same.result) return false;
    if (same.judge) return true;
    return !same.judgeOnResults && !recording.call.events.some((entry) => stageOf(entry.event) === "result");
  }

  /** Topic rules on a result read the policy rule that decided the call and the session's taint: the same as the log's, or the log does not answer. */
  private sameResultFor(verdict: Verdict, recording: Recording, taint: TaintView): boolean {
    const topicRules = this.config.rules.filter((rule) => rule.match.topic !== undefined);
    if (topicRules.length === 0) return true;
    if ((verdict.ruleId ?? "") !== (recording.verdict.ruleId ?? "")) return false;
    if (!topicRules.some((rule) => rule.match.session !== undefined)) return true;
    const logged = recording.call.taint;
    return logged !== undefined && taint.untrusted === logged.sawUntrusted && taint.sensitive === logged.sawSensitive;
  }

  /** After a decision: the counters this policy's gateway would have moved, and whether the log still answers for them. */
  private count(sessionKey: string, recording: Recording, results: PathResult[], labels: Label[], sameLabels: boolean, forward: Truth, resultKnown: boolean, truncated: boolean): void {
    const session = this.session(sessionKey);
    const { call } = recording;
    const refusedAfter: Truth = forward === false ? false : resultKnown ? recording.refusedAfterCall : "unknown";
    const same = this.countersAgainst(recording);
    if (session.anomaly) {
      const drift = session.anomalyCounts;
      if (!same.anomaly || !sameLabels) drift.moreCalls = drift.moreBlocks = drift.fewer = drift.mayLock = true;
      // Untried worlds may have counted anything
      if (truncated) drift.moreCalls = drift.moreBlocks = drift.fewer = drift.mayLock = drift.unsure = true;
      const recordedReached = recordedAt(recording, "anomaly") !== "unknown";
      const recordedRefusal = recordedCountsAsRefusal(recording) || recording.refusedAfterCall === true;
      let mayRefuse = false;
      const reachedIn = new Set(results.map((result) => reaches(result.verdict, "anomaly")));
      const refusedIn = new Set(results.map((result) => result.countsAsRefusal || (result.verdict.outcome === "forward" && refusedAfter !== false)));
      if (reachedIn.size > 1 || refusedIn.size > 1 || refusedAfter === "unknown") drift.unsure = true;
      for (const result of results) {
        const reached = reaches(result.verdict, "anomaly");
        if (reached !== recordedReached) drift[reached ? "moreCalls" : "fewer"] = true;
        // A result checked otherwise may or may not have been refused
        const refused = result.countsAsRefusal || (result.verdict.outcome === "forward" && refusedAfter !== false);
        if (result.verdict.outcome === "forward" && refusedAfter === "unknown") drift.fewer = true;
        if (refused !== recordedRefusal || (refused && refusedAfter === "unknown")) drift[refused ? "moreBlocks" : "fewer"] = true;
        mayRefuse ||= refused;
      }
      if (mayRefuse) {
        const at = Date.parse(recording.call.events.find((entry) => entry.line === recording.decided)?.event.ts ?? call.ts);
        drift.refusals.push(at);
        if (drift.moreBlocks && !drift.mayLock) drift.mayLock = this.mayLock(sessionKey, drift.refusals, at);
      }
      // The recount goes on for when the log no longer answers
      const refusals = new Set(results.map((result) => result.countsAsRefusal || (result.verdict.outcome === "forward" && refusedAfter === true)));
      if (refusals.size === 1 && refusals.has(true)) session.anomaly.observeBlocked(call.tool);
    }
    if (this.config.quotas.length > 0) {
      // Only a call about to go out counts, and only when every quota it falls under has room
      const recordedTaken = recording.verdict.outcome === "forward";
      for (const key of this.quotaKeys(call, labels)) {
        let drift = this.quotaCounts.get(key);
        if (!drift) this.quotaCounts.set(key, (drift = { more: false, fewer: false, unsure: false }));
        if (same.quotas === "other" || !sameLabels) drift.more = drift.fewer = true;
        if (truncated) drift.more = drift.fewer = drift.unsure = true;
        const took = this.recountTook.get(call.id) ?? false;
        for (const result of results) {
          const taken = result.verdict.outcome === "forward";
          if (taken !== recordedTaken) drift[taken ? "more" : "fewer"] = true;
          if (taken !== took) drift.unsure = true;
        }
      }
    }
  }

  /**
   * Whether repeated blocks may have locked the session by `at`: more
   * refusals in its window than the limit. Only a window the log shows in
   * full can say no: one that reaches before the period may hold refusals
   * the log does not, unless the session started inside it.
   */
  private mayLock(sessionKey: string, refusals: number[], at: number): boolean {
    const limit = this.config.interceptors.anomaly?.repeatedBlocks ?? ANOMALY_DEFAULTS.repeated_blocks;
    // Timestamps are when events were written, a moment after the check counted them
    const since = at - limit.windowSeconds * 1000 - 1000;
    if (!this.info.get(sessionKey)!.complete && since < this.periodStart) return true;
    return refusals.filter((time) => time > since).length > limit.count;
  }

  /**
   * Whether the quota recount saw every call that shares a counter with this
   * one. Counters live in a gateway process, or in a store its replicas
   * share; with more than one process in the log, or processes the log
   * cannot tell apart, which calls shared them is not known. A window that
   * opened before the period holds calls the log does not show, unless the
   * period holds the process from its start.
   */
  private recountSeesAll(call: CallRecord, labels: Label[]): boolean {
    const { count, known, fromStart } = this.processes;
    if (!known || count > 1) return false;
    if (fromStart) return true;
    return this.quotaRules(call, labels).every((rule) => {
      const windowMs = rule.windowSeconds * 1000;
      return Math.floor(this.clock.now / windowMs) * windowMs >= this.periodStart;
    });
  }

  /** A refusal by the first quota rule the call may fall under, or undefined when none can refuse it. */
  private quotaRefusal(call: CallRecord, labels: Label[]): QuotaRefusal | undefined {
    const [rule] = this.quotaRules(call, labels);
    if (!rule) return undefined;
    const ruleId = rule.id ?? `quotas[${this.config.quotas.indexOf(rule)}]`;
    return { ruleId, reason: `quota ${ruleId} reached`, retryAfter: 1 };
  }

  /** The quota rules a call may fall under; a rule on a group is taken to match. */
  private quotaRules(call: CallRecord, labels: Label[]): PolicyReplay["config"]["quotas"] {
    return this.config.quotas.filter((rule) => {
      const { tool, upstream, label, user } = rule.match;
      if (tool !== undefined && !globToRegExp(tool).test(call.tool)) return false;
      if (upstream !== undefined && upstream !== call.upstream) return false;
      if (label !== undefined && !labels.includes(label)) return false;
      return user === undefined || (call.user !== undefined && globToRegExp(user).test(call.user));
    });
  }

  /** The quota counters a call may count against: by rule and who shares the counter. */
  private quotaKeys(call: CallRecord, labels: Label[]): string[] {
    const keys: string[] = [];
    for (const rule of this.quotaRules(call, labels)) {
      const index = this.config.quotas.indexOf(rule);
      const who = rule.per === "gateway" ? "*" : rule.per === "session" ? `s:${call.sessionId ?? "local"}` : call.user ? `u:${call.user}` : `s:${call.sessionId ?? "local"}`;
      keys.push(`${rule.id ?? `quotas[${index}]`}:${who}`);
    }
    return keys;
  }

  /**
   * The legs as one path sees them: each unknown leg chosen once, for every
   * stage that reads it. `early` is what the policy rules read: the late leg,
   * or, when a result may have come in between, a leg never seen when the
   * late one is not.
   */
  private legReader(legs: DecisionLegs, call: CallRecord, choose: Choose): { untrusted: () => boolean; sensitive: () => boolean; early: { untrusted: () => boolean; sensitive: () => boolean } } {
    const memo: { untrusted?: boolean; sensitive?: boolean } = {};
    const read = (name: "untrusted" | "sensitive") => (): boolean => {
      if (memo[name] === undefined) {
        const leg = legs.late[name];
        memo[name] = leg.seen === "unknown" ? choose(`taint:${name}:${[...leg.why].sort().join(",")}`, [true, false], "tainted") : leg.seen;
      }
      return memo[name]!;
    };
    const late = { untrusted: read("untrusted"), sensitive: read("sensitive") };
    const readEarly = (name: "untrusted" | "sensitive") => (): boolean => {
      const leg = legs.early[name];
      if (!leg || !late[name]()) return late[name]();
      // Whether the result came in before the rules read the taint is one fact for both policies
      return leg.seen === "unknown" || leg.seen === false ? choose(`taint-early:${name}:${call.id}`, [true, false], "tainted") : true;
    };
    return { ...late, early: { untrusted: readEarly("untrusted"), sensitive: readEarly("sensitive") } };
  }

  /** The policy rules' possible outcomes over the inputs the log holds, and the key that names them for both policies. */
  private policyOutcomes(call: CallRecord, args: Record<string, unknown> | undefined, labels: Label[], tainted: boolean | null, defaultAction: PolicyAction, user: boolean, same: Comparison): { outcomes: PolicyDecision[]; unknownInputs: PolicyInput[]; key: string } {
    const groups = user ? this.groupsOf(call) : [];
    const topics = this.topicsOf(call, args, same);
    const unknown: PolicyInput[] = [];
    if (!args) unknown.push("args");
    if (groups === "unknown") unknown.push("groups");
    if (topics === "unknown") unknown.push("topics");
    if (tainted === null) unknown.push("tainted");
    const partial = evaluatePolicyPartial(this.config.rules, defaultAction, {
      tool: call.tool,
      upstream: call.upstream ?? "",
      labels,
      tainted: tainted === true,
      args: args ?? {},
      ...(user && call.user !== undefined ? { user: call.user } : {}),
      groups: groups === "unknown" ? [] : groups,
      topics: topics === "unknown" ? [] : topics,
      unknown,
    });
    // The outcomes stand for the same facts in both policies only when their rules and context are the same
    const key = `policy:${stable({ rules: this.config.rules, defaultAction, labels, tainted, groups, topics, unknown })}`;
    return { outcomes: partial.outcomes, unknownInputs: partial.unknownInputs, key };
  }

  /** A call the gateway decided: decideCall, with the log answering its steps. */
  private gatewayPath(sessionKey: string, recording: Recording, legs: DecisionLegs, given: Label[], sameLabels: boolean, unknownDefinition: boolean, varyLabels: boolean): (choose: Choose) => Promise<PathResult> {
    const { call } = recording;
    const session = this.session(sessionKey);
    const args = recording.args;
    const tool = call.tool;
    const upstream = call.upstream ?? "";
    const upstreamTool = upstream && tool.startsWith(`${upstream}__`) ? tool.slice(upstream.length + 2) : tool;
    const readsTaint = this.config.rules.some((rule) => rule.match.session !== undefined);
    const same = this.against(recording.trusted);
    const counters = this.countersAgainst(recording);
    const { reference } = same;

    // Checks the log cannot run again on arguments it does not hold, and credentials it masked
    const injectionOn = this.config.interceptors.promptInjection?.enabled !== false;
    const injection = recordedAt(recording, "injection");
    const injectionKnown = same.injection && injection !== "unknown";
    // The recording ran the egress check only on a call it labelled egress and let get that far
    const egressRan = recording.credential === true || (reference !== null && call.labels.includes("egress") && recordedAt(recording, "egress") !== "unknown" && reference.policy.interceptors.egressSecrets?.enabled !== false);
    const credentialKnown: Truth = same.egress && egressRan ? recording.credential === true : "unknown";

    // Readings that change counters are read once per call, whatever path asks
    let anomalyAnswer: AnomalyReading | undefined;
    let quotaAnswer: QuotaRefusal | null | undefined;

    const shown = shownBy(this.policy);

    return async (choose: Choose): Promise<PathResult> => {
      const approximated = new Set<UnknownInput>();
      // Each label a decision reads is tried both ways; the others stay as logged, since nothing reads them
      let labels = given;
      if (varyLabels) {
        approximated.add("labels");
        labels = LABELS.filter((label) => (this.labelsRead.has(label) ? choose(`labels:${shown}:${label}`, [given.includes(label), !given.includes(label)], "labels") : given.includes(label)));
      }
      // Arguments logged in clear hold no credential the logger would have masked: the check runs again on them,
      // unless PII tokens in them could have turned back into one
      const egressOn = labels.includes("egress") && this.config.interceptors.egressSecrets?.enabled !== false && (!args || holdsTokens(args));
      const taint = this.legReader(legs, call, choose);
      const tainted = readsTaint ? taint.early.untrusted() && taint.early.sensitive() : false;
      const policy = this.policyOutcomes(call, args, labels, tainted, this.config.defaults.action, true, same);
      const outcome = choose<PolicyDecision>(policy.key, policy.outcomes, policy.unknownInputs);
      // The policy's decision is fixed by a single rule that matches every call
      const rules: PolicyRule[] = outcome.ruleId === undefined ? [] : [{ id: outcome.ruleId, match: {}, action: outcome.action, ...(outcome.maskFields ? { mask: { fields: outcome.maskFields } } : {}) }];
      const interceptors = { ...this.config.interceptors };
      let injectionRefusal = false;
      if (!args && injectionOn) {
        injectionRefusal = injectionKnown ? injection === "refused" : choose(`injection:${injectionSettings(this.policy)}`, [false, true], "args");
        interceptors.promptInjection = { ...(interceptors.promptInjection ?? {}), enabled: false } as typeof interceptors.promptInjection;
      }
      let egressRefusal = false;
      if (egressOn) {
        const found = credentialKnown === "unknown" ? choose(`credential:${egressDetection(this.policy)}`, [false, true], "args") : credentialKnown;
        egressRefusal = found && (interceptors.egressSecrets?.action ?? interceptors.promptInjection?.action ?? "block") === "block";
        interceptors.egressSecrets = { ...(interceptors.egressSecrets ?? {}), enabled: false } as typeof interceptors.egressSecrets;
      }

      const answer = async (step: DecisionStep): Promise<StepAnswer> => {
        switch (step.kind) {
          case "log":
          case "pin-approved":
            return undefined;
          case "anomaly": {
            // The recount is fed every call, for when the log no longer answers
            const detector = session.anomaly;
            if (!anomalyAnswer) {
              if (!detector) anomalyAnswer = { locked: null, found: [], blocking: false };
              else if (detector.locked) anomalyAnswer = { locked: detector.locked, found: [], blocking: detector.blocking };
              else anomalyAnswer = { locked: null, found: step.count ? detector.observeCall(tool, labels, recording.argsKey) : [], blocking: detector.blocking };
            }
            const blocking = this.config.interceptors.anomaly?.action === "block";
            const drift = session.anomalyCounts;
            const sameCounts = counters.anomaly && sameLabels;
            // Counted no more calls than the gateway, and not locked by extra refusals, the policy passes where the gateway passed
            if (sameCounts && !drift.moreCalls && !drift.mayLock && recordedAt(recording, "anomaly") === "passed") return { locked: null, found: [], blocking };
            if (sameCounts && !drift.moreCalls && !drift.moreBlocks && !drift.fewer && recordedAt(recording, "anomaly") === "refused") {
              const ruleId = recording.verdict.ruleId ?? "anomaly:call_burst";
              const reason = recording.before[recording.before.length - 1]?.reason ?? "";
              if (ruleId === "anomaly:repeated_blocks") return { locked: reason, found: [], blocking };
              return { locked: null, found: [{ kind: ruleId.slice("anomaly:".length) as never, reason, fresh: true }], blocking: true };
            }
            // Recounted: only as good as the counts the log lets the engine make
            if (!blocking) return anomalyAnswer;
            approximated.add("clock");
            // A session the log holds from its start, counted the same in every world, has nothing the recount missed
            if (this.info.get(sessionKey)!.complete && !drift.unsure && !varyLabels) return anomalyAnswer;
            return choose(`${this.role}:anomaly:${call.id}`, [anomalyAnswer, ...anomalyOthers(anomalyAnswer, labels)], "clock");
          }
          case "classifier": {
            if (recording.classifier) return recording.classifier;
            // A call that passed a classifier which logged nothing scored below its warning threshold, or, with
            // onError: open, the classifier failed; without the reference, which classifier it passed is not known
            const logged = reference?.classifier;
            const passed = logged?.apply.includes("arguments") && injection === "passed" ? logged : undefined;
            const range: [number, number] = passed ? [0, passed.warnAt] : [0, 1];
            const readings: ClassifierReading[] = classifierScores(range, this.options.thresholds).map((score) => ({ score, audit: { model: "unrecorded", score, latencyMs: 0 } }));
            if (!passed || passed.onError === "open") readings.push({ audit: { model: "unrecorded", latencyMs: 0, error: "a failure the log does not show" } });
            return choose("classifier", readings, "classifier");
          }
          case "judge": {
            const model = this.judgeModel ?? "unknown";
            if (recording.judge && ("error" in recording.judge || recording.judge.model.name === model)) return recording.judge;
            // Another model, or a question the recording never asked
            return choose(`judge:${model}`, unknownJudge(model), "judge");
          }
          case "pin":
            return this.pinAnswer(recording, unknownDefinition, choose, approximated);
          case "drift": {
            const readings: DriftReading[] = [{ status: "skipped" }, { status: "drifted", reason: "" }];
            // The session pinned the definition it was shown: one the log may not have shown
            if (unknownDefinition) {
              approximated.add("definitions");
              return choose<DriftReading>(`drift:${shown}:${driftSettings(this.policy)}`, readings, "definitions");
            }
            if (same.drift && recordedAt(recording, "drift") !== "unknown") return recording.drift ?? { status: "skipped" };
            return choose<DriftReading>(`drift:${shown}:${driftSettings(this.policy)}`, readings, "definitions");
          }
          case "approval": {
            const key = approvalKey(step.stage, step.ruleId);
            const logged = recording.approvals.find((asked) => asked.key === key);
            if (logged) return logged.outcome;
            if (this.options.assumeApproval !== "unknown") return this.options.assumeApproval;
            return choose<ApprovalOutcome>(`approval:${key}`, ["approved", "declined"], "approval");
          }
          case "session": {
            const groups = this.groupsOf(call);
            const reading: SessionReading = {
              taint: { untrustedFrom: taint.untrusted() ? (legs.late.untrusted.from ?? "an earlier call") : null, sensitiveFrom: taint.sensitive() ? (legs.late.sensitive.from ?? "an earlier call") : null },
              ...(call.user !== undefined ? { identity: { user: call.user, groups: groups === "unknown" ? [] : groups } } : {}),
            };
            // Which data an earlier result held is not in the log: with taint.basis data, carried data is a guess
            if (step.carried) reading.carried = this.config.taint.basis === "data" ? choose(`${this.role}:carried:${call.id}`, [null, { source: "an earlier call", kind: "text" as const }], "tainted") : null;
            return reading;
          }
          case "tokens":
            return { detokenized: null };
          case "quota": {
            // The recount is fed every call that gets this far, for when the log no longer answers
            const groups = this.groupsOf(call);
            if (quotaAnswer === undefined) {
              quotaAnswer = await this.quotas.take(this.config.quotas, {
                tool,
                upstream,
                labels,
                ...(call.sessionId !== undefined ? { sessionId: call.sessionId } : {}),
                ...(call.user !== undefined ? { user: call.user, groups: groups === "unknown" ? [] : groups } : {}),
              });
              this.recountTook.set(call.id, quotaAnswer === null);
            }
            const keys = this.quotaKeys(call, labels);
            const drifts = keys.map((key) => this.quotaCounts.get(key) ?? { more: false, fewer: false, unsure: false });
            const sameCounts = counters.quotas === "same" && sameLabels;
            // Counted no more than the gateway under limits no lower, the call has room where the gateway's had
            if ((sameCounts || (counters.quotas === "looser" && sameLabels)) && recording.verdict.outcome === "forward" && drifts.every((drift) => !drift.more)) return null;
            if (sameCounts && recording.refusalStage === "quota" && drifts.every((drift) => !drift.more && !drift.fewer)) {
              return { ruleId: (recording.verdict.ruleId ?? "quota:").replace(/^quota:/, ""), reason: recording.before[recording.before.length - 1]?.reason ?? "", retryAfter: 0 };
            }
            if (keys.length > 0) approximated.add("clock");
            const groupRules = groups === "unknown" && this.config.quotas.some((quota) => quota.match.group !== undefined);
            if (groupRules) approximated.add("groups");
            if (!groupRules && !varyLabels && !drifts.some((drift) => drift.unsure) && this.recountSeesAll(call, labels)) return quotaAnswer;
            // The recount may have missed calls that share the counters, or counted calls that do not
            const other = quotaAnswer ? null : this.quotaRefusal(call, labels);
            return other === undefined ? quotaAnswer : choose<QuotaRefusal | null>(`${this.role}:quota:${call.id}`, [quotaAnswer, other], groupRules ? ["clock", "groups"] : "clock");
          }
        }
      };

      const input: CallInput = {
        tool,
        upstreamTool,
        upstream,
        labels,
        args: args ?? {},
        ...this.poisoning(recording, choose, same, unknownDefinition, approximated),
        config: { ...this.config, rules, defaults: { action: outcome.ruleId === undefined ? outcome.action : this.config.defaults.action }, interceptors },
      };
      const steps = decideCall(input);
      let next = steps.next();
      while (!next.done) next = steps.next(await answer(next.value));
      const decision = next.value;
      // A replayed refusal stands unless an earlier stage refused first
      const before = (stage: CallStage) => decision.stage === undefined || STAGE_ORDER[decision.stage] > STAGE_ORDER[stage];
      if (injectionRefusal && before("injection")) {
        if (recording.refusalStage === "injection" && same.injection) return { verdict: recording.verdict, countsAsRefusal: true, approximated: [...approximated] };
        // Which of the injection checks refused is not known either
        const ruleIds = [undefined, ...(this.config.classifier?.apply.includes("arguments") ? ["classifier:injection"] : []), ...(this.config.judge ? ["judge:injection"] : [])];
        const ruleId = choose(`${this.role}:injection-rule:${call.id}`, ruleIds, "args");
        return { verdict: { outcome: "block", stage: "injection", approvals: [], ...(ruleId !== undefined ? { ruleId } : {}) }, countsAsRefusal: true, approximated: [...approximated] };
      }
      if (egressRefusal && before("egress")) {
        // Everything before the egress check was decided: its approvals, the policy and the toxic-flow outcome stand
        const { mask: _mask, ...verdict } = toVerdict(decision);
        return { verdict: { ...verdict, outcome: "block", stage: "egress", ruleId: "egress:credential" }, countsAsRefusal: true, approximated: [...approximated] };
      }
      return { verdict: toVerdict(decision), countsAsRefusal: decision.countsAsRefusal, approximated: [...approximated] };
    };
  }

  /**
   * The change of the tool's definition still pending when the call came,
   * or null. A lock under enforce holds a change back whatever onChange
   * says. Otherwise what is pending depends on onChange, on the drift
   * action and on every approval since the change: where this policy
   * shows the definition as the log did, over the same history, the log's
   * reading stands; elsewhere every reading is tried.
   */
  private pinAnswer(recording: Recording, unknownDefinition: boolean, choose: Choose, approximated: Set<UnknownInput>): PinReading | null {
    const recorded = recordedAt(recording, "pin");
    const tool = recording.call.tool;
    // A lock baseline names the change by its own rules, and under enforce blocks it, a name listed twice too
    const kinds = ["changed", "added"] as const;
    const readings: (PinReading | null)[] = this.changes.locked.has(tool)
      ? [
          null,
          ...kinds.flatMap((kind): PinReading[] => [{ kind, summary: "", ruleId: `lock:tool-${kind}` }, { kind, summary: "", ruleId: `lock:tool-${kind}`, action: "block" }]),
          { kind: "duplicate", summary: "", ruleId: "lock:duplicate-name", action: "block" },
        ]
      : [null, ...kinds.map((kind): PinReading => ({ kind, summary: "" }))];
    if (this.lockRefused(recording)) return recording.pin!;
    // After an approval this policy may not have made, what is pending is this policy's own
    if (this.pinsDiverged.has(tool)) {
      approximated.add("definitions");
      return choose<PinReading | null>(`${this.role}:pin:${recording.call.id}`, readings, "definitions");
    }
    const key = `pin:${shownBy(this.policy)}`;
    if (unknownDefinition) {
      approximated.add("definitions");
      return choose<PinReading | null>(key, readings, "definitions");
    }
    return recorded !== "unknown" ? (recording.pin ?? null) : choose<PinReading | null>(key, readings, "definitions");
  }

  /**
   * Whether the tool's definition was held back as poisoned: known when the
   * recording scanned the same definition the same way. The scan reads the
   * definition the gateway shows, so where that is not known it is tried
   * both ways.
   */
  private poisoning(recording: Recording, choose: Choose, same: Comparison, unknownDefinition: boolean, approximated: Set<UnknownInput>): { poisoned?: string } {
    const tool = recording.call.tool;
    if (this.policy.policy.interceptors.toolPoisoning?.enabled === false) return {};
    const options = [{}, { poisoned: "a finding the log does not show" }];
    const key = `poisoned:${shownBy(this.policy)}:${poisoningSettings(this.policy, tool)}`;
    if (unknownDefinition) {
      approximated.add("definitions");
      return choose(key, options, "definitions");
    }
    const samePoisoning = same.reference !== null && poisoningSettings(this.policy, tool) === poisoningSettings(same.reference, tool);
    if (recording.poisoned !== undefined && samePoisoning) return { poisoned: recording.poisoned };
    if (samePoisoning && recordedAt(recording, "poisoning") !== "unknown") return {};
    return choose(key, options, "definitions");
  }

  /** A call guardbee-hook decided: the hook's own checks, in its order, with its single question. */
  private hookPath(recording: Recording, legs: DecisionLegs, labels: Label[]): (choose: Choose) => Promise<PathResult> {
    const { call } = recording;
    const args = recording.args;
    const egressOn = labels.includes("egress") && this.config.interceptors.egressSecrets?.enabled !== false;
    const same = this.against(recording.trusted);
    // The hook checks credentials first: any call it logged went through that check
    const egressRan = same.reference !== null && same.reference.policy.interceptors.egressSecrets?.enabled !== false && labels.includes("egress");
    const credentialKnown: Truth = same.egress && egressRan ? recording.credential === true : "unknown";
    return async (choose: Choose): Promise<PathResult> => {
      const taint = this.legReader(legs, call, choose);
      const readsTaint = this.config.rules.some((rule) => rule.match.session !== undefined) || (this.config.taint.mode !== "off" && labels.includes("egress"));
      const untrusted = readsTaint ? taint.untrusted() : false;
      const sensitive = readsTaint && untrusted ? taint.sensitive() : false;
      const policy = this.policyOutcomes(call, args, labels, untrusted && sensitive, "allow", false, same);
      const outcome = choose<PolicyDecision>(policy.key, policy.outcomes, policy.unknownInputs);
      const found = egressOn ? (credentialKnown === "unknown" ? choose(`credential:${egressDetection(this.policy)}`, [false, true], "args") : credentialKnown) : false;
      const tracker = TaintTracker.restore({ untrustedFrom: untrusted ? (legs.late.untrusted.from ?? "an earlier call") : null, sensitiveFrom: sensitive ? (legs.late.sensitive.from ?? "an earlier call") : null });
      const agentCall: AgentCall = { agent: call.upstream ?? "", session: call.sessionId ?? "", tool: call.tool, input: args ?? {}, labels };
      const rules: PolicyRule[] = outcome.ruleId === undefined ? [] : [{ id: outcome.ruleId, match: {}, action: outcome.action, ...(outcome.maskFields ? { mask: { fields: outcome.maskFields } } : {}) }];
      const decided = hookDecision({ ...this.config, rules }, agentCall, tracker, [], found ? ["secret"] : []);
      const verdict: Verdict = { outcome: decided.action === "deny" ? "block" : "forward", approvals: [] };
      if (decided.stage && decided.action === "deny") verdict.stage = decided.stage;
      if (outcome.ruleId !== undefined && (decided.action !== "deny" || decided.stage === "policy")) verdict.ruleId = outcome.ruleId;
      if (decided.action === "deny" && decided.stage === "egress") verdict.ruleId = "egress:credential";
      if (decided.policy) verdict.policy = decided.policy.action;
      if (decided.toxicFlow) verdict.toxicFlow = decided.toxicFlow;
      if (decided.action === "ask") {
        const key = approvalKey(decided.stage!, outcome.ruleId);
        verdict.approvals.push(key);
        const logged = recording.approvals.find((asked) => asked.key === key);
        const answer = logged?.outcome ?? (this.options.assumeApproval !== "unknown" ? this.options.assumeApproval : choose<ApprovalOutcome>(`approval:${key}`, ["approved", "declined"], "approval"));
        if (answer !== "approved") Object.assign(verdict, { outcome: "block", stage: decided.stage, approval: answer });
      }
      return { verdict, countsAsRefusal: false, approximated: [] };
    };
  }

  /**
   * The call's result reached the agent: it taints the session as the
   * gateway's TaintTracker would. A result refused by a check on it never
   * does in the gateway; a hook observes every result.
   */
  observeResult(sessionKey: string, recording: Recording): void {
    const { call } = recording;
    const outcome = this.outcomes.get(call.id) ?? { forward: false, resultKnown: false };
    if (outcome.forward === false) return;
    const refusedAfter: Truth = call.hook ? false : outcome.resultKnown ? recording.refusedAfterCall : "unknown";
    if (refusedAfter === true) return;
    const happened: Truth = outcome.forward === true && refusedAfter === false ? true : "unknown";
    const piiFound: Truth = outcome.resultKnown ? recording.piiFound : "unknown";
    const { labels } = this.labels(call, recording.trusted);
    // Whether personal data came back is the same fact for both policies when both surely let the result through
    const why = happened === true && piiFound === "unknown" ? `pii:${call.id}` : `${this.role}:result:${call.id}`;
    const fromData: Truth = piiFound === false ? false : happened === true && piiFound === true ? true : "unknown";
    // Labels from a definition that is not known may hold either leg
    if (this.labelsVaried.has(call.id)) {
      this.touch(sessionKey, call.tool, "unknown", fromData === true ? true : "unknown", `${this.role}:labels:${call.id}`);
      return;
    }
    this.touch(sessionKey, call.tool, labels.includes("untrusted") ? happened : false, labels.includes("sensitive") ? happened : fromData, why);
  }

  /** An answer from before the period: it reached the agent as the log says. */
  observeHistory(sessionKey: string, event: LoggedEvent): void {
    if (this.begin(sessionKey, event.taint)) return;
    const labels = (event.labels ?? []) as Label[];
    const pii = event.piiHits !== undefined && Object.values(event.piiHits).some((count) => count > 0);
    this.touch(sessionKey, event.tool ?? "", labels.includes("untrusted"), labels.includes("sensitive") || pii, "");
  }

  /** A resource read: untrusted content, sensitive when it held personal data. `trusted`: read under the reference policy. */
  observeResource(sessionKey: string, event: LoggedEvent, trusted: boolean): void {
    const sameResult = this.against(trusted).result;
    if (this.begin(sessionKey, event.taint)) {
      // The snapshot is the recording's after the read; checked otherwise, the read may not have happened
      if (!sameResult) this.unsure(sessionKey, `${this.role}:resource:${event.ts}`);
      return;
    }
    const hits = event.piiHits !== undefined && Object.values(event.piiHits).some((count) => count > 0);
    // Checked otherwise on its way in, the resource may have been withheld
    const happened: Truth = sameResult ? true : "unknown";
    this.touch(sessionKey, event.tool ?? "resource", happened, hits ? happened : sameResult ? false : "unknown", `${this.role}:resource:${event.ts}`);
  }

  /** A resource the recording withheld; checked otherwise, it may have reached the agent. */
  observeWithheld(sessionKey: string, event: LoggedEvent, trusted: boolean): void {
    if (this.against(trusted).result) return;
    this.begin(sessionKey, event.taint);
    this.touch(sessionKey, event.tool ?? "resource", "unknown", "unknown", `${this.role}:withheld:${event.ts}`);
  }

  /** Legs the log shows seen, but that this policy may not have seen. */
  private unsure(sessionKey: string, why: string): void {
    const session = this.session(sessionKey);
    for (const name of ["untrusted", "sensitive"] as const) if (session[name].seen === true) session[name] = unknownLeg(why, session[name].from);
  }

  private touch(sessionKey: string, source: string, untrusted: Truth, sensitive: Truth, why: string): void {
    const session = this.session(sessionKey);
    const raise = (leg: Leg, by: Truth): Leg => {
      if (by === false || leg.seen === true) return leg;
      if (by === true) return { seen: true, why: new Set(), from: leg.from ?? source };
      return { seen: "unknown", why: new Set([...leg.why, why]), from: leg.from ?? source };
    };
    session.untrusted = raise(session.untrusted, untrusted);
    session.sensitive = raise(session.sensitive, sensitive);
  }
}

/** policyHash() of a simulated policy: its policy fields and its judge and classifier thresholds, as the gateway hashes its config. */
export function simulatedHash(simulated: SimulatedPolicy): string {
  return policyHash({ ...simulated.policy, ...(simulated.judge ? { judge: simulated.judge } : {}), ...(simulated.classifier ? { classifier: simulated.classifier } : {}) });
}

function sameAsRecorded(recorded: Verdict, verdict: Verdict): boolean {
  if (recorded.outcome !== verdict.outcome) return false;
  if (recorded.outcome === "block" && recorded.stage !== verdict.stage) return false;
  if ((recorded.ruleId ?? "") !== (verdict.ruleId ?? "")) return false;
  if ((recorded.approval ?? "") !== (verdict.approval ?? "")) return false;
  if ((recorded.toxicFlow ?? "") !== (verdict.toxicFlow ?? "")) return false;
  // The log shows a policy warning, never a mask: a warning is compared, the rest of the policy's action is not
  if ((recorded.policy === "warn") !== (verdict.policy === "warn")) return false;
  return stable([...recorded.approvals].sort()) === stable([...verdict.approvals].sort());
}

function fidelityOf(recorded: Verdict, verdicts: Verdict[], truncated: boolean): Fidelity {
  if (truncated) return "undetermined";
  if (!verdicts.some((verdict) => sameAsRecorded(recorded, verdict))) return "mismatch";
  return verdicts.length === 1 ? "reproduced" : "undetermined";
}

function distinct(verdicts: Verdict[]): Verdict[] {
  const seen = new Map<string, Verdict>();
  for (const verdict of verdicts) if (!seen.has(verdictKey(verdict))) seen.set(verdictKey(verdict), verdict);
  return [...seen.values()];
}

function recordedEvaluation(recording: Recording): Evaluation {
  const taint = recording.call.taint;
  return { verdicts: [recording.verdict], certain: true, unknown: [], taint: { untrusted: taint ? taint.sawUntrusted : "unknown", sensitive: taint ? taint.sawSensitive : "unknown" } };
}

type Point = { line: number; order: number; session: string } & (
  | { kind: "decide"; recording: Recording }
  | { kind: "result"; recording: Recording }
  | { kind: "resource"; event: LoggedEvent }
  | { kind: "withheld"; event: LoggedEvent }
  | { kind: "history"; event: LoggedEvent }
);

/** A resource or prompt the gateway refused on its way in: no call, no resource_read. */
const isWithheld = (event: LoggedEvent): boolean =>
  event.tool !== undefined && event.callId === undefined && (event.type === "blocked" || (event.type === "approval" && !/^approved:/.test(event.reason ?? "")));

function sessionKeyOf(session: SessionRecord, index: number): string {
  return session.sessionId ?? `#${index}`;
}

/**
 * Replay the log under both policies. Calls are decided in log order across
 * sessions, so quotas shared between sessions count as the gateway counted
 * them; each result taints its session at the line it was logged.
 */
export async function runEngine(input: EngineInput): Promise<EngineRun> {
  // Classifier scores are tried at every threshold of either policy, so both see the same scores
  const thresholds = [input.candidate, input.baseline === "recorded" ? undefined : input.baseline].flatMap((policy) => (policy?.classifier ? [policy.classifier.warnAt, policy.classifier.blockAt] : []));
  const options = {
    assumeApproval: input.options?.assumeApproval ?? "unknown",
    thresholds,
    ...(input.options?.groupSalt ? { groupSalt: input.options.groupSalt } : {}),
  } as const;
  const maxPaths = input.options?.maxPaths ?? 64;
  const clock = { now: 0 };
  const info = new Map<string, SessionInfo>();
  const recordingPolicy = input.baseline === "recorded" ? null : input.baseline;
  const periodStart = input.log.period ? Date.parse(input.log.period.from) : -Infinity;
  const changes = { tools: new Set(input.log.definitionChanges.tools), locked: new Set(input.log.definitionChanges.locked), complete: input.log.definitionChanges.complete };
  const baseline = recordingPolicy ? new PolicyReplay(recordingPolicy, "baseline", recordingPolicy, clock, info, periodStart, input.log.processes, options, changes) : null;
  const candidate = new PolicyReplay(input.candidate, "candidate", recordingPolicy, clock, info, periodStart, input.log.processes, options, changes);
  const baselineHash = recordingPolicy ? simulatedHash(recordingPolicy) : undefined;
  // A logged hash other than the baseline's: the policy was reloaded, the outcomes recorded under it are another policy's
  const trusts = (hash: string | undefined): boolean => baselineHash !== undefined && (hash === undefined || hash === baselineHash);
  const replays = [baseline, candidate].filter((replay): replay is PolicyReplay => replay !== null);

  const points: Point[] = [];
  let open = 0;
  for (const [index, session] of input.log.sessions.entries()) {
    const key = sessionKeyOf(session, index);
    const taintLines: SessionInfo["taintLines"] = [];
    const atOf = (entry: { event: LoggedEvent }) => Date.parse(entry.event.ts);
    for (const call of session.calls) {
      const recording = record(call);
      if (!recording) {
        open++;
        continue;
      }
      const line = call.events[0]!.line;
      points.push({ kind: "decide", line, order: 0, session: key, recording });
      // A result with no logged response is taken in right after the decision
      const resultLine = call.response?.line ?? call.refusal?.line ?? recording.decided;
      points.push({ kind: "result", line: resultLine, order: 1, session: key, recording });
      taintLines.push({ line: resultLine, at: atOf(call.events.find((entry) => entry.line === resultLine) ?? call.events[0]!) });
    }
    for (const entry of session.other) {
      if (entry.event.type === "resource_read") points.push({ kind: "resource", line: entry.line, order: 0, session: key, event: entry.event });
      else if (isWithheld(entry.event)) points.push({ kind: "withheld", line: entry.line, order: 0, session: key, event: entry.event });
      else continue;
      taintLines.push({ line: entry.line, at: atOf(entry) });
    }
    for (const entry of session.history) {
      points.push({ kind: "history", line: entry.line, order: 0, session: key, event: entry.event });
      taintLines.push({ line: entry.line, at: atOf(entry) });
    }
    info.set(key, { oneProcess: session.oneProcess, complete: session.complete, taintLines: taintLines.sort((a, b) => a.line - b.line) });
  }
  points.sort((a, b) => a.line - b.line || a.order - b.order);

  const calls: CallSimulation[] = [];
  const diverged = new Set<string>();
  // Counters the gateway kept are the baseline's until the log shows a reload: another hash, or another dashboard version
  let reloaded = false;
  let firstVersion: number | string | undefined;
  const reloadAt = (hash: string | undefined, version: number | string | undefined): void => {
    if (!trusts(hash)) reloaded = true;
    if (version === undefined) return;
    firstVersion ??= version;
    if (version !== firstVersion) reloaded = true;
  };
  for (const point of points) {
    if (point.kind !== "decide") for (const replay of replays) replay.mark(point.session, point.line);
    if (point.kind === "resource" || point.kind === "withheld" || point.kind === "history") {
      const trusted = trusts(point.event.policyHash);
      if (point.kind !== "history") reloadAt(point.event.policyHash, point.event.policyVersion);
      for (const replay of replays) {
        if (point.kind === "resource") replay.observeResource(point.session, point.event, trusted);
        else if (point.kind === "withheld") replay.observeWithheld(point.session, point.event, trusted);
        else replay.observeHistory(point.session, point.event);
      }
      continue;
    }
    if (point.kind === "result") {
      for (const replay of replays) replay.observeResult(point.session, point.recording);
      continue;
    }
    const { recording } = point;
    const { call } = recording;
    const at = Date.parse(call.ts);
    if (Number.isFinite(at)) clock.now = at;
    reloadAt(call.policyHash, call.policyVersion);
    recording.trusted = trusts(call.policyHash);
    recording.countersTrusted = recording.trusted && !reloaded;
    const basePrep = baseline?.prepare(point.session, recording);
    const candPrep = candidate.prepare(point.session, recording);
    const budget = { left: maxPaths };
    const branched = { baseline: new Set<UnknownInput>(), candidate: new Set<UnknownInput>() };
    const policyChanged = baselineHash !== undefined && !recording.trusted;

    // The baseline first, narrowed by what the log says it decided; then the candidate in each world left
    let baseWorlds: Explored<PathResult | undefined>[] = [{ answers: new Map(), result: undefined }];
    let truncated = false;
    let fidelity: Fidelity = "not-checked";
    if (basePrep) {
      const explored = await explore(basePrep.path, new Map(), budget, branched.baseline);
      truncated ||= explored.truncated;
      fidelity = fidelityOf(recording.verdict, distinct(explored.results.map((world) => world.result.verdict)), explored.truncated);
      // Narrowing is sound only when the baseline decided every world without approximating
      const exact = explored.results.every((world) => world.result.approximated.length === 0);
      const consistent = policyChanged || !exact ? [] : explored.results.filter((world) => sameAsRecorded(recording.verdict, world.result.verdict));
      baseWorlds = consistent.length > 0 ? consistent : explored.results;
    }
    const worlds: { baseline?: PathResult; candidate: PathResult }[] = [];
    for (const world of baseWorlds) {
      const explored = await explore(candPrep.path, world.answers, budget, branched.candidate);
      truncated ||= explored.truncated;
      for (const cand of explored.results) worlds.push({ ...(world.result ? { baseline: world.result } : {}), candidate: cand.result });
      if (explored.truncated) break;
    }
    if (worlds.length === 0) {
      // Not even one candidate path fit the budget: decide the first world anyway, marked undetermined
      const explored = await explore(candPrep.path, baseWorlds[0]!.answers, { left: 1 }, branched.candidate);
      worlds.push({ ...(baseWorlds[0]!.result ? { baseline: baseWorlds[0]!.result } : {}), candidate: explored.results[0]!.result });
      truncated = true;
    }

    const base = basePrep ? basePrep.finish(worlds.map((world) => world.baseline!), branched.baseline, truncated) : recordedEvaluation(recording);
    const cand = candPrep.finish(worlds.map((world) => world.candidate), branched.candidate, truncated);
    const index = (verdicts: Verdict[], result: PathResult | undefined) => (result ? verdicts.findIndex((verdict) => verdictKey(verdict) === verdictKey(result.verdict)) : 0);
    const pairs = new Map<string, [number, number]>();
    for (const world of worlds) {
      const pair: [number, number] = [index(base.verdicts, world.baseline), index(cand.verdicts, world.candidate)];
      pairs.set(pair.join(","), pair);
    }
    const downstream = diverged.has(point.session);
    if (!cand.verdicts.every((verdict) => verdict.outcome === recording.verdict.outcome)) diverged.add(point.session);
    calls.push({
      id: call.id,
      line: point.line,
      ts: call.ts,
      ...(call.sessionId !== undefined ? { sessionId: call.sessionId } : {}),
      ...(call.user !== undefined ? { user: call.user } : {}),
      tool: call.tool,
      ...(call.upstream !== undefined ? { upstream: call.upstream } : {}),
      recorded: recording.verdict,
      baseline: base,
      candidate: cand,
      worlds: [...pairs.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]),
      fidelity,
      downstream,
      ...(policyChanged ? { policyChanged: true } : {}),
      ...(truncated ? { truncated: true } : {}),
    });
  }
  calls.sort((a, b) => a.line - b.line);

  return {
    calls,
    open,
    policyHashes: {
      ...(baselineHash !== undefined ? { baseline: baselineHash } : {}),
      candidate: simulatedHash(input.candidate),
      logged: [...input.log.policyHashes],
      baselineLogged: baselineHash === undefined || input.log.policyHashes.length === 0 ? null : input.log.policyHashes.includes(baselineHash),
    },
    resultChecksDiffer: !candidate.known.result || calls.some((call) => call.candidate.unknown.includes("result")),
  };
}
