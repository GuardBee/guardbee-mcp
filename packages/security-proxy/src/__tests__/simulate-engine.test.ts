import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GatewayPolicy } from "@guardbee/guard-core";
import { AuditLogger } from "../audit/logger.js";
import { GROUP_SALT_ENV } from "../audit/simulation.js";
import { readAuditLog } from "../simulate/reader.js";
import { reportToJson, runEngine, simulate, type CallSimulation, type SimulatedPolicy, type Verdict } from "../simulate/index.js";
import type { AuditEvent } from "../types.js";
import { BASE_POLICY, scenarioPolicy, validated, writeInterleaved, writeScenarios, type ScenarioPolicy } from "./simulate-fixtures.js";

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "gb-sim-engine-"));
});
afterEach(() => {
  vi.unstubAllEnvs();
  fs.rmSync(dir, { recursive: true, force: true });
});

const NOW = "2026-12-09T08:00:00.000Z";

/** A copy of the scenario policy with its policy fields edited and validated again. */
function changed(base: ScenarioPolicy, edit: (policy: GatewayPolicy) => void, detectors: { judge?: Partial<ScenarioPolicy["judge"]>; classifier?: Partial<ScenarioPolicy["classifier"]> } = {}): ScenarioPolicy {
  const policy = structuredClone(base.policy);
  edit(policy);
  return { policy: validated(policy as unknown as Record<string, unknown>), judge: { ...base.judge, ...detectors.judge }, classifier: { ...base.classifier, ...detectors.classifier } };
}

/** What the gateway's log can confirm of a decision. */
const observable = (verdict: Verdict) => ({ outcome: verdict.outcome, stage: verdict.stage, ruleId: verdict.ruleId, approvals: verdict.approvals });

const byTool = (calls: CallSimulation[], tool: string) => calls.filter((call) => call.tool === tool);

/** Rewrite a log through AuditLogger without the replay fields, as an older gateway wrote it. */
async function withoutReplayFields(file: string): Promise<string> {
  const out = file.replace(/\.jsonl$/, "-old.jsonl");
  const audit = new AuditLogger({ enabled: true, sink: "file", filePath: out, includePayloads: true });
  for (const line of fs.readFileSync(file, "utf8").trim().split("\n")) {
    const { hash: _hash, prevHash: _prev, policyHash: _policy, policyVersion: _version, callId: _call, stage: _stage, action: _action, groups: _groups, topics: _topics, saltId: _salt, processId: _process, ...event } = JSON.parse(line) as AuditEvent;
    audit.log(event as AuditEvent);
  }
  await audit.close();
  return out;
}

describe("simulate: the same policy changes nothing", () => {
  it("reproduces every scenario exactly from a log with payloads", async () => {
    const log = await readAuditLog(await writeScenarios(dir, { includePayloads: true }));
    const policy = scenarioPolicy();
    const report = await simulate({ log, baseline: policy, candidate: policy, options: { now: NOW } });

    expect(report.source).toMatchObject({ calls: 20, sessions: 5, open: 0, chain: { status: "intact" } });
    expect(report.fidelity).toEqual({ compared: 20, reproduced: 20, undetermined: 0, mismatches: 0, rate: 1, policyChanged: 0 });
    expect(report.coverage).toMatchObject({ calls: 20, exact: 1, partial: 0, unknown: 0 });
    expect(report.changes).toEqual([]);
    expect(Object.values(report.totals).every((total) => total.exact === 0 && total.possible === 0)).toBe(true);
    expect(report.gate).toMatchObject({ failed: false, exitCode: 0 });
    expect(report.notes).not.toContainEqual(expect.stringContaining("policyHash is not in the log"));

    // Every decision the scenarios show was decided again, the same way
    const run = await runEngine({ log, baseline: policy, candidate: policy });
    const decided = run.calls.map((call) => [call.tool, call.recorded.outcome, call.recorded.stage ?? "", call.recorded.ruleId ?? ""].join(" "));
    expect(decided).toEqual(
      expect.arrayContaining([
        "mail__send block policy no-rival-mail",
        "mail__send forward  ask-before-mail",
        "mail__send block policy ask-before-mail",
        "db__query forward  salaries-masked",
        "db__query forward  watch-db",
        "db__query block quota quota:db-quota",
        "github__create_pull_request block toxic-flow ",
        "web__fetch_page block injection classifier:injection",
        "docs__read block anomaly anomaly:call_burst",
      ]),
    );
    expect(run.calls.every((call) => call.fidelity === "reproduced" && call.candidate.certain)).toBe(true);
  });

  it("finds no change from a log without payloads either, and narrows its doubt with the logged decisions", async () => {
    const log = await readAuditLog(await writeScenarios(dir, { includePayloads: false }));
    const policy = scenarioPolicy();
    const report = await simulate({ log, baseline: policy, candidate: policy, options: { now: NOW } });

    expect(report.changes).toEqual([]);
    expect(report.fidelity).toMatchObject({ mismatches: 0, compared: 20 });
    expect(report.fidelity!.undetermined).toBeGreaterThan(0);
    // The logged rule says which way the hashed arguments went
    expect(report.coverage.exact).toBeGreaterThanOrEqual(0.9);
    expect(report.notes).toContainEqual(expect.stringContaining("audit.includePayloads is off"));
  });

  it("writes the same bytes for the same input", async () => {
    const log = await readAuditLog(await writeScenarios(dir, { includePayloads: false }));
    const policy = scenarioPolicy();
    const candidate = changed(policy, (p) => p.rules.splice(1, 1));
    const once = reportToJson(await simulate({ log, baseline: policy, candidate, options: { now: NOW } }));
    const twice = reportToJson(await simulate({ log, baseline: policy, candidate, options: { now: NOW } }));
    expect(twice).toBe(once);
    expect(JSON.parse(once)).toMatchObject({ schema: "guardbee.policy-simulation/1", generatedAt: NOW });
  });

  it("pairs calls in flight at once by callId", async () => {
    const log = await readAuditLog(await writeInterleaved(dir, "lifo", false));
    expect(log.sessions[0]!.calls.every((call) => call.pairing === "callId")).toBe(true);
    // The policy the log was written under: outcomes recorded under another policy would stand for no policy
    const policy = { policy: validated(BASE_POLICY as Record<string, unknown>) };
    const run = await runEngine({ log, baseline: policy, candidate: policy });
    // Payloads off: a rule on the table name leaves two decisions, and each call's logged one settles it
    expect(run.calls.map((call) => [call.fidelity, call.baseline.certain, call.baseline.verdicts[0]!.ruleId])).toEqual([
      ["undetermined", true, "watch-db"],
      ["undetermined", true, "watch-db"],
    ]);
  });
});

describe("simulate: a changed policy", () => {
  it("predicts what the gateway really does under the candidate", async () => {
    const base = scenarioPolicy();
    const candidate = changed(
      base,
      (p) => {
        p.rules = p.rules.filter((rule) => rule.id !== "ask-before-mail");
        p.rules.find((rule) => rule.id === "salaries-masked")!.mask = { fields: ["iban", "name"] };
        p.quotas[0]!.limit = 3;
      },
      { classifier: { blockAt: 0.55 }, judge: { minConfidence: 0.7 } },
    );
    const log = await readAuditLog(await writeScenarios(dir, { includePayloads: true }));
    const predicted = await runEngine({ log, baseline: base, candidate });
    // The same traffic through a gateway that runs the candidate
    const real = await runEngine({ log: await readAuditLog(await writeScenarios(dir, { includePayloads: true, scenario: candidate, name: "real.jsonl" })), baseline: "recorded", candidate });

    expect(predicted.calls).toHaveLength(real.calls.length);
    for (const [index, call] of predicted.calls.entries()) {
      expect(call.candidate.verdicts, `${call.tool} #${index}`).toHaveLength(1);
      expect(observable(call.candidate.verdicts[0]!), `${call.tool} #${index}`).toEqual(observable(real.calls[index]!.recorded));
    }

    const report = await simulate({ log, baseline: base, candidate, options: { now: NOW } });
    const totals = Object.fromEntries(Object.entries(report.totals).filter(([, total]) => total.exact + total.possible > 0));
    expect(totals).toEqual({
      "newly-blocked": { exact: 2, possible: 0 },
      // bob's third query fits the larger quota: recounted on the virtual clock, so approximate
      "newly-allowed": { exact: 1, possible: 1 },
      "approval-removed": { exact: 2, possible: 0 },
      "mask-changed": { exact: 1, possible: 0 },
    });
    expect(report.changes.find((group) => group.kind === "newly-blocked" && group.after.ruleId === "judge:injection")).toMatchObject({ tool: "web__fetch_page", calls: 1, certainty: "exact" });
    expect(report.changes.find((group) => group.kind === "newly-allowed" && group.certainty === "possible")).toMatchObject({ tool: "db__query", unknownInputs: ["clock"] });
    expect(report.gate).toMatchObject({ failOn: ["newly-allowed", "approval-removed", "block-to-approval", "masking-removed"], failed: true, exitCode: 1, triggered: [{ kind: "newly-allowed", exact: 1, possible: 1 }, { kind: "approval-removed", exact: 2, possible: 0 }] });
  });

  it("marks what follows a changed call in its session as counterfactual", async () => {
    const base = scenarioPolicy();
    // The issue is never read: the pull request that completed the trifecta goes out
    const candidate = changed(base, (p) => p.rules.unshift({ id: "no-issues", match: { tool: "github__get_issue" }, action: "deny" }));
    const log = await readAuditLog(await writeScenarios(dir, { includePayloads: true }));
    const run = await runEngine({ log, baseline: base, candidate });
    const alice = run.calls.filter((call) => call.sessionId === "s-alice");
    expect(alice.map((call) => call.downstream)).toEqual([false, true, true, true, true]);
    const pr = byTool(alice, "github__create_pull_request")[0]!;
    expect(pr.candidate.taint).toEqual({ untrusted: false, sensitive: true });
    expect(pr.candidate.verdicts.map(observable)).toEqual([{ outcome: "forward", approvals: [] }]);

    const report = await simulate({ log, baseline: base, candidate, options: { now: NOW } });
    expect(report.changes.find((group) => group.tool === "github__create_pull_request")).toMatchObject({ kind: "newly-allowed", certainty: "exact", downstream: 1 });
  });

  it("takes the logged decisions as the baseline with recorded", async () => {
    const base = scenarioPolicy();
    const candidate = changed(base, (p) => (p.rules = p.rules.filter((rule) => rule.id !== "no-rival-mail")));
    const log = await readAuditLog(await writeScenarios(dir, { includePayloads: true }));
    const report = await simulate({ log, baseline: "recorded", candidate, options: { now: NOW, assumeApproval: "declined" } });
    expect(report.fidelity).toBeNull();
    expect(report.policies.baseline).toBe("recorded");
    // Mail to the rival now needs an approval, which is assumed declined: a refusal became a question. The
    // settings the log was written under are not known, so the checks before the rules may have gone otherwise
    expect(report.changes).toContainEqual(expect.objectContaining({ kind: "block-to-approval", certainty: "possible", tool: "mail__send", calls: 1 }));
    expect(report.changes.filter((group) => group.certainty === "exact")).toEqual([]);
    expect(report.notes).toContainEqual(expect.stringMatching(/^baseline: the logged decisions; the settings they were made under are not known/));
    expect(report.gate).toMatchObject({ failed: false });
  });
});

describe("simulate: recorded judge and classifier readings", () => {
  it("applies the candidate's thresholds to recorded scores and verdicts, exactly", async () => {
    const base = scenarioPolicy();
    const log = await readAuditLog(await writeScenarios(dir, { includePayloads: true }));
    // The judge said malicious at 0.8: below 0.9 the warning stood, at 0.7 it blocks
    const judge = await simulate({ log, baseline: base, candidate: changed(base, () => {}, { judge: { minConfidence: 0.7 } }), options: { now: NOW } });
    expect(judge.changes).toEqual([expect.objectContaining({ kind: "newly-blocked", certainty: "exact", tool: "web__fetch_page", calls: 1, after: expect.objectContaining({ ruleId: "judge:injection" }) })]);
    // The middling score 0.6 blocks under blockAt 0.55
    const classifier = await simulate({ log, baseline: base, candidate: changed(base, () => {}, { classifier: { blockAt: 0.55 } }), options: { now: NOW } });
    expect(classifier.changes).toEqual([expect.objectContaining({ kind: "newly-blocked", certainty: "exact", tool: "web__fetch_page", calls: 1, after: expect.objectContaining({ ruleId: "classifier:injection" }) })]);
  });

  it("keeps a call possible when the reading it now needs was never recorded", async () => {
    const base = scenarioPolicy();
    const log = await readAuditLog(await writeScenarios(dir, { includePayloads: true }));
    // Scores under warnAt were not logged, only that they stayed under it
    const stricter = await simulate({ log, baseline: base, candidate: changed(base, () => {}, { classifier: { warnAt: 0.05, blockAt: 0.1 } }), options: { now: NOW } });
    const blocked = stricter.changes.filter((group) => group.kind === "newly-blocked");
    expect(blocked.find((group) => group.certainty === "exact")).toMatchObject({ tool: "web__fetch_page", calls: 3 });
    expect(blocked.filter((group) => group.certainty === "possible").every((group) => group.unknownInputs.includes("classifier"))).toBe(true);
    expect(stricter.totals["newly-blocked"].possible).toBeGreaterThan(0);

    // Under a higher blockAt the high score only warns, and the judge is asked: its verdict was never recorded.
    // Nor did the gateway get to the checks after it, on the tool's definition
    const looser = await simulate({ log, baseline: base, candidate: changed(base, () => {}, { classifier: { blockAt: 0.99 } }), options: { now: NOW } });
    expect(looser.changes.find((group) => group.kind === "newly-allowed")).toMatchObject({ certainty: "possible", tool: "web__fetch_page", unknownInputs: expect.arrayContaining(["judge", "definitions"]) });
    expect(looser.gate.failed).toBe(false);
    expect((await simulate({ log, baseline: base, candidate: changed(base, () => {}, { classifier: { blockAt: 0.99 } }), options: { now: NOW, strict: true } })).gate.failed).toBe(true);
  });

  it("notes a judge model change and a newly added judge", async () => {
    const base = scenarioPolicy();
    const log = await readAuditLog(await writeScenarios(dir, { includePayloads: true }));
    const otherModel = changed(base, () => {}, { judge: { model: "llama3.1:8b" } });
    expect((await simulate({ log, baseline: base, candidate: otherModel, options: { now: NOW } })).notes).toContainEqual(expect.stringContaining("judge.model changed"));
    const noJudge: SimulatedPolicy = { policy: base.policy, classifier: base.classifier };
    const report = await simulate({ log, baseline: noJudge, candidate: base, options: { now: NOW } });
    expect(report.notes).toContainEqual(expect.stringContaining("judge: added by the candidate"));
    // A baseline without the judge is not what wrote the log: its hash says so, and nothing recorded is reused
    expect(report.policies.baseline).toMatchObject({ policyHash: expect.not.stringMatching(log.policyHashes[0]!) });
    expect(report.fidelity).toMatchObject({ compared: 0, policyChanged: 20 });
    expect(report.changes.filter((group) => group.certainty === "exact")).toEqual([]);
  });
});

describe("simulate: virtual clock", () => {
  it("recounts quotas and anomaly windows from the event timestamps", async () => {
    const base = scenarioPolicy();
    const log = await readAuditLog(await writeScenarios(dir, { includePayloads: true }));
    const tighter = changed(base, (p) => {
      p.quotas[0]!.limit = 1;
      p.interceptors.anomaly!.callBurst = { count: 2, windowSeconds: 60 };
    });
    const run = await runEngine({ log, baseline: base, candidate: tighter });
    const verdicts = (tool: string) => byTool(run.calls, tool).map((call) => call.candidate.verdicts[0]!.stage ?? "forward");
    // bob's third query trips the tighter call burst before it reaches the quota
    expect(verdicts("db__query")).toEqual(["forward", "quota", "anomaly"]);
    expect(verdicts("docs__read")).toEqual(["forward", "forward", "anomaly", "anomaly", "anomaly", "anomaly"]);
    // Counted under other settings than the log's: approximate
    expect(byTool(run.calls, "docs__read")[2]!.candidate.unknown).toEqual(["clock"]);
  });
});

describe("simulate: replay fields", () => {
  const groupRule = (base: ScenarioPolicy) => changed(base, (p) => p.rules.unshift({ id: "eng-no-mail", match: { tool: "mail__send", group: "eng" }, action: "deny" }));

  it("matches group rules on hashed groups with the salt, and is more certain with the replay fields", async () => {
    vi.stubEnv(GROUP_SALT_ENV, "salt-for-tests");
    const base = scenarioPolicy();
    const candidate = groupRule(base);
    const file = await writeScenarios(dir, { includePayloads: false });
    const log = await readAuditLog(file);
    expect(log.sessions[0]!.calls[0]!.groups).toHaveLength(1);
    expect(log.sessions[0]!.calls[0]!.groups![0]).not.toBe("eng");

    const salted = await simulate({ log, baseline: base, candidate, options: { now: NOW, groupSalt: "salt-for-tests" } });
    const unsalted = await simulate({ log, baseline: base, candidate, options: { now: NOW } });
    const old = await simulate({ log: await readAuditLog(await withoutReplayFields(file)), baseline: base, candidate, options: { now: NOW, groupSalt: "salt-for-tests" } });

    // alice is in eng: her approved mail is now denied, for sure only with the salt
    const aliceMail = (report: typeof salted) => report.changes.find((group) => group.kind === "newly-blocked" && group.tool === "mail__send");
    expect(aliceMail(salted)).toMatchObject({ certainty: "exact", users: 1, after: expect.objectContaining({ ruleId: "eng-no-mail" }) });
    expect(aliceMail(unsalted)).toMatchObject({ certainty: "possible", unknownInputs: expect.arrayContaining(["groups"]) });
    expect(aliceMail(old)).toMatchObject({ certainty: "possible" });
    expect(unsalted.notes).toContainEqual(expect.stringContaining("no group salt given"));

    expect(salted.coverage.exact).toBeGreaterThan(unsalted.coverage.exact);
    expect(salted.coverage.exact).toBeGreaterThan(old.coverage.exact);
    expect(salted.coverage.missing.groups).toBe(0);
    expect(old.coverage.missing.groups).toBeGreaterThan(0);
  });

  it("warns when the log was written under another policy than the baseline", async () => {
    const base = scenarioPolicy();
    const log = await readAuditLog(await writeScenarios(dir, { includePayloads: true }));
    const other = changed(base, (p) => p.rules.splice(0, 1));
    const report = await simulate({ log, baseline: other, candidate: base, options: { now: NOW } });
    expect(report.notes[0]).toMatch(/^baseline: its policyHash is not in the log/);
    // Decided under another policy: not compared, and nothing the log recorded is reused for them
    expect(report.fidelity).toMatchObject({ compared: 0, policyChanged: 20 });
    expect(report.mismatches).toEqual([]);
  });
});
