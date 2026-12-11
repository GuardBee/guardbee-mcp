import { randomBytes } from "crypto";
import { existsSync, readFileSync } from "fs";
import { resolve } from "path";
import { LOCK_RULES, clip, type LockFinding, type LockSeverity, type LockedServer } from "@guardbee/guard-core";
import { buildSarif } from "../sarif.js";
import type { ConfigFinding } from "../types.js";
import type { BuildLockResult } from "./build.js";
import { artifactLabel, artifactVersion } from "./resolve.js";
import type { VerifiedServer, VerifyLockResult } from "./verify.js";

/** `--fail-on` values: a severity, `any` finding, or `none`. */
export const FAIL_ON = ["critical", "high", "medium", "low", "any", "none"] as const;
export type FailOn = (typeof FAIL_ON)[number];

const RANK: Record<LockSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

/** Whether a finding reaches the `--fail-on` threshold. */
export function reachesThreshold(finding: Pick<LockFinding, "severity">, failOn: FailOn): boolean {
  if (failOn === "none") return false;
  if (failOn === "any") return true;
  return RANK[finding.severity] <= RANK[failOn];
}

/** Exit code of `lock verify`: 2 when a check could not run, 1 when a finding reaches the threshold, else 0. */
export function verifyExitCode(result: Pick<VerifyLockResult, "findings" | "errors">, failOn: FailOn): 0 | 1 | 2 {
  if (result.errors.length > 0) return 2;
  return result.findings.some((finding) => reachesThreshold(finding, failOn)) ? 1 : 0;
}

// ANSI escape sequences: CSI, OSC and two-byte escapes
const ANSI = /\u001b(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001b]*(?:\u0007|\u001b\\)|[@-Z\\-_])/g;
// C0 controls but newline, DEL and C1 controls; also the line and paragraph separators
const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029]/g;

// Format characters, among them the bidirectional controls, zero-width characters and tags; also fillers and variation selectors that show nothing
const INVISIBLE = /[\p{Cf}\u034f\u115f\u1160\u3164\uffa0\ufe00-\ufe0f\u{e0100}-\u{e01ef}]/gu;

/** `<U+202E>` for a character that would reorder or hide text, so a reviewer sees it is there. */
const visible = (char: string) => `<U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}>`;

/**
 * Text that came from a server or a config file, made safe for a terminal or
 * a CI log: escape sequences and control characters removed, characters that
 * reorder or hide text shown as `<U+XXXX>`, each line cut with `clip`.
 * Newlines stay, so `was:` and `now:` keep their lines.
 */
export function sanitizeText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(ANSI, "")
    .replace(CONTROL, "")
    .replace(INVISIBLE, visible)
    .split("\n")
    .map((line) => clip(line))
    .join("\n");
}

/**
 * Wraps a report for the CI log. On GitHub Actions a line that starts with
 * `::` is a workflow command, and a tool description is attacker-controlled
 * text: between `::stop-commands::<token>` and `::<token>::` the runner
 * runs none. The token is random, so the text cannot end the block itself.
 */
export function guardForCi(report: string, env: NodeJS.ProcessEnv = process.env): string {
  if (env["GITHUB_ACTIONS"] !== "true") return report;
  const token = randomBytes(16).toString("hex");
  const body = report.endsWith("\n") ? report : `${report}\n`;
  return `::stop-commands::${token}\n${body}::${token}::\n`;
}

/** A character as JSON `\uXXXX` escapes, one per UTF-16 unit. */
const jsonEscape = (char: string) => [...Array(char.length).keys()].map((index) => `\\u${char.charCodeAt(index).toString(16).padStart(4, "0")}`).join("");

/**
 * JSON for stdout. `::` never occurs in JSON syntax, only inside strings,
 * where `:\u003a` is the same value: no line of the output can read as a
 * workflow command, whatever a server wrote. Characters that reorder or hide
 * text are escaped the same way, so the value is unchanged and a reader sees them.
 */
export function jsonForLog(value: unknown): string {
  return JSON.stringify(value, null, 2).replace(/::/g, ":\\u003a").replace(INVISIBLE, jsonEscape);
}

const pad = (text: string, width: number) => text.padEnd(width);

/** `npm:name@1.2.3`, `pypi:name==1.2.3`, `oci:image@sha256:…`, `local`, `http`. */
function versioned(artifact: string, version: string): string {
  if (!version) return artifact;
  return `${artifact}${artifact.startsWith("pypi:") ? "==" : "@"}${version}`;
}

function toolCount(entry: LockedServer): string {
  return `tools ${Object.keys(entry.tools ?? {}).length}`;
}

/** The summary `guardbee lock` prints after it built a lock. */
export function formatLockSummary(result: BuildLockResult, written: { dryRun?: boolean; lockFile: string }): string {
  const current = result.changes.filter((change) => change.state !== "removed");
  const lines = [`guardbee lock: ${current.length} server${current.length === 1 ? "" : "s"} from ${result.files} config file${result.files === 1 ? "" : "s"}`, ""];
  const width = Math.max(0, ...result.changes.map((change) => change.id.length)) + 2;
  for (const change of result.changes) {
    const id = sanitizeText(change.id);
    if (change.state === "removed") {
      lines.push(`  ${pad(id, width)}removed`);
      continue;
    }
    const entry = change.entry!;
    const parts: string[] = [];
    if (entry.transport === "http") parts.push("http");
    else {
      const label = artifactLabel(entry.artifact);
      const before = change.previous && artifactLabel(change.previous.artifact) === label ? artifactVersion(change.previous.artifact) : "";
      const now = artifactVersion(entry.artifact);
      parts.push([label, before && before !== now ? `${before} -> ${now}` : now].filter(Boolean).join(" "));
      if (entry.provenance) parts.push(entry.provenance.status);
    }
    if (entry.live.status === "listed") parts.push(`${toolCount(entry)}${change.toolsChanged > 0 ? ` (${change.toolsChanged} changed)` : ""}`);
    else parts.push(`live skipped: ${sanitizeText(change.liveDetail ?? entry.live.reason)}`);
    if (change.state === "new") parts.push("(new)");
    lines.push(`  ${pad(id, width)}${parts.join("  ")}`);
  }
  if (result.notices.length > 0) lines.push("", ...result.notices.map((notice) => `Warning: ${sanitizeText(notice)}`));
  if (result.warnings.length > 0) lines.push("", "Locked without their listing:", ...result.warnings.map((warning) => `  ${sanitizeText(warning)}`));
  lines.push("");
  if (written.dryRun) lines.push(`Dry run: ${written.lockFile} was not written.`);
  else if (result.unchanged) lines.push(`${written.lockFile} is up to date.`);
  else lines.push(`Wrote ${written.lockFile}. Review the diff before you commit it.`);
  return `${lines.join("\n")}\n`;
}

/** The problems that stopped `guardbee lock` or `lock verify`, for stderr. */
export function formatLockProblems(command: string, message: string, problems: readonly string[]): string {
  return `${[`${command}: ${sanitizeText(message)}`, ...problems.map((problem) => `  ${sanitizeText(problem).split("\n").join("\n    ")}`)].join("\n")}\n`;
}

function serverState(server: VerifiedServer, findings: LockFinding[], failOn: FailOn): "ok" | "FAIL" | "warn" {
  if (findings.some((finding) => reachesThreshold(finding, failOn))) return "FAIL";
  return findings.length > 0 || server.registry === "error" ? "warn" : "ok";
}

function serverDetails(server: VerifiedServer): string {
  const parts = [versioned(server.artifact, server.version)];
  if (server.provenance) parts.push(server.provenance);
  if (server.tools) parts.push(server.tools.unchanged === undefined ? `tools ${server.tools.locked}` : `tools ${server.tools.unchanged}/${server.tools.locked}`);
  const unchecked = [...(server.registry === "not checked" && server.artifact !== "local" && server.artifact !== "http" && server.artifact ? ["registry"] : []), ...(server.live === "not checked" ? ["live"] : [])];
  if (unchecked.length > 0) parts.push(`${unchecked.join(", ")} not checked`);
  if (server.live === "skipped") parts.push("live skipped");
  return parts.filter(Boolean).join("  ");
}

/** The text report of `guardbee lock verify`. */
export function formatVerifyText(result: VerifyLockResult, failOn: FailOn): string {
  const lines = [`guardbee lock verify: ${result.lockFile}, ${result.files} config file${result.files === 1 ? "" : "s"}, ${result.servers.length} server${result.servers.length === 1 ? "" : "s"}`, ""];
  const width = Math.max(0, ...result.servers.map((server) => server.id.length)) + 2;
  let failed = 0;
  let warned = 0;
  for (const server of result.servers) {
    const findings = result.findings.filter((finding) => finding.server === server.id);
    const state = serverState(server, findings, failOn);
    if (state === "FAIL") failed++;
    if (state === "warn") warned++;
    lines.push(`  ${pad(state, 6)}${pad(sanitizeText(server.id), width)}${serverDetails(server)}`);
    for (const finding of findings) {
      const [first, ...more] = sanitizeText(finding.message).split("\n");
      lines.push(`        ${finding.rule}: ${first}`, ...more.map((line) => `        ${line}`));
    }
    // Under require the reason is already in a lock/live-refused finding
    if (server.liveSkipped !== undefined && !findings.some((finding) => finding.rule === "lock/live-refused")) lines.push(`        live skipped: ${sanitizeText(server.liveSkipped)}`);
  }
  if (result.notices.length > 0) lines.push("", ...result.notices.map((notice) => `Note: ${sanitizeText(notice)}`));
  if (result.errors.length > 0) {
    lines.push("", "Could not check:", ...result.errors.map((error) => `  ${sanitizeText(error)}`));
  }
  lines.push("");
  const total = result.servers.length;
  if (result.errors.length > 0) lines.push(`${result.errors.length} check${result.errors.length === 1 ? "" : "s"} could not run; the result is incomplete.`);
  else if (failed > 0) lines.push(`${failed} of ${total} server${total === 1 ? "" : "s"} failed (fail-on: ${failOn}).`);
  else if (warned > 0) lines.push(`No server failed; ${warned} of ${total} with findings below the threshold (fail-on: ${failOn}).`);
  else lines.push(`${total} server${total === 1 ? " matches" : "s match"} the lock (fail-on: ${failOn}).`);
  return `${lines.join("\n")}\n`;
}

/** The JSON report of `guardbee lock verify`. */
export function verifyJson(result: VerifyLockResult, failOn: FailOn): object {
  return {
    lockFile: result.lockFile,
    configFiles: result.files,
    failOn,
    exitCode: verifyExitCode(result, failOn),
    servers: result.servers,
    findings: result.findings,
    notices: result.notices,
    errors: result.errors,
  };
}

/** 1-based line and column of the first `needle` found in a file; 1:1 when none is. */
function locate(root: string, file: string, needles: string[]): { line: number; column: number } {
  const path = resolve(root, file);
  if (!existsSync(path)) return { line: 1, column: 1 };
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return { line: 1, column: 1 };
  }
  for (const needle of needles) {
    const index = text.indexOf(needle);
    if (index === -1) continue;
    const before = text.slice(0, index);
    return { line: before.split("\n").length, column: index - before.lastIndexOf("\n") };
  }
  return { line: 1, column: 1 };
}

/**
 * SARIF 2.1.0 of `lock verify`, through the config auditor's `buildSarif`.
 * `ruleId` is the lock rule, the location is the server's line in its config
 * file, or the lock file for a stale entry, and `partialFingerprints` carries
 * the server id and the rule so code scanning follows a finding across runs.
 */
export function verifySarif(result: VerifyLockResult, root: string, toolVersion: string): object {
  const files = new Map(result.servers.map((server) => [server.id, server]));
  const findings: ConfigFinding[] = result.findings.map((finding) => {
    const server = files.get(finding.server);
    const file = server?.file ?? result.lockFile;
    const needles = server?.file ? [`"${server.name}"`, `${server.name}:`, `.${server.name}]`] : [JSON.stringify(finding.server)];
    const { line, column } = locate(root, file, needles);
    return {
      patternId: finding.rule,
      patternName: LOCK_RULES[finding.rule].title,
      category: "lockfile",
      severity: finding.severity,
      owasp: finding.owasp,
      recommendation: `${finding.server}: ${sanitizeText(finding.message)}`,
      server: finding.server,
      file,
      line,
      column,
      match: finding.definition ?? finding.server,
    };
  });
  const sarif = buildSarif(toolVersion, findings) as { runs: Array<{ tool: { driver: { rules: Array<{ id: string; fullDescription: { text: string } }> } }; results: Array<Record<string, unknown>> }> };
  const run = sarif.runs[0]!;
  // The rule text is the rule's, not the first finding's
  for (const rule of run.tool.driver.rules) rule.fullDescription = { text: LOCK_RULES[rule.id as keyof typeof LOCK_RULES].description };
  run.results.forEach((sarifResult, index) => {
    const finding = result.findings[index]!;
    sarifResult["message"] = { text: findings[index]!.recommendation };
    sarifResult["partialFingerprints"] = { "guardbeeLock/v1": `${finding.server}|${finding.rule}${finding.definition !== undefined ? `|${finding.definition}` : ""}` };
  });
  return sarif;
}
