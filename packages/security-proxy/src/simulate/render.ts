import { CHANGE_KINDS, reportToJson, type ChangeGroup, type ChangeKind, type Mismatch, type SimulationReport } from "./diff.js";
import type { UnknownInput, Verdict } from "./engine.js";

/**
 * The simulation report for people: plain text for a terminal, Markdown for
 * a pull request comment or a GitHub step summary, and the JSON as it is.
 *
 * Tool names, users, sessions and rule ids come from the audit log, which a
 * tool server or an agent can steer. Every one of them is cleaned of
 * terminal escape sequences, control characters and bidirectional overrides
 * before it is shown, so a log line cannot repaint the terminal or make a
 * rule id read backwards.
 */

export type SimulationFormat = "text" | "md" | "json";

export const SIMULATION_FORMATS: readonly SimulationFormat[] = ["text", "md", "json"];

export interface RenderOptions {
  /** ANSI colors in the text output. Default false. */
  color?: boolean;
  /** List the calls the baseline decides otherwise than the log. */
  showMismatches?: boolean;
  /** Change groups shown per kind before "N more". Default 10. */
  maxGroups?: number;
  /** Examples shown per group, at most those in the report. Default 3. */
  maxExamples?: number;
}

const MAX_FIELD = 80;
// CSI and OSC sequences go whole, so no "[31m" is left behind
const ESCAPE_SEQUENCE = /\u001b\[[0-?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)?|\u001b[@-_]/g;
// C0 and C1 controls, bidi marks, embeddings, overrides and isolates, zero-width characters, line and paragraph separators
const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;

/**
 * Text from the log made safe to print: escape sequences removed, every
 * other control, bidi and zero-width character replaced by U+FFFD so that
 * something hidden stays visible, cut to 80 characters.
 */
export function sanitize(text: string, max = MAX_FIELD): string {
  const clean = text.replace(ESCAPE_SEQUENCE, "\ufffd").replace(UNSAFE, "\ufffd");
  const chars = [...clean];
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : clean;
}

/**
 * Labels by change kind. Kinds this build does not know yet, from a newer
 * report, are shown by their name.
 */
const KIND_LABEL: Record<string, string> = {
  "newly-blocked": "newly blocked",
  "newly-allowed": "newly allowed",
  "approval-added": "newly needs approval",
  "approval-removed": "no longer needs approval",
  "block-to-approval": "blocked, now only needs approval",
  "mask-changed": "masking changed",
  "masking-added": "masking added",
  "masking-removed": "masking removed",
  "warning-added": "warning added",
  "warning-removed": "warning removed",
  "rule-changed": "decided by another rule",
  "taint-changed": "taint changed downstream",
};
const kindLabel = (kind: string) => KIND_LABEL[kind] ?? sanitize(kind);

/** Changes that open something up: the ones a security review looks at first. */
const LOOSENING = new Set<string>(["newly-allowed", "approval-removed", "block-to-approval", "masking-removed", "warning-removed"]);
const TIGHTENING = new Set<string>(["newly-blocked", "approval-added", "mask-changed", "masking-added", "warning-added"]);

/** Every kind the report can hold: this build's, in order, then any other the report carries. */
function kindsOf(report: SimulationReport): ChangeKind[] {
  const extra = [...Object.keys(report.totals), ...report.changes.map((group) => group.kind)].filter((kind) => !(CHANGE_KINDS as readonly string[]).includes(kind));
  return [...CHANGE_KINDS, ...new Set(extra)] as ChangeKind[];
}

const totalOf = (report: SimulationReport, kind: ChangeKind) => report.totals[kind] ?? { exact: 0, possible: 0 };

const INPUT_REASON: Record<string, string> = {
  args: "arguments logged only as a hash",
  groups: "caller groups not known",
  topics: "topics not logged",
  tainted: "data taint not known",
  user: "user not logged",
  labels: "tool labels guessed from its definition",
  approval: "nobody was asked: the answer could go either way",
  classifier: "no classifier score recorded",
  judge: "no judge verdict recorded",
  clock: "quota and anomaly counters recounted",
  result: "checks on tool results differ between the policies",
  definitions: "checks on tool definitions the gateway did not run",
};

const INPUT_NAME: Record<string, string> = {
  args: "arguments",
  groups: "groups",
  topics: "topics",
  tainted: "data taint",
  user: "user",
  labels: "labels",
  approval: "approval answers",
  classifier: "classifier scores",
  judge: "judge verdicts",
  clock: "counters",
  result: "result checks",
  definitions: "definition checks",
};

const count = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;
const percent = (ratio: number) => `${Math.round(ratio * 1000) / 10}%`;
const shortTime = (ts: string) => sanitize(ts.replace(/\.\d{3}Z$/, "Z"));

/** What a policy does with a call, in a few words. */
export function describeVerdict(verdict: Verdict): string {
  const rule = verdict.ruleId === undefined ? "" : ` ${sanitize(verdict.ruleId)}`;
  const approvals = verdict.approvals.map((key) => sanitize(key)).join(", ");
  if (verdict.outcome === "block") {
    if (verdict.approval) return `blocked: approval ${verdict.approval}${approvals ? ` for ${approvals}` : ""}`;
    const refusal = verdict.stage === "policy" ? `denied by rule${rule}` : verdict.stage === "toxic-flow" ? "blocked as a toxic flow" : `blocked at ${verdict.stage ?? "an earlier stage"}${rule ? ` by${rule}` : ""}`;
    return approvals ? `${refusal}, after approval ${approvals}` : refusal;
  }
  const parts = [verdict.ruleId === undefined ? "allowed by default" : `allowed, rule${rule}`];
  if (approvals) parts.push(`after approval ${approvals}`);
  if (verdict.policy === "warn" || verdict.toxicFlow === "warn") parts.push("with a warning");
  if (verdict.mask) parts.push(verdict.mask.fields.length > 0 ? `masking ${verdict.mask.fields.map((field) => sanitize(field)).join(", ")}` : "masked");
  return parts.join(", ");
}

/** The rule a change is about: the candidate's for a tightening, the baseline's for a loosening. */
function ruleOf(group: ChangeGroup): string {
  const name = (verdict: Verdict) => (verdict.ruleId !== undefined ? sanitize(verdict.ruleId) : verdict.stage === undefined || verdict.stage === "policy" ? "default" : verdict.stage);
  if (group.kind === "rule-changed") return `${name(group.before)} → ${name(group.after)}`;
  const keys = (from: Verdict, without: Verdict) => from.approvals.filter((key) => !without.approvals.includes(key)).map((key) => sanitize(key));
  if (group.kind === "approval-added") return keys(group.after, group.before).join(", ") || name(group.after);
  if (group.kind === "approval-removed") return keys(group.before, group.after).join(", ") || name(group.before);
  return LOOSENING.has(group.kind) ? name(group.before) : name(group.after);
}

/** Why a group is exact or only possible. */
function certaintyOf(group: ChangeGroup): string {
  const parts: string[] = [];
  if (group.certainty === "exact") parts.push("exact: the log holds every input this decision needs");
  else parts.push(`possible: ${group.unknownInputs.map((input) => INPUT_REASON[input] ?? `${sanitize(input)} not known`).join("; ") || "depends on an input the log does not hold"}`);
  if (group.downstream > 0) parts.push(`${plural(group.downstream, "call")} after an earlier change in the session: counterfactual`);
  return parts.join(" · ");
}

function sessionLabel(id: string | null): string {
  if (id === null) return "stdio";
  const clean = sanitize(id, 40);
  return clean.length > 12 ? `${clean.slice(0, 11)}…` : clean;
}

function title(report: SimulationReport): string {
  const candidate = sanitize(report.policies.candidate.file ?? "candidate");
  const baseline = report.policies.baseline === "recorded" ? "the logged decisions" : sanitize(report.policies.baseline.file ?? "baseline");
  return `Policy simulation: ${candidate} vs ${baseline}`;
}

function chainText(report: SimulationReport): string {
  const chain = report.source.chain;
  if (chain.status === "intact") return "hash chain intact";
  if (chain.status === "absent") return "no hash chain";
  return `hash chain BROKEN at line ${chain.line}`;
}

function logLine(report: SimulationReport): string {
  const { source } = report;
  // A log without users, from stdio or API keys, would only say "0 users"
  const parts = [plural(source.events, "event"), plural(source.calls, "call"), plural(source.sessions, "session"), ...(source.users > 0 ? [plural(source.users, "user")] : [])];
  // A log from before processes were told apart carries no such information
  const processes = source.processes;
  if (processes) parts.push(!processes.known ? "writers not told apart" : processes.count === 1 ? "1 gateway process" : `${count(processes.count)} gateway processes${processes.fromStart ? "" : ", not all from their start"}`);
  if (source.open > 0) parts.push(`${count(source.open)} without a decision`);
  if (source.malformed > 0) parts.push(`${plural(source.malformed, "malformed line")} skipped`);
  return parts.join(" · ");
}

function baselineLine(report: SimulationReport, showMismatches: boolean): string {
  const fidelity = report.fidelity;
  if (!fidelity) return "the decisions in the log: --baseline recorded";
  const parts = [`${percent(fidelity.rate)} of ${plural(fidelity.compared, "logged decision")} reproduced`];
  if (fidelity.undetermined > 0) parts.push(`${count(fidelity.undetermined)} undetermined`);
  if (fidelity.mismatches > 0) parts.push(`${count(fidelity.mismatches)} differ${showMismatches ? "" : ", list them with --show-mismatches"}`);
  if (fidelity.policyChanged > 0) parts.push(`${plural(fidelity.policyChanged, "call")} logged under another policy, not compared`);
  return parts.join(" · ");
}

/** Where the policy changed inside the period, by dashboard version and hash; null when it did not. */
function policyLine(report: SimulationReport): string | null {
  const { policies, policyChanges } = report.source;
  if (!policies || policyChanges === undefined || policyChanges === 0) return null;
  const shown = policies.slice(0, 4).map((span) => {
    const version = span.policyVersion !== undefined ? `v${sanitize(String(span.policyVersion), 20)} ` : "";
    return `${version}${span.policyHash !== undefined ? sanitize(span.policyHash, 64).slice(0, 8) : "no hash"} from line ${span.line}`;
  });
  const more = policyChanges + 1 - shown.length;
  return `changed ${policyChanges === 1 ? "once" : `${count(policyChanges)} times`}: ${shown.join(" → ")}${more > 0 ? ` → ${count(more)} more` : ""}`;
}

function coverageLines(report: SimulationReport): [string, string | null] {
  const { coverage } = report;
  // Every share of the calls the report gives, the known ones first, so a share a newer report adds is not dropped
  const shares = Object.entries(coverage as unknown as Record<string, unknown>).filter((entry): entry is [string, number] => entry[0] !== "calls" && typeof entry[1] === "number");
  const order = ["exact", "partial", "undetermined", "unknown"];
  const rank = (name: string) => (order.includes(name) ? order.indexOf(name) : order.length);
  shares.sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]));
  const main = shares.map(([name, ratio]) => `${percent(ratio)} ${sanitize(name)}`).join(" · ");
  const missing = (Object.entries(coverage.missing) as [UnknownInput, number][])
    .filter(([, calls]) => calls > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([input, calls]) => `${INPUT_NAME[input] ?? sanitize(input)} ${plural(calls, "call")}`);
  return [main, missing.length > 0 ? `missing: ${missing.join(" · ")}` : null];
}

function periodText(report: SimulationReport): string {
  return report.period ? `${shortTime(report.period.from)} → ${shortTime(report.period.to)}` : "no events in the period";
}

function gateText(report: SimulationReport): { verdict: "passed" | "FAILED" | "LOW COVERAGE" | "UNDETERMINED"; detail: string } {
  const { gate } = report;
  const on = gate.failOn.length > 0 ? gate.failOn.join(", ") : "nothing";
  const mode = gate.strict ? "exact and possible changes" : "exact changes";
  if (gate.failed) {
    const what = gate.triggered.map((hit) => `${count(gate.strict ? hit.exact + hit.possible : hit.exact)} ${kindLabel(hit.kind)}`).join(", ");
    return { verdict: "FAILED", detail: `fail on ${on}, ${mode}: ${what}` };
  }
  // Calls cut off at maxPaths have decision paths nobody tried, so a gate that read nothing in them cannot pass
  const cut = gate.undetermined > 0 ? `${plural(gate.undetermined, "call")} had more decision paths than were tried` : "";
  if (gate.belowCoverage) return { verdict: "LOW COVERAGE", detail: `exact coverage ${percent(report.coverage.exact)} is below --min-coverage ${gate.minCoverage}${cut ? `; ${cut}` : ""}` };
  if (gate.undetermined > 0) return { verdict: "UNDETERMINED", detail: `${cut}, so a change among them could fail the gate` };
  return { verdict: "passed", detail: `fail on ${on}, ${mode}` };
}

const ANSI = { bold: 1, dim: 2, red: 31, green: 32, yellow: 33, cyan: 36 } as const;
type Style = keyof typeof ANSI;

/**
 * The report as plain text for a terminal: the summary, a table of totals,
 * then each kind of change with its tools, rules, call counts, examples and
 * why it is exact or only possible.
 */
export function renderSimulationText(report: SimulationReport, options: RenderOptions = {}): string {
  const paint = (text: string, ...styles: Style[]) => (options.color && styles.length > 0 ? `\u001b[${styles.map((style) => ANSI[style]).join(";")}m${text}\u001b[0m` : text);
  const kindStyle = (kind: string): Style[] => (LOOSENING.has(kind) ? ["red"] : TIGHTENING.has(kind) ? ["yellow"] : ["cyan"]);
  const maxGroups = options.maxGroups ?? 10;
  const maxExamples = options.maxExamples ?? 3;
  const out: string[] = [];
  const row = (label: string, value: string) => out.push(`${paint(label.padEnd(10), "bold")}${value}`);

  out.push(paint(title(report), "bold"), "");
  row("Period", periodText(report));
  const chain = chainText(report);
  row("Log", `${logLine(report)} · ${report.source.chain.status === "broken" ? paint(chain, "red", "bold") : chain}`);
  row("Baseline", baselineLine(report, options.showMismatches === true));
  const policy = policyLine(report);
  if (policy) row("Policy", paint(policy, "yellow"));
  const [coverage, missing] = coverageLines(report);
  row("Coverage", coverage);
  if (missing) out.push(`${" ".repeat(10)}${paint(missing, "dim")}`);
  out.push("");

  const kinds = kindsOf(report);
  // Kinds from a newer report are shown only when it counts them
  const rows = kinds.filter((kind) => (CHANGE_KINDS as readonly string[]).includes(kind) || totalOf(report, kind).exact + totalOf(report, kind).possible > 0);
  const labelWidth = Math.max(...rows.map((kind) => kindLabel(kind).length)) + 2;
  out.push(`  ${"".padEnd(labelWidth)}${paint("exact".padStart(8), "bold")}${paint("possible".padStart(10), "bold")}`);
  for (const kind of rows) {
    const { exact, possible } = totalOf(report, kind);
    const cell = (n: number, width: number) => (n === 0 ? paint("0".padStart(width), "dim") : paint(count(n).padStart(width), ...kindStyle(kind)));
    out.push(`  ${kindLabel(kind).padEnd(labelWidth)}${cell(exact, 8)}${cell(possible, 10)}`);
  }

  if (report.changes.length === 0) out.push("", "No call changes its decision under the candidate.");
  for (const kind of kinds) {
    const groups = report.changes.filter((group) => group.kind === kind);
    if (groups.length === 0) continue;
    const label = kindLabel(kind);
    out.push("", paint(`${label[0]!.toUpperCase()}${label.slice(1)}`, "bold", ...kindStyle(kind)));
    const shown = groups.slice(0, maxGroups);
    const toolWidth = Math.min(32, Math.max(...shown.map((group) => sanitize(group.tool).length)));
    const ruleWidth = Math.min(32, Math.max(...shown.map((group) => ruleOf(group).length)));
    for (const group of shown) {
      const counts = [plural(group.calls, "call"), plural(group.sessions, "session"), ...(report.source.users > 0 ? [plural(group.users, "user")] : [])].join(" · ");
      out.push(`  ${sanitize(group.tool).padEnd(toolWidth)}  ${paint("rule", "dim")} ${ruleOf(group).padEnd(ruleWidth)}  ${counts}`);
      if (group.kind === "taint-changed") {
        out.push(`    ${paint("same", "dim")} ${describeVerdict(group.after)}, but the session's taint before the call differs`);
      } else {
        out.push(`    ${paint("was ", "dim")} ${describeVerdict(group.before)}`, `    ${paint("now ", "dim")} ${describeVerdict(group.after)}`);
      }
      out.push(`    ${paint(certaintyOf(group), group.certainty === "exact" ? "green" : "yellow")}`);
      const examples = group.examples.slice(0, maxExamples);
      for (const call of examples) {
        out.push(paint(`    ${shortTime(call.ts)}  session ${sessionLabel(call.sessionId)}${call.user === null ? "" : `  ${sanitize(call.user, 32)}`}  line ${call.line}`, "dim"));
      }
      if (group.calls > examples.length && examples.length > 0) out.push(paint(`    … ${plural(group.calls - examples.length, "more call")}`, "dim"));
    }
    if (groups.length > shown.length) {
      const rest = groups.slice(shown.length);
      out.push(paint(`  … ${count(rest.length)} more, ${plural(rest.reduce((sum, group) => sum + group.calls, 0), "call")}: use --format json for every group`, "dim"));
    }
  }

  if (options.showMismatches && report.mismatches.length > 0) {
    out.push("", paint("Baseline mismatches", "bold"));
    for (const mismatch of report.mismatches) out.push(...mismatchLines(mismatch).map((line, index) => (index === 0 ? `  ${line}` : paint(`    ${line}`, "dim"))));
    const more = (report.fidelity?.mismatches ?? 0) - report.mismatches.length;
    if (more > 0) out.push(paint(`  … ${plural(more, "more call")}`, "dim"));
  }

  if (report.notes.length > 0) {
    out.push("", paint("Notes", "bold"));
    for (const note of report.notes) out.push(`  - ${sanitize(note, 400)}`);
  }

  const gate = gateText(report);
  out.push("", `${paint("Gate".padEnd(10), "bold")}${paint(gate.verdict, "bold", gate.verdict === "passed" ? "green" : "red")}  ${gate.detail}`);
  return `${out.join("\n")}\n`;
}

function mismatchLines(mismatch: Mismatch): string[] {
  const simulated = mismatch.simulated.map(describeVerdict).join(" or ");
  return [
    `${sanitize(mismatch.tool)}  ${shortTime(mismatch.ts)}  session ${sessionLabel(mismatch.sessionId)}  ${mismatch.user === null ? "-" : sanitize(mismatch.user, 32)}  line ${mismatch.line}`,
    `logged ${describeVerdict(mismatch.recorded)}  baseline ${simulated}`,
  ];
}

/** Text in a Markdown table cell or line: escaped, so the log cannot add links, HTML or columns. */
const md = (text: string) => text.replace(/[\\`*_{}[\]<>()#+!|~&]/g, (char) => `\\${char}`);
/** Text as inline code: a backtick cannot close it early, a line break cannot end the cell, a pipe cannot split it. Backslashes are escaped first so one at the end cannot turn the pipe's escape into an escaped backslash. */
const code = (text: string) => `\`${text.replace(/[\r\n]+/g, " ").replace(/`/g, "'").replace(/\\/g, "\\\\").replace(/\|/g, "\\|")}\``;

/**
 * The report as GitHub-flavored Markdown, for a pull request comment or
 * $GITHUB_STEP_SUMMARY: the gate first, the summary, a table of totals, a
 * table per kind of change, the notes folded away.
 */
export function renderSimulationMarkdown(report: SimulationReport, options: RenderOptions = {}): string {
  const maxGroups = options.maxGroups ?? 10;
  const gate = gateText(report);
  const candidate = code(sanitize(report.policies.candidate.file ?? "candidate"));
  const baseline = report.policies.baseline === "recorded" ? "the logged decisions" : code(sanitize(report.policies.baseline.file ?? "baseline"));
  const [coverage, missing] = coverageLines(report);
  const policy = policyLine(report);
  const out: string[] = [
    `## Policy simulation: ${candidate} vs ${baseline}`,
    "",
    `**Gate: ${gate.verdict === "passed" ? "✅ passed" : `❌ ${gate.verdict}`}** · ${md(gate.detail)}`,
    "",
    "| | |",
    "|---|---|",
    `| Period | ${md(periodText(report))} |`,
    `| Log | ${md(`${logLine(report)} · ${chainText(report)}`)} |`,
    `| Baseline | ${md(baselineLine(report, options.showMismatches === true))} |`,
    ...(policy ? [`| Policy | ${md(policy)} |`] : []),
    `| Coverage | ${md(coverage)}${missing ? `<br>${md(missing)}` : ""} |`,
    "",
    "| Change | Exact | Possible |",
    "|---|---:|---:|",
    ...kindsOf(report)
      .filter((kind) => totalOf(report, kind).exact + totalOf(report, kind).possible > 0)
      .map((kind) => `| ${md(kindLabel(kind))} | ${count(totalOf(report, kind).exact)} | ${count(totalOf(report, kind).possible)} |`),
  ];
  if (report.changes.length === 0) out.splice(out.length - 2, 2, "No call changes its decision under the candidate.");

  for (const kind of kindsOf(report)) {
    const groups = report.changes.filter((group) => group.kind === kind);
    if (groups.length === 0) continue;
    const label = kindLabel(kind);
    out.push("", `### ${label[0]!.toUpperCase()}${label.slice(1)}`, "", "| Tool | Rule | Calls | Sessions | Users | Was | Now | Certainty | First call |", "|---|---|---:|---:|---:|---|---|---|---|");
    for (const group of groups.slice(0, maxGroups)) {
      const first = group.examples[0];
      const where = first ? `${shortTime(first.ts)}, line ${first.line}` : "";
      const certainty = group.certainty === "exact" ? "exact" : `possible: ${group.unknownInputs.map((input) => INPUT_NAME[input] ?? sanitize(input)).join(", ")}`;
      const downstream = group.downstream > 0 ? `<br>${count(group.downstream)} counterfactual` : "";
      out.push(
        `| ${code(sanitize(group.tool))} | ${code(ruleOf(group))} | ${count(group.calls)} | ${count(group.sessions)} | ${count(group.users)} | ${md(describeVerdict(group.before))} | ${md(describeVerdict(group.after))} | ${md(certainty)}${downstream} | ${md(where)} |`,
      );
    }
    if (groups.length > maxGroups) {
      const rest = groups.slice(maxGroups);
      out.push("", `_… ${count(rest.length)} more, ${plural(rest.reduce((sum, group) => sum + group.calls, 0), "call")}: see the JSON report._`);
    }
  }

  if (options.showMismatches && report.mismatches.length > 0) {
    out.push("", "### Baseline mismatches", "", "| Tool | Time | Line | Logged | Baseline |", "|---|---|---:|---|---|");
    for (const mismatch of report.mismatches) {
      out.push(`| ${code(sanitize(mismatch.tool))} | ${md(shortTime(mismatch.ts))} | ${mismatch.line} | ${md(describeVerdict(mismatch.recorded))} | ${md(mismatch.simulated.map(describeVerdict).join(" or "))} |`);
    }
  }

  if (report.notes.length > 0) {
    out.push("", "<details><summary>Notes</summary>", "", ...report.notes.map((note) => `- ${md(sanitize(note, 400))}`), "", "</details>");
  }
  out.push("", `<sub>guardbee-proxy simulate · ${md(report.schema)} · ${md(report.generatedAt)}</sub>`);
  return `${out.join("\n")}\n`;
}

/** The report in one of the formats. */
export function renderSimulation(report: SimulationReport, format: SimulationFormat, options: RenderOptions = {}): string {
  if (format === "json") return reportToJson(report);
  if (format === "md") return renderSimulationMarkdown(report, options);
  return renderSimulationText(report, options);
}
