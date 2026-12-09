import { buildSimulationReport, type ReportOptions, type SimulationReport } from "./diff.js";
import { runEngine, type EngineOptions, type SimulatedPolicy } from "./engine.js";
import type { AuditLogRead } from "./reader.js";

/**
 * The policy simulator: replay an audit log under the policy in force and
 * a candidate, and report what the candidate would change.
 *
 *   const log = await readAuditLog("audit.jsonl", { from, to });
 *   const report = await simulate({ log, baseline: loadPolicyFile("guardbee-proxy.yaml"), candidate: loadPolicyFile("candidate.yaml") });
 *   process.exitCode = report.gate.exitCode;
 */

export interface SimulationInput {
  /** The log, as readAuditLog() or AuditLogReader gives it. */
  log: AuditLogRead;
  /** The policy the log was written under, or `recorded` to take the logged decisions as the baseline. */
  baseline: SimulatedPolicy | "recorded";
  /** The policy to try. */
  candidate: SimulatedPolicy;
  options?: EngineOptions & ReportOptions;
}

/**
 * Simulate `candidate` over `log` against `baseline`. Nothing outside the
 * process is called and no clock is read but for `generatedAt`, which
 * `options.now` fixes. The same input always gives the same report.
 *
 * Every change is marked `exact` or `possible`. A possible change depends on
 * something the log does not hold, named in its `unknownInputs`: arguments
 * logged only as a hash, groups without the salt, an approval nobody was
 * asked, a classifier score or judge verdict that was not recorded.
 *
 * The CLI maps `report.gate.exitCode` to the process exit code; errors
 * reading the inputs are its own exit code 2.
 */
export async function simulate(input: SimulationInput): Promise<SimulationReport> {
  const options = input.options ?? {};
  const run = await runEngine({ log: input.log, baseline: input.baseline, candidate: input.candidate, options });
  return buildSimulationReport(run, input.log, input.baseline, input.candidate, { ...options, saltGiven: options.groupSalt !== undefined });
}

export { CHANGE_KINDS, DEFAULT_FAIL_ON, REPORT_SCHEMA, UNKNOWN_INPUTS, buildSimulationReport, changesBetween, changesOf, parseFailOn, reportToJson } from "./diff.js";
export type { CallChange, CallExample, Certainty, ChangeGroup, ChangeKind, Mismatch, PolicyRef, ReportOptions, SimulationReport } from "./diff.js";
export { runEngine, simulatedHash, stageOf } from "./engine.js";
export type { CallSimulation, EngineInput, EngineOptions, EngineRun, Evaluation, Fidelity, SimulatedPolicy, TaintView, UnknownInput, Verdict } from "./engine.js";
export { describeVerdict, renderSimulation, renderSimulationMarkdown, renderSimulationText, sanitize, SIMULATION_FORMATS } from "./render.js";
export type { RenderOptions, SimulationFormat } from "./render.js";
export { loadPolicyFile, parsePolicyFile, PolicyFileError } from "./policy-file.js";
export type { PolicyFile, PolicyFileKind } from "./policy-file.js";
export { AuditLogReader, readAuditLog } from "./reader.js";
export type { AuditChainStatus, AuditLogRead, PolicySpan, ReadOptions } from "./reader.js";
export { INPUT_ERROR, SIMULATE_USAGE, simulateCommand } from "./command.js";
export type { CommandIo } from "./command.js";
