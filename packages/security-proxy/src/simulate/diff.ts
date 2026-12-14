import { globToRegExp } from "../gateway/policy.js";
import { stable } from "../interceptors/definition-drift.js";
import type { CallSimulation, EngineRun, Evaluation, SimulatedPolicy, TaintView, UnknownInput, Verdict } from "./engine.js";
import type { AuditChainStatus, AuditLogRead, PolicySpan } from "./reader.js";

/**
 * The difference between two policies over one log, as data: which calls
 * change and how, how far the simulation can be trusted, and whether the
 * change passes a CI gate. Renderers and the CLI read this model; nothing in
 * it depends on how it is shown.
 */

/** The version of the report's JSON shape; a breaking change gets a new number. */
export const REPORT_SCHEMA = "guardbee.policy-simulation/1";

/** How a call's decision changes from the baseline to the candidate. */
export const CHANGE_KINDS = [
  /** Went out under the baseline, refused under the candidate. */
  "newly-blocked",
  /** Refused under the baseline, goes out under the candidate. */
  "newly-allowed",
  /** The candidate asks a person where the baseline did not. */
  "approval-added",
  /** The call goes out without an approval the baseline asked for. */
  "approval-removed",
  /** Refused under the baseline; the candidate leaves it to a person instead. */
  "block-to-approval",
  /** Goes out under both; masking the baseline applied is gone under the candidate. */
  "masking-removed",
  /** Goes out under both, its result masked more, nothing the baseline masked left out. */
  "mask-changed",
  /** Goes out under both, with a policy or toxic-flow warning only under the candidate. */
  "warning-added",
  "warning-removed",
  /** The same outcome, decided by another rule or stage. */
  "rule-changed",
  /** The same decision, but the session's taint before the call differs: an earlier change carries on. */
  "taint-changed",
] as const;

export type ChangeKind = (typeof CHANGE_KINDS)[number];

/** Gate default: a loosening is a security risk, a tightening only an availability one. */
export const DEFAULT_FAIL_ON: readonly ChangeKind[] = ["newly-allowed", "approval-removed", "block-to-approval", "masking-removed"];

/**
 * Parse a `--fail-on` list: change kinds joined by commas, `any` for all of
 * them, `masking` for masking-removed and mask-changed.
 *
 * @throws Error naming the unknown kinds.
 */
export function parseFailOn(text: string): ChangeKind[] {
  const kinds = new Set<ChangeKind>();
  const unknown: string[] = [];
  for (const raw of text.split(",")) {
    const name = raw.trim();
    if (!name) continue;
    if (name === "any") CHANGE_KINDS.forEach((kind) => kinds.add(kind));
    else if (name === "masking") {
      kinds.add("masking-removed");
      kinds.add("mask-changed");
    }
    else if ((CHANGE_KINDS as readonly string[]).includes(name)) kinds.add(name as ChangeKind);
    else unknown.push(name);
  }
  if (unknown.length > 0) throw new Error(`unknown --fail-on value: ${unknown.join(", ")} (use ${CHANGE_KINDS.join(", ")}, masking or any)`);
  return CHANGE_KINDS.filter((kind) => kinds.has(kind));
}

/** exact: the change holds whatever the missing inputs were. possible: it holds for some of them. */
export type Certainty = "exact" | "possible";

const warns = (verdict: Verdict) => verdict.policy === "warn" || verdict.toxicFlow === "warn";
const maskKey = (verdict: Verdict) => stable(verdict.mask ?? null);
/** Something `before` masks that `after` does not: forced PII masking, or a field. */
const unmasks = (before: Verdict, after: Verdict) =>
  (before.mask?.force === true && after.mask?.force !== true) || (before.mask?.fields ?? []).some((field) => !(after.mask?.fields ?? []).includes(field));

/**
 * The kinds of change from one decision to another; the taint only counts
 * when nothing else changed. `logged`: `before` was read from the log, which
 * does not say how a result was masked or whether a policy rule warned.
 */
export function changesBetween(before: Verdict, after: Verdict, taintBefore?: TaintView, taintAfter?: TaintView, logged = false): ChangeKind[] {
  const kinds = new Set<ChangeKind>();
  if (before.outcome === "forward" && after.outcome === "block") kinds.add("newly-blocked");
  if (before.outcome === "block" && after.outcome === "forward") kinds.add("newly-allowed");
  if (after.approvals.some((key) => !before.approvals.includes(key))) kinds.add("approval-added");
  if (after.outcome === "forward" && before.approvals.some((key) => !after.approvals.includes(key))) kinds.add("approval-removed");
  // Whatever the person answers, a call that was refused outright is now up to them
  if (before.outcome === "block" && before.approval === undefined && after.approvals.some((key) => !before.approvals.includes(key))) kinds.add("block-to-approval");
  if (before.outcome === "forward" && after.outcome === "forward" && !logged) {
    if (unmasks(before, after)) kinds.add("masking-removed");
    else if (maskKey(before) !== maskKey(after)) kinds.add("mask-changed");
    if (!warns(before) && warns(after)) kinds.add("warning-added");
    if (warns(before) && !warns(after)) kinds.add("warning-removed");
  }
  if (kinds.size === 0 && before.outcome === after.outcome && ((before.ruleId ?? "") !== (after.ruleId ?? "") || before.stage !== after.stage)) kinds.add("rule-changed");
  if (kinds.size === 0 && taintBefore && taintAfter && stable(taintBefore) !== stable(taintAfter)) kinds.add("taint-changed");
  return CHANGE_KINDS.filter((kind) => kinds.has(kind));
}

/** One kind of change a call undergoes, with the decisions that show it. */
export interface CallChange {
  kind: ChangeKind;
  certainty: Certainty;
  before: Verdict;
  after: Verdict;
}

/** An evaluation that only approximates: labels from a heuristic, recounted counters, or a result checked otherwise. */
const approximates = (evaluation: Evaluation) => evaluation.unknown.includes("labels") || evaluation.unknown.includes("clock") || evaluation.unknown.includes("result");

/**
 * The changes of one call over every world: each pair of baseline and
 * candidate decisions that can happen together. A change found in every
 * world is exact; one found in some is possible. Without `worlds`, every
 * pair of decisions counts as one. A call cut off at maxPaths has worlds
 * nobody tried: none of its changes is exact.
 */
export function changesOf(call: Pick<CallSimulation, "baseline" | "candidate"> & Partial<Pick<CallSimulation, "worlds" | "fidelity" | "truncated">>): CallChange[] {
  const logged = call.fidelity === "not-checked";
  const indexes = call.worlds ?? call.baseline.verdicts.flatMap((_, b) => call.candidate.verdicts.map((_, c) => [b, c] as [number, number]));
  const pairs = indexes.map(([b, c]) => {
    const before = call.baseline.verdicts[b]!;
    const after = call.candidate.verdicts[c]!;
    return { before, after, kinds: changesBetween(before, after, call.baseline.taint, call.candidate.taint, logged) };
  });
  const approximate = approximates(call.baseline) || approximates(call.candidate) || call.truncated === true;
  const changes: CallChange[] = [];
  for (const kind of CHANGE_KINDS) {
    const showing = pairs.filter((pair) => pair.kinds.includes(kind));
    if (showing.length === 0) continue;
    changes.push({ kind, certainty: !approximate && showing.length === pairs.length ? "exact" : "possible", before: showing[0]!.before, after: showing[0]!.after });
  }
  return changes;
}

export interface CallExample {
  callId: string;
  line: number;
  ts: string;
  sessionId: string | null;
  user: string | null;
}

/** Calls of one tool that change the same way. */
export interface ChangeGroup {
  kind: ChangeKind;
  certainty: Certainty;
  tool: string;
  upstream: string | null;
  before: Verdict;
  after: Verdict;
  calls: number;
  sessions: number;
  users: number;
  /** Of `calls`, those after an earlier change in their session: counterfactual. */
  downstream: number;
  /** The first calls, in log order. */
  examples: CallExample[];
  /** What kept the changes from being exact, over all the calls. */
  unknownInputs: UnknownInput[];
}

export interface Mismatch extends CallExample {
  tool: string;
  recorded: Verdict;
  simulated: Verdict[];
}

export const UNKNOWN_INPUTS: readonly UnknownInput[] = ["approval", "args", "classifier", "clock", "definitions", "groups", "judge", "labels", "result", "tainted", "topics", "user"];

export interface PolicyRef {
  file: string | null;
  sha256: string | null;
  /** policyHash() of the policy, the hash the gateway writes into the log. */
  policyHash: string;
}

export interface SimulationReport {
  schema: typeof REPORT_SCHEMA;
  generatedAt: string;
  /** First and last event inside the period; null for a log without events. */
  period: { from: string; to: string } | null;
  source: {
    file: string | null;
    /** Events read, and of them those inside the period. */
    events: number;
    inPeriod: number;
    malformed: number;
    chain: AuditChainStatus;
    /** Tool calls with a logged decision, inside the filter. */
    calls: number;
    /** Calls the log left without a decision. */
    open: number;
    sessions: number;
    users: number;
    payloads: { input: number; inputHash: number; output: number };
    /** Call events in the period, and how many carry none of the simulation fields: see AuditLogRead.simulationFields. */
    simulationFields: AuditLogRead["simulationFields"];
    /** The policy hashes the log carries, in order. */
    policyHashes: string[];
    /** The policy in force over the period and where it changed: see AuditLogRead.policies. */
    policies: PolicySpan[];
    /** How often the policy changed inside the period, by hash or dashboard version. */
    policyChanges: number;
    /** The gateway processes that wrote the period's calls, as the reader found them: see AuditLogRead.processes. */
    processes: AuditLogRead["processes"];
  };
  policies: { baseline: PolicyRef | "recorded"; candidate: PolicyRef };
  /**
   * How well the baseline reproduces the log; null when the baseline is the
   * log. Calls logged under another policy are not compared: the baseline
   * was not what decided them.
   */
  fidelity: {
    compared: number;
    reproduced: number;
    undetermined: number;
    mismatches: number;
    /** reproduced / compared; 1 for no calls. */
    rate: number;
    /** Calls logged under another policy hash than the baseline's, left out of `compared`. */
    policyChanged: number;
  } | null;
  /** How many calls the candidate decides for sure. Ratios of `calls`. */
  coverage: {
    calls: number;
    /** Both decisions certain. */
    exact: number;
    /** Some decision uncertain, but whether the call goes out is known. */
    partial: number;
    /** Whether the call goes out under the candidate is not known, or not every decision path was tried. */
    unknown: number;
    /** Calls missing each input. */
    missing: Record<UnknownInput, number>;
  };
  /** Calls per change kind. */
  totals: Record<ChangeKind, { exact: number; possible: number }>;
  changes: ChangeGroup[];
  /** Calls the baseline decides otherwise than the log, the first ones. */
  mismatches: Mismatch[];
  /** What the simulation could not cover, and warnings about its inputs. */
  notes: string[];
  gate: {
    failOn: ChangeKind[];
    strict: boolean;
    minCoverage: number | null;
    /** The kinds that failed the gate, with their counts. */
    triggered: { kind: ChangeKind; exact: number; possible: number }[];
    failed: boolean;
    belowCoverage: boolean;
    /** Calls cut off at maxPaths: a change among their untried paths could fail the gate, so it cannot pass. */
    undetermined: number;
    /** 0 pass, 1 gate failed, 3 coverage below minCoverage or undetermined calls. Exit code 2, an input error, is the CLI's. */
    exitCode: 0 | 1 | 3;
  };
}

export interface ReportOptions {
  /** Default DEFAULT_FAIL_ON. */
  failOn?: readonly ChangeKind[];
  /** Possible changes fail the gate too. */
  strict?: boolean;
  /** The lowest exact coverage, 0..1, that passes. */
  minCoverage?: number;
  /** Examples per change group; default 5. */
  examples?: number;
  /** Mismatches listed; default 20. */
  mismatches?: number;
  /** Report only calls matching these globs; every call is still replayed. */
  filter?: { session?: string; user?: string; tool?: string };
  /** generatedAt; default the current time. */
  now?: Date | string;
  /** The log's file name, for the report. */
  file?: string;
  /** The engine was given the group salt; without it the report notes that group conditions stay possible. */
  saltGiven?: boolean;
}

const ratio = (part: number, whole: number) => (whole === 0 ? 1 : Math.round((part / whole) * 10_000) / 10_000);

const example = (call: CallSimulation): CallExample => ({ callId: call.id, line: call.line, ts: call.ts, sessionId: call.sessionId ?? null, user: call.user ?? null });

function matchesFilter(call: CallSimulation, filter: ReportOptions["filter"]): boolean {
  if (!filter) return true;
  const test = (glob: string | undefined, value: string | undefined) => glob === undefined || (value !== undefined && globToRegExp(glob).test(value));
  return test(filter.session, call.sessionId) && test(filter.user, call.user) && test(filter.tool, call.tool);
}

/** Whether the candidate may or may not let the call out. */
const outcomeOpen = (evaluation: Evaluation) => new Set(evaluation.verdicts.map((verdict) => verdict.outcome)).size > 1;

function policyRef(policy: SimulatedPolicy, hash: string): PolicyRef {
  return { file: policy.file ?? null, sha256: policy.sha256 ?? null, policyHash: hash };
}

/**
 * What to tell about a log whose calls lack the simulation fields, naming
 * the setting that writes them; undefined when every call has them.
 */
export function simulationFieldsNote(log: Pick<AuditLogRead, "simulationFields">): string | undefined {
  const { calls, without } = log.simulationFields;
  if (without === 0) return undefined;
  const lacking = "the simulator cannot tell which policy decided them, the caller's groups or the topics found; the decisions that need these are at most possible";
  // Every call lacks them: the setting was off for the whole log
  if (without === calls) {
    return `log: no call event in the period carries the simulation fields: ${lacking}. Set audit.simulationFields: true in the gateway's config, restart the gateway, and simulate the log it writes from then on`;
  }
  return `log: ${without} of ${calls} call events carry no simulation fields, written before audit.simulationFields: true was set or by an older gateway. For those, ${lacking}`;
}

function notesFor(run: EngineRun, log: AuditLogRead, baseline: SimulatedPolicy | "recorded", candidate: SimulatedPolicy, options: ReportOptions): string[] {
  const notes: string[] = [];
  // First: it explains most of what the other notes and the coverage say
  const fields = simulationFieldsNote(log);
  if (fields) notes.push(fields);
  const { policyHashes } = run;
  if (policyHashes.baselineLogged === false) {
    notes.push("baseline: its policyHash is not in the log; the log was written under another policy, or under other judge or classifier settings, so no outcome the log recorded is reused and decisions that rest on one are at most possible");
  }
  if (log.policyChanges > 0) {
    const changed = run.calls.filter((call) => call.policyChanged).length;
    notes.push(
      `log: the policy changed ${log.policyChanges === 1 ? "once" : `${log.policyChanges} times`} during the period; from the first change on, the gateway's counters are not the baseline's, and the ${changed === 1 ? "call" : `${changed} calls`} logged under another policy than the baseline reuse none of its recorded outcomes`,
    );
  }
  if (log.chain.status === "broken") notes.push(`log: the hash chain is broken at line ${log.chain.line}`);
  const cut = run.calls.filter((call) => call.truncated).length;
  if (cut > 0) notes.push(`undetermined: ${cut} calls had more decision paths than maxPaths; not every path was tried, so the gate cannot pass`);
  if (log.malformed.count > 0) notes.push(`log: ${log.malformed.count} malformed lines skipped`);
  if (run.resultChecksDiffer) notes.push("result: the checks on tool results differ between the policies, so every call the candidate lets out is at most possible: whether its result got through, and what it brought into the session, is not known");
  else notes.push("not simulated: checks on tool results keep their logged outcome: result injection, content safety and topic rules on results");
  const before = baseline === "recorded" ? undefined : baseline;
  if (before?.judge && candidate.judge && before.judge.model !== candidate.judge.model) notes.push("judge: judge.model changed; the recorded verdicts of the old model do not count for the new one, so calls it would see stay possible");
  if (candidate.judge && before && !before.judge) notes.push("judge: added by the candidate; a call it would see without a recorded verdict stays possible");
  if (candidate.classifier && before && !before.classifier) notes.push("classifier: added by the candidate; a call it would score without a recorded score stays possible");
  if (!before) {
    notes.push(
      "baseline: the logged decisions; the settings they were made under are not known, so no outcome the log recorded at a stage stands for the candidate: what rests on one is at most possible. The log does not show masking or policy warnings, so those are not compared",
    );
  }
  if (before && stable(before.policy.interceptors.piiMasking ?? null) !== stable(candidate.policy.interceptors.piiMasking ?? null)) notes.push("not simulated: piiMasking changed; masked data in the log cannot be unmasked");
  if (candidate.policy.quotas.length > 0 || candidate.policy.interceptors.anomaly?.enabled) notes.push("quotas and anomaly checks: recounted on a virtual clock from the event timestamps; counts from before the log are not known");
  if (!options.saltGiven && candidate.policy.rules.some((rule) => rule.match.group !== undefined)) notes.push("groups: no group salt given, so group conditions stay possible");
  if (log.payloads.input === 0 && log.payloads.inputHash > 0) notes.push("arguments: the log holds only their hashes because audit.includePayloads is off, so argument conditions stay possible");
  return notes;
}

/**
 * Turn an engine run into the report: change groups, totals, fidelity,
 * coverage and the gate. Deterministic: the same run and options give the
 * same report, field for field.
 */
export function buildSimulationReport(run: EngineRun, log: AuditLogRead, baseline: SimulatedPolicy | "recorded", candidate: SimulatedPolicy, options: ReportOptions = {}): SimulationReport {
  const calls = run.calls.filter((call) => matchesFilter(call, options.filter));
  const maxExamples = options.examples ?? 5;
  const failOn = [...(options.failOn ?? DEFAULT_FAIL_ON)];
  const strict = options.strict ?? false;

  const totals = Object.fromEntries(CHANGE_KINDS.map((kind) => [kind, { exact: 0, possible: 0 }])) as SimulationReport["totals"];
  const groups = new Map<string, ChangeGroup & { sessionSet: Set<string>; userSet: Set<string>; inputs: Set<UnknownInput> }>();
  const missing = Object.fromEntries(UNKNOWN_INPUTS.map((input) => [input, 0])) as Record<UnknownInput, number>;
  let exact = 0;
  let unknown = 0;
  let undetermined = 0;
  const sessions = new Set<string>();
  const users = new Set<string>();

  for (const call of calls) {
    sessions.add(call.sessionId ?? "");
    if (call.user !== undefined) users.add(call.user);
    const inputs = [...new Set([...call.baseline.unknown, ...call.candidate.unknown])];
    for (const input of inputs) missing[input]++;
    if (call.truncated) undetermined++;
    if (call.baseline.certain && call.candidate.certain && !call.truncated) exact++;
    else if (call.truncated || outcomeOpen(call.candidate) || outcomeOpen(call.baseline)) unknown++;

    for (const change of changesOf(call)) {
      totals[change.kind][change.certainty]++;
      const key = stable([change.kind, change.certainty, call.tool, call.upstream ?? null, change.before, change.after]);
      let group = groups.get(key);
      if (!group) {
        group = {
          kind: change.kind,
          certainty: change.certainty,
          tool: call.tool,
          upstream: call.upstream ?? null,
          before: change.before,
          after: change.after,
          calls: 0,
          sessions: 0,
          users: 0,
          downstream: 0,
          examples: [],
          unknownInputs: [],
          sessionSet: new Set(),
          userSet: new Set(),
          inputs: new Set(),
        };
        groups.set(key, group);
      }
      group.calls++;
      if (call.downstream) group.downstream++;
      group.sessionSet.add(call.sessionId ?? "");
      if (call.user !== undefined) group.userSet.add(call.user);
      for (const input of inputs) group.inputs.add(input);
      if (group.examples.length < maxExamples) group.examples.push(example(call));
    }
  }

  const order = (kind: ChangeKind) => CHANGE_KINDS.indexOf(kind);
  const changes: ChangeGroup[] = [...groups.entries()]
    .map(([key, { sessionSet, userSet, inputs, ...group }]) => ({ key, group: { ...group, sessions: sessionSet.size, users: userSet.size, unknownInputs: [...inputs].sort() } }))
    .sort(
      (a, b) =>
        order(a.group.kind) - order(b.group.kind) ||
        (a.group.certainty === b.group.certainty ? 0 : a.group.certainty === "exact" ? -1 : 1) ||
        b.group.calls - a.group.calls ||
        a.group.tool.localeCompare(b.group.tool) ||
        a.key.localeCompare(b.key),
    )
    .map(({ group }) => group);

  let fidelity: SimulationReport["fidelity"] = null;
  const mismatches: Mismatch[] = [];
  if (baseline !== "recorded") {
    const counts = { reproduced: 0, undetermined: 0, mismatch: 0 };
    let policyChanged = 0;
    for (const call of calls) {
      if (call.fidelity === "not-checked") continue;
      // Decided under another policy: what the baseline decides says nothing about how well it reproduces the log
      if (call.policyChanged) {
        policyChanged++;
        continue;
      }
      counts[call.fidelity]++;
      if (call.fidelity === "mismatch" && mismatches.length < (options.mismatches ?? 20)) {
        mismatches.push({ ...example(call), tool: call.tool, recorded: call.recorded, simulated: call.baseline.verdicts });
      }
    }
    const compared = counts.reproduced + counts.undetermined + counts.mismatch;
    fidelity = { compared, reproduced: counts.reproduced, undetermined: counts.undetermined, mismatches: counts.mismatch, rate: ratio(counts.reproduced, compared), policyChanged };
  }

  const coverage = { calls: calls.length, exact: ratio(exact, calls.length), partial: ratio(calls.length - exact - unknown, calls.length), unknown: ratio(unknown, calls.length), missing };
  if (calls.length === 0) Object.assign(coverage, { partial: 0, unknown: 0 });

  const triggered = failOn.filter((kind) => totals[kind].exact > 0 || (strict && totals[kind].possible > 0)).map((kind) => ({ kind, ...totals[kind] }));
  const failed = triggered.length > 0;
  const belowCoverage = options.minCoverage !== undefined && coverage.exact < options.minCoverage;
  const now = options.now === undefined ? new Date() : new Date(options.now);

  return {
    schema: REPORT_SCHEMA,
    generatedAt: now.toISOString(),
    period: log.period ? { from: log.period.from, to: log.period.to } : null,
    source: {
      file: options.file ?? null,
      events: log.events,
      inPeriod: log.inPeriod,
      malformed: log.malformed.count,
      chain: log.chain,
      calls: calls.length,
      open: run.open,
      sessions: sessions.size,
      users: users.size,
      payloads: { ...log.payloads },
      simulationFields: { ...log.simulationFields },
      policyHashes: [...log.policyHashes],
      policies: log.policies.map((span) => ({ ...span })),
      policyChanges: log.policyChanges,
      processes: { ...log.processes },
    },
    policies: {
      baseline: baseline === "recorded" ? "recorded" : policyRef(baseline, run.policyHashes.baseline!),
      candidate: policyRef(candidate, run.policyHashes.candidate),
    },
    fidelity,
    coverage,
    totals,
    changes,
    mismatches,
    notes: notesFor(run, log, baseline, candidate, options),
    gate: { failOn, strict, minCoverage: options.minCoverage ?? null, triggered, failed, belowCoverage, undetermined, exitCode: failed ? 1 : belowCoverage || undetermined > 0 ? 3 : 0 },
  };
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .filter((key) => record[key] !== undefined)
        .map((key) => [key, sortKeys(record[key])]),
    );
  }
  return value;
}

/** The report as JSON with its keys sorted: the same report is always the same bytes. */
export function reportToJson(report: SimulationReport): string {
  return `${JSON.stringify(sortKeys(report), null, 2)}\n`;
}
