import { describe, expect, it } from "vitest";
import { buildSimulationReport, changesBetween, changesOf, DEFAULT_FAIL_ON, parseFailOn, type CallSimulation, type EngineRun, type Evaluation, type Verdict } from "../simulate/index.js";
import type { AuditLogRead } from "../simulate/reader.js";
import { validated } from "./simulate-fixtures.js";

const allow: Verdict = { outcome: "forward", policy: "allow", approvals: [] };
const warn: Verdict = { outcome: "forward", policy: "warn", ruleId: "watch", approvals: [] };
const mask: Verdict = { outcome: "forward", policy: "mask", ruleId: "masked", approvals: [], mask: { force: true, fields: ["iban"] } };
const deny: Verdict = { outcome: "block", stage: "policy", policy: "deny", ruleId: "no", approvals: [] };
const approved: Verdict = { outcome: "forward", policy: "approve", ruleId: "ask", approvals: ["policy:ask"] };
const declined: Verdict = { ...approved, outcome: "block", stage: "policy", approval: "declined" };

const clean = { untrusted: false, sensitive: false } as const;
const sure = (verdict: Verdict): Evaluation => ({ verdicts: [verdict], certain: true, unknown: [], taint: clean });
const either = (...verdicts: Verdict[]): Evaluation => ({ verdicts, certain: false, unknown: ["args"], taint: clean });

describe("changesBetween", () => {
  it.each([
    [allow, deny, ["newly-blocked"]],
    [deny, allow, ["newly-allowed"]],
    [allow, approved, ["approval-added"]],
    [allow, declined, ["newly-blocked", "approval-added"]],
    [approved, allow, ["approval-removed"]],
    [approved, deny, ["newly-blocked"]],
    [allow, mask, ["mask-changed"]],
    [allow, warn, ["warning-added"]],
    [warn, allow, ["warning-removed"]],
    [deny, { ...deny, ruleId: "other" }, ["rule-changed"]],
    [allow, allow, []],
  ] as const)("%j → %j", (before, after, kinds) => {
    expect(changesBetween(before, after)).toEqual(kinds);
  });

  it("reports a taint change only when the decision is the same", () => {
    expect(changesBetween(allow, allow, clean, { untrusted: true, sensitive: false })).toEqual(["taint-changed"]);
    expect(changesBetween(allow, deny, clean, { untrusted: true, sensitive: false })).toEqual(["newly-blocked"]);
  });

  it("does not compare masking or warnings against a decision read from the log", () => {
    expect(changesBetween(allow, mask, undefined, undefined, true)).toEqual(["rule-changed"]);
  });
});

describe("changesOf", () => {
  it("is exact in every world, possible in some", () => {
    const call = { baseline: sure(allow), candidate: either(allow, deny), worlds: [[0, 0], [0, 1]] as [number, number][] };
    expect(changesOf(call)).toEqual([{ kind: "newly-blocked", certainty: "possible", before: allow, after: deny }]);
    expect(changesOf({ baseline: sure(allow), candidate: either(deny, { ...deny, ruleId: "x" }), worlds: [[0, 0], [0, 1]] })).toEqual([
      { kind: "newly-blocked", certainty: "exact", before: allow, after: deny },
    ]);
  });

  it("follows the worlds both policies share instead of every pair", () => {
    // The same unknown argument: allow in both, or deny in both; never allow then deny
    const call = { baseline: either(allow, deny), candidate: either(allow, deny), worlds: [[0, 0], [1, 1]] as [number, number][] };
    expect(changesOf(call)).toEqual([]);
    const { worlds: _worlds, ...unpaired } = call;
    expect(changesOf(unpaired).map((change) => change.kind)).toEqual(["newly-blocked", "newly-allowed"]);
  });

  it("is never exact when a decision was approximated", () => {
    const approximate: Evaluation = { ...sure(deny), certain: false, unknown: ["clock"] };
    expect(changesOf({ baseline: sure(allow), candidate: approximate, worlds: [[0, 0]] })).toEqual([{ kind: "newly-blocked", certainty: "possible", before: allow, after: deny }]);
  });
});

describe("parseFailOn", () => {
  it("reads kinds, `any` and `masking`, in a fixed order", () => {
    expect(parseFailOn("approval-removed, newly-allowed")).toEqual(["newly-allowed", "approval-removed"]);
    expect(parseFailOn("masking")).toEqual(["masking-removed", "mask-changed"]);
    expect(parseFailOn("any")).toHaveLength(11);
    expect(DEFAULT_FAIL_ON).toEqual(["newly-allowed", "approval-removed", "block-to-approval", "masking-removed"]);
  });

  it("names what it does not know", () => {
    expect(() => parseFailOn("newly-allowed,loosened")).toThrow(/unknown --fail-on value: loosened/);
  });
});

describe("buildSimulationReport", () => {
  const log: AuditLogRead = {
    events: 6,
    inPeriod: 6,
    malformed: { count: 0, lines: [] },
    chain: { status: "absent" },
    payloads: { input: 6, inputHash: 0, output: 0 },
    simulationFields: { calls: 6, without: 0 },
    policyHashes: [],
    policies: [],
    policyChanges: 0,
    period: { from: "2026-12-01T09:00:00.000Z", to: "2026-12-01T09:05:00.000Z" },
    processes: { count: 1, known: true, fromStart: true },
    definitionChanges: { tools: [], locked: [], complete: true },
    sessions: [],
  };
  const policy = { policy: validated({}), file: "p.yaml", sha256: "abc" };
  let line = 0;
  const call = (tool: string, baseline: Evaluation, candidate: Evaluation, extra: Partial<CallSimulation> = {}): CallSimulation => ({
    id: `c${++line}`,
    line,
    ts: `2026-12-01T09:0${line}:00.000Z`,
    sessionId: `s${line % 2}`,
    user: line % 2 ? "alice" : "bob",
    tool,
    recorded: baseline.verdicts[0]!,
    baseline,
    candidate,
    worlds: candidate.verdicts.map((_, index) => [0, index] as [number, number]),
    fidelity: "reproduced",
    downstream: false,
    ...extra,
  });
  const run = (calls: CallSimulation[]): EngineRun => ({ calls, open: 0, policyHashes: { baseline: "h", candidate: "h2", logged: [], baselineLogged: null } });

  it("groups changes per tool and decision pair, most calls first", () => {
    line = 0;
    const calls = [
      call("mail__send", sure(allow), sure(deny)),
      call("db__query", sure(allow), sure(deny)),
      call("db__query", sure(allow), sure(deny), { downstream: true }),
      call("github__delete_repo", sure(deny), sure(allow)),
      call("db__query", sure(allow), either(allow, deny)),
    ];
    const report = buildSimulationReport(run(calls), log, policy, policy, { now: "2026-12-09T00:00:00Z", examples: 1 });
    expect(report.changes.map((group) => [group.kind, group.certainty, group.tool, group.calls])).toEqual([
      ["newly-blocked", "exact", "db__query", 2],
      ["newly-blocked", "exact", "mail__send", 1],
      ["newly-blocked", "possible", "db__query", 1],
      ["newly-allowed", "exact", "github__delete_repo", 1],
    ]);
    expect(report.changes[0]).toMatchObject({ sessions: 2, users: 2, downstream: 1, examples: [{ callId: "c2", line: 2, sessionId: "s0", user: "bob" }] });
    expect(report.totals["newly-blocked"]).toEqual({ exact: 3, possible: 1 });
    expect(report.coverage).toMatchObject({ calls: 5, exact: 0.8, partial: 0, unknown: 0.2, missing: expect.objectContaining({ args: 1 }) });
    expect(report.gate).toMatchObject({ failed: true, exitCode: 1, triggered: [{ kind: "newly-allowed", exact: 1, possible: 0 }] });
  });

  it("fails the gate on possible changes only with strict, and on low coverage with exit code 3", () => {
    line = 0;
    const calls = [call("db__query", sure(deny), either(deny, allow)), call("db__query", sure(allow), sure(allow))];
    const loose = buildSimulationReport(run(calls), log, policy, policy, { now: "2026-12-09T00:00:00Z" });
    expect(loose.gate).toMatchObject({ failed: false, exitCode: 0, minCoverage: null });
    const strict = buildSimulationReport(run(calls), log, policy, policy, { now: "2026-12-09T00:00:00Z", strict: true });
    expect(strict.gate).toMatchObject({ failed: true, exitCode: 1, triggered: [{ kind: "newly-allowed", exact: 0, possible: 1 }] });
    const covered = buildSimulationReport(run(calls), log, policy, policy, { now: "2026-12-09T00:00:00Z", minCoverage: 0.9 });
    expect(covered.gate).toMatchObject({ failed: false, belowCoverage: true, exitCode: 3 });
  });

  it("reports only the calls the filter selects", () => {
    line = 0;
    const calls = [call("mail__send", sure(allow), sure(deny)), call("db__query", sure(allow), sure(deny))];
    const report = buildSimulationReport(run(calls), log, policy, policy, { now: "2026-12-09T00:00:00Z", filter: { tool: "db__*" } });
    expect(report.source.calls).toBe(1);
    expect(report.changes.map((group) => group.tool)).toEqual(["db__query"]);
  });

  it("counts mismatches and lists the first ones", () => {
    line = 0;
    const calls = [
      call("mail__send", sure(allow), sure(allow), { fidelity: "mismatch", recorded: deny }),
      call("db__query", sure(allow), sure(allow)),
      // Decided under another policy: not the baseline's to reproduce
      call("db__query", sure(allow), sure(allow), { fidelity: "mismatch", recorded: deny, policyChanged: true }),
    ];
    const report = buildSimulationReport(run(calls), log, policy, policy, { now: "2026-12-09T00:00:00Z" });
    expect(report.fidelity).toEqual({ compared: 2, reproduced: 1, undetermined: 0, mismatches: 1, rate: 0.5, policyChanged: 1 });
    expect(report.mismatches).toEqual([expect.objectContaining({ callId: "c1", recorded: deny, simulated: [allow] })]);
  });
});
