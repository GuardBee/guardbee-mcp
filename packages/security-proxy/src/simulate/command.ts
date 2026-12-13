import fs from "fs";
import path from "path";
import { GROUP_SALT_ENV, groupSaltPath, legacyGroupSaltWarning, readSaltFile } from "../audit/simulation.js";
import { DEFAULT_FAIL_ON, parseFailOn, simulationFieldsNote, type ChangeKind } from "./diff.js";
import type { EngineOptions } from "./engine.js";
import { simulate } from "./index.js";
import { loadPolicyFile, PolicyFileError, type PolicyFile } from "./policy-file.js";
import { readAuditLog } from "./reader.js";
import { renderSimulation, sanitize, SIMULATION_FORMATS, type SimulationFormat } from "./render.js";

/**
 * `guardbee-proxy simulate`: replay an audit log under a candidate policy and
 * report what it would change. The exit code is the CI gate:
 *
 *   0  no change the gate fails on
 *   1  the gate failed
 *   2  an input error: a file that cannot be read, an invalid policy or flag,
 *      a broken hash chain with --require-chain
 *   3  exact coverage below --min-coverage, or calls whose decision paths were
 *      not all tried
 */

/** The exit codes as the help prints them. */
export const SIMULATE_EXIT_CODES = "Exit 0 gate passed, 1 gate failed, 2 input error, 3 coverage below --min-coverage or calls left undetermined";

export const SIMULATE_USAGE = `Usage: guardbee-proxy simulate <audit.jsonl> --policy <candidate.yaml>
    [--baseline <current.yaml> | --baseline recorded] [--config <file>]
    [--days <n> | --from <date> --to <date>] [--session <glob>] [--user <glob>] [--tool <glob>]
    [--fail-on <kinds, default ${DEFAULT_FAIL_ON.join(",")}>] [--strict] [--min-coverage <0..1>] [--require-chain]
    [--assume-approval approved|declined|unknown] [--group-salt-file <file>]
    [--format text|md|json] [--out <file>] [--examples <n>] [--show-mismatches] [--color | --no-color]
${SIMULATE_EXIT_CODES}`;

/** Exit code for an input error: distinct from 1, so CI does not read a typo as a failed gate. */
export const INPUT_ERROR = 2;

const VALUE_FLAGS = new Set([
  "--policy",
  "--baseline",
  "--config",
  "--days",
  "--from",
  "--to",
  "--session",
  "--user",
  "--tool",
  "--format",
  "--out",
  "--fail-on",
  "--min-coverage",
  "--assume-approval",
  "--examples",
  "--group-salt-file",
  "--now",
]);
const BOOLEAN_FLAGS = new Set(["--strict", "--show-mismatches", "--require-chain", "--color", "--no-color"]);

/** A mistake in what the command was given; printed with the usage hint, exit code 2. */
export class SimulateInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SimulateInputError";
  }
}

interface ParsedArgs {
  positional: string[];
  values: Map<string, string>;
  switches: Set<string>;
}

function parseArgs(args: string[]): ParsedArgs {
  const parsed: ParsedArgs = { positional: [], values: new Map(), switches: new Set() };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (!arg.startsWith("--") || arg === "--") {
      if (arg !== "--") parsed.positional.push(arg);
      continue;
    }
    const eq = arg.indexOf("=");
    const name = eq === -1 ? arg : arg.slice(0, eq);
    if (BOOLEAN_FLAGS.has(name)) {
      if (eq !== -1) throw new SimulateInputError(`${name} takes no value`);
      parsed.switches.add(name);
      continue;
    }
    if (!VALUE_FLAGS.has(name)) throw new SimulateInputError(`unknown flag ${sanitize(name)}`);
    const value = eq !== -1 ? arg.slice(eq + 1) : args[++i];
    if (value === undefined || value === "" || (eq === -1 && value.startsWith("--"))) throw new SimulateInputError(`${name} needs a value`);
    if (parsed.values.has(name)) throw new SimulateInputError(`${name} is given twice`);
    parsed.values.set(name, value);
  }
  return parsed;
}

function parseDate(value: string, name: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new SimulateInputError(`${name}: not a date: ${sanitize(value)}; use e.g. 2026-10-01 or 2026-10-01T00:00:00Z`);
  return date;
}

function parseNumber(value: string, name: string, check: (n: number) => boolean, expected: string): number {
  const n = Number(value);
  if (value.trim() === "" || !Number.isFinite(n) || !check(n)) throw new SimulateInputError(`${name} takes ${expected}, not ${sanitize(value)}`);
  return n;
}

function loadPolicy(file: string, role: "candidate" | "baseline"): PolicyFile {
  try {
    return loadPolicyFile(file);
  } catch (err) {
    if (err instanceof PolicyFileError) throw new SimulateInputError(`${role} policy: ${err.message}`);
    throw err;
  }
}

/** --baseline, then --config, then GUARDBEE_PROXY_CONFIG, then ./guardbee-proxy.yaml or .yml: where the gateway reads its config. */
function baselineFile(parsed: ParsedArgs, env: NodeJS.ProcessEnv, cwd: string): string | "recorded" {
  const given = parsed.values.get("--baseline") ?? parsed.values.get("--config") ?? env["GUARDBEE_PROXY_CONFIG"];
  if (given !== undefined) return given === "recorded" ? "recorded" : path.resolve(cwd, given);
  for (const name of ["guardbee-proxy.yaml", "guardbee-proxy.yml"]) {
    const candidate = path.join(cwd, name);
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new SimulateInputError(
    "no baseline policy: pass --baseline <the policy in force>, --config, or GUARDBEE_PROXY_CONFIG; or --baseline recorded to compare with the decisions in the log",
  );
}

/**
 * --group-salt-file, then GUARDBEE_AUDIT_GROUP_SALT, then the salt the
 * gateway keeps for the log in its state directory, found by the log's
 * absolute path. A salt file is read as the gateway reads it: a regular
 * file of this user with mode 0600, never a symlink or a FIFO. A file given
 * with the flag that is not one is an input error; the one in the state
 * directory is then left out with a warning. A salt file next to the log
 * is never read: a warning says so.
 */
function groupSalt(parsed: ParsedArgs, io: CommandIo, auditFile: string): string | undefined {
  const file = parsed.values.get("--group-salt-file");
  if (file !== undefined) {
    const read = readSaltFile(path.resolve(io.cwd, file));
    if ("problem" in read) throw new SimulateInputError(`--group-salt-file: ${sanitize(file)} ${read.problem}${read.code === "ENOENT" ? "" : "; it must be a regular file owned by this user with mode 0600"}`);
    return read.salt;
  }
  if (io.env[GROUP_SALT_ENV]) return io.env[GROUP_SALT_ENV];
  const kept = groupSaltPath(auditFile, io.env);
  const legacy = legacyGroupSaltWarning(auditFile, kept);
  if (legacy) io.stderr(`[guardbee-proxy] simulate: warning: ${sanitize(legacy, 600)}\n`);
  const read = readSaltFile(kept);
  if ("salt" in read) return read.salt;
  if (read.code !== "ENOENT") io.stderr(`[guardbee-proxy] simulate: warning: ${sanitize(kept, 200)} ${read.problem}, so it is not used; group and topic conditions stay possible\n`);
  return undefined;
}

function formatOf(parsed: ParsedArgs): SimulationFormat {
  const given = parsed.values.get("--format");
  if (given !== undefined) {
    if (!(SIMULATION_FORMATS as readonly string[]).includes(given)) throw new SimulateInputError(`--format is ${SIMULATION_FORMATS.join(", ")}, not ${sanitize(given)}`);
    return given as SimulationFormat;
  }
  const out = parsed.values.get("--out") ?? "";
  return /\.md$/i.test(out) ? "md" : /\.json$/i.test(out) ? "json" : "text";
}

/** Colors only for a terminal: --color forces them, --no-color, NO_COLOR or a file turns them off, FORCE_COLOR turns them on in CI logs. */
function useColor(parsed: ParsedArgs, env: NodeJS.ProcessEnv, isTTY: boolean): boolean {
  if (parsed.switches.has("--no-color") || parsed.values.has("--out")) return false;
  if (parsed.switches.has("--color")) return true;
  if (env["NO_COLOR"]) return false;
  if (env["FORCE_COLOR"] !== undefined && env["FORCE_COLOR"] !== "0" && env["FORCE_COLOR"] !== "false") return true;
  return isTTY;
}

export interface CommandIo {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  env: NodeJS.ProcessEnv;
  /** Whether stdout is a terminal. */
  isTTY: boolean;
  cwd: string;
}

const processIo = (): CommandIo => ({
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
  env: process.env,
  isTTY: process.stdout.isTTY === true,
  cwd: process.cwd(),
});

/**
 * Run `guardbee-proxy simulate` with its arguments and return the exit code.
 * Input errors are printed and return 2 instead of throwing, so the generic
 * fatal-error path, which exits 1, never sees them.
 */
export async function simulateCommand(args: string[], io: CommandIo = processIo()): Promise<number> {
  try {
    return await run(args, io);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    io.stderr(`[guardbee-proxy] simulate: ${message}\n`);
    if (err instanceof SimulateInputError) io.stderr(`${SIMULATE_USAGE}\n`);
    return INPUT_ERROR;
  }
}

async function run(args: string[], io: CommandIo): Promise<number> {
  const parsed = parseArgs(args);
  if (parsed.positional.length === 0) throw new SimulateInputError("missing the audit log to replay");
  if (parsed.positional.length > 1) throw new SimulateInputError(`one audit log at a time, got ${parsed.positional.length}: ${parsed.positional.map((arg) => sanitize(arg)).join(", ")}`);
  const auditFile = path.resolve(io.cwd, parsed.positional[0]!);
  const candidateFile = parsed.values.get("--policy");
  if (candidateFile === undefined) throw new SimulateInputError("missing --policy <candidate>: the policy to try");

  const format = formatOf(parsed);
  const failOn: ChangeKind[] | undefined = parsed.values.has("--fail-on") ? wrapped(() => parseFailOn(parsed.values.get("--fail-on")!)) : undefined;
  const minCoverage = parsed.values.has("--min-coverage") ? parseNumber(parsed.values.get("--min-coverage")!, "--min-coverage", (n) => n >= 0 && n <= 1, "a ratio from 0 to 1") : undefined;
  const examples = parsed.values.has("--examples") ? parseNumber(parsed.values.get("--examples")!, "--examples", (n) => Number.isInteger(n) && n >= 0 && n <= 100, "a whole number from 0 to 100") : undefined;
  const assume = parsed.values.get("--assume-approval");
  if (assume !== undefined && !["approved", "declined", "unknown"].includes(assume)) throw new SimulateInputError(`--assume-approval is approved, declined or unknown, not ${sanitize(assume)}`);
  if (parsed.values.has("--days") && (parsed.values.has("--from") || parsed.values.has("--to"))) throw new SimulateInputError("--days or --from/--to, not both");

  const now = parsed.values.has("--now") ? parseDate(parsed.values.get("--now")!, "--now") : new Date();
  let from: Date | undefined;
  let to: Date | undefined;
  if (parsed.values.has("--days")) {
    const days = parseNumber(parsed.values.get("--days")!, "--days", (n) => n > 0, "a positive number of days");
    to = now;
    from = new Date(now.getTime() - days * 86_400_000);
  }
  if (parsed.values.has("--from")) from = parseDate(parsed.values.get("--from")!, "--from");
  if (parsed.values.has("--to")) to = parseDate(parsed.values.get("--to")!, "--to");
  if (from && to && from.getTime() >= to.getTime()) throw new SimulateInputError("--from must be before --to");

  let stat: fs.Stats;
  try {
    stat = fs.statSync(auditFile);
  } catch {
    throw new SimulateInputError(`audit log not found: ${sanitize(auditFile, 200)}`);
  }
  if (!stat.isFile()) throw new SimulateInputError(`not a file: ${sanitize(auditFile, 200)}`);

  const candidate = loadPolicy(path.resolve(io.cwd, candidateFile), "candidate");
  const baselineSource = baselineFile(parsed, io.env, io.cwd);
  const baseline = baselineSource === "recorded" ? "recorded" : loadPolicy(baselineSource, "baseline");
  for (const [role, policy] of [["baseline", baseline], ["candidate", candidate]] as const) {
    if (policy !== "recorded" && policy.source === "dashboard") {
      io.stderr(`[guardbee-proxy] simulate: warning: the ${role} ${sanitize(policy.file)} takes its policy from the dashboard; its rules are only the fallback. Pass the dashboard's policy JSON instead${role === "baseline" ? ", or --baseline recorded" : ""}.\n`);
    }
  }

  const log = await readAuditLog(auditFile, { ...(from ? { from } : {}), ...(to ? { to } : {}) });
  if (parsed.switches.has("--require-chain") && log.chain.status !== "intact") {
    throw new SimulateInputError(log.chain.status === "absent" ? "--require-chain: the log has no hash chain" : `--require-chain: the hash chain is broken at line ${log.chain.line}: ${log.chain.reason}`);
  }
  if (log.chain.status === "broken") io.stderr(`[guardbee-proxy] simulate: warning: the audit log's hash chain is broken at line ${log.chain.line}: ${sanitize(log.chain.reason, 200)}\n`);
  const fields = simulationFieldsNote(log);
  if (fields) io.stderr(`[guardbee-proxy] simulate: warning: ${fields.replace(/^log: /, "")}\n`);

  const salt = groupSalt(parsed, io, auditFile);
  const filter = Object.fromEntries((["session", "user", "tool"] as const).flatMap((key) => (parsed.values.has(`--${key}`) ? [[key, parsed.values.get(`--${key}`)!]] : [])));
  const options: EngineOptions & Parameters<typeof simulate>[0]["options"] = {
    now,
    file: path.basename(auditFile),
    strict: parsed.switches.has("--strict"),
    ...(failOn ? { failOn } : {}),
    ...(minCoverage !== undefined ? { minCoverage } : {}),
    ...(examples !== undefined ? { examples } : {}),
    ...(assume ? { assumeApproval: assume as NonNullable<EngineOptions["assumeApproval"]> } : {}),
    ...(salt ? { groupSalt: salt } : {}),
    ...(Object.keys(filter).length > 0 ? { filter } : {}),
  };
  const report = await simulate({ log, baseline, candidate, options });

  const output = renderSimulation(report, format, { color: format === "text" && useColor(parsed, io.env, io.isTTY), showMismatches: parsed.switches.has("--show-mismatches") });
  const out = parsed.values.get("--out");
  if (out === undefined) {
    io.stdout(output);
  } else {
    try {
      fs.writeFileSync(path.resolve(io.cwd, out), output);
    } catch (err) {
      throw new SimulateInputError(`--out: cannot write ${sanitize(out, 200)}: ${(err as NodeJS.ErrnoException).code ?? String(err)}`);
    }
    const calls = report.changes.reduce((sum, group) => sum + group.calls, 0);
    const gate = report.gate.failed
      ? "gate FAILED"
      : report.gate.belowCoverage
        ? "coverage below --min-coverage"
        : report.gate.undetermined > 0
          ? `${report.gate.undetermined} undetermined ${report.gate.undetermined === 1 ? "call" : "calls"}`
          : "gate passed";
    const groups = report.changes.length;
    io.stdout(`Wrote ${sanitize(out, 200)}: ${groups} ${groups === 1 ? "change" : "changes"} over ${calls} ${calls === 1 ? "call" : "calls"}, ${gate}\n`);
  }
  return report.gate.exitCode;
}

/** Run a parser that throws plain errors, as input errors. */
function wrapped<T>(parse: () => T): T {
  try {
    return parse();
  } catch (err) {
    throw new SimulateInputError(err instanceof Error ? err.message : String(err));
  }
}
