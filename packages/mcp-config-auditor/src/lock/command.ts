import { writeFileSync } from "fs";
import { relative, resolve } from "path";
import { MissingOptionalError } from "./optional.js";
import { buildLock, LockCommandError, writeLockFile, type BuildLockOptions, type LockLiveMode } from "./build.js";
import { FAIL_ON, formatLockProblems, formatLockSummary, formatVerifyText, guardForCi, jsonForLog, verifyExitCode, verifyJson, verifySarif, type FailOn } from "./output.js";
import { verifyLock, type VerifyLiveMode, type VerifyLockOptions } from "./verify.js";

/** Where the commands write. The CLI passes the process streams; tests collect the text. */
export interface CommandIo {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  env?: NodeJS.ProcessEnv;
  /** Package version, for SARIF. */
  version?: string;
  /** Registry and listing overrides, for tests. The live mode comes from the arguments. */
  overrides?: Partial<Omit<BuildLockOptions, "live">> & Partial<Omit<VerifyLockOptions, "live">>;
}

export const LOCK_USAGE = `Usage:
  guardbee lock [--root=<dir>] [--config=<file>]... [--lock=<file>]
                [--server=<id>]... [--live=auto|on|off] [--strict-live] [--resources]
                [--require-provenance] [--registry=<url>] [--pypi-index=<url>]
                [--timeout=<ms>] [--dry-run]

  guardbee lock verify [--root=<dir>] [--config=<file>]... [--lock=<file>]
                       [--live=auto|require|off] [--offline]
                       [--base-ref=<ref> | --base-lock=<file>]
                       [--format=text|json|sarif] [--sarif-out=<file>]
                       [--fail-on=critical|high|medium|low|any|none]
                       [--registry=<url>] [--pypi-index=<url>] [--timeout=<ms>]

lock resolves every MCP server the project configures to an exact artifact,
records its integrity, provenance and, when it can start the server, its
tool, prompt and resource template definitions in guardbee-lock.json.
lock verify checks the configuration against that file without an MCP client.

The trusted lock is the lock file whose entries decide which servers lock
verify starts. It is the file --base-lock names, a path taken relative to
the working directory, or guardbee-lock.json at the git revision --base-ref
names, such as origin/main. Without either option, in a pull request run it
is the lock at the base revision the CI names: on GitLab the merge base
commit in CI_MERGE_REQUEST_DIFF_BASE_SHA when it is set, else the target
branch as fetched to origin/<branch>, which is also what GitHub Actions
uses. In any other run it is the checkout's own lock.

lock verify starts a locked server to compare its definitions only when its
entry matches the trusted lock. Under a base lock, given or found in a pull
request run, a server is also not started when it is a local command or
reads a file of the checkout that its configuration names. A pull request
run with no trusted lock starts no server. --live=auto notes a server that
was not started, --live=require fails it. Use --live=off on pull requests and
--live=auto on the default branch or on a schedule.
Signature checks need Node.js 20.17 or 22.9 and later and the optional
@sigstore packages; without them a package with an attestation cannot be
checked and the command exits 2. Live listing needs the optional
@guardbee/mcp-rug-pull-detector package, or --live=off.

Exit codes: 0 ok, 1 a server could not be locked or verify found drift at
--fail-on, default high; 2 a usage error, an unreadable file or lock, a
missing optional package, a signature check that could not run, or, for lock
verify, a registry that could not be reached or a --base-ref or --base-lock
that cannot be read.
`;

class UsageError extends Error {}

interface Flags {
  values: Map<string, string[]>;
  switches: Set<string>;
}

function parseFlags(args: string[], valued: readonly string[], switches: readonly string[]): Flags {
  const flags: Flags = { values: new Map(), switches: new Set() };
  for (const arg of args) {
    const match = /^--([a-z-]+)(?:=(.*))?$/s.exec(arg);
    if (!match) throw new UsageError(`Unexpected argument: ${arg}`);
    const [, name, value] = match as unknown as [string, string, string | undefined];
    if (value === undefined) {
      if (!switches.includes(name)) throw new UsageError(valued.includes(name) ? `--${name} needs a value: --${name}=<value>` : `Unknown option: --${name}`);
      flags.switches.add(name);
    } else {
      if (!valued.includes(name)) throw new UsageError(switches.includes(name) ? `--${name} takes no value` : `Unknown option: --${name}`);
      if (value === "") throw new UsageError(`--${name} needs a value`);
      flags.values.set(name, [...(flags.values.get(name) ?? []), value]);
    }
  }
  return flags;
}

function single(flags: Flags, name: string): string | undefined {
  const values = flags.values.get(name);
  if (values && values.length > 1) throw new UsageError(`--${name} is given more than once`);
  return values?.[0];
}

function oneOf<T extends string>(flags: Flags, name: string, allowed: readonly T[]): T | undefined {
  const value = single(flags, name);
  if (value !== undefined && !allowed.includes(value as T)) throw new UsageError(`--${name} takes ${allowed.join(", ")} (got ${value})`);
  return value as T | undefined;
}

function milliseconds(flags: Flags): number | undefined {
  const value = single(flags, "timeout");
  if (value === undefined) return undefined;
  if (!/^\d+$/.test(value) || Number(value) <= 0) throw new UsageError(`--timeout takes a number of milliseconds (got ${value})`);
  return Number(value);
}

function common(flags: Flags) {
  const timeoutMs = milliseconds(flags);
  const configs = flags.values.get("config");
  return {
    ...(single(flags, "root") ? { root: single(flags, "root")! } : {}),
    ...(configs ? { configs } : {}),
    ...(single(flags, "lock") ? { lockFile: single(flags, "lock")! } : {}),
    ...(single(flags, "registry") ? { registry: single(flags, "registry")! } : {}),
    ...(single(flags, "pypi-index") ? { pypiIndex: single(flags, "pypi-index")! } : {}),
    ...(timeoutMs ? { timeoutMs, liveTimeoutMs: timeoutMs } : {}),
  };
}

const COMMON_VALUES = ["root", "config", "lock", "registry", "pypi-index", "timeout"] as const;

/** `guardbee lock`: resolves, lists, checks for secrets, then writes the lock at once. */
async function runLock(args: string[], io: CommandIo): Promise<number> {
  const flags = parseFlags(args, [...COMMON_VALUES, "server", "live"], ["strict-live", "resources", "require-provenance", "dry-run"]);
  let live = oneOf<LockLiveMode>(flags, "live", ["auto", "on", "off"]);
  if (flags.switches.has("strict-live")) {
    if (live === "off") throw new UsageError("--strict-live cannot be combined with --live=off");
    live = "on";
  }
  const servers = flags.values.get("server");
  const options: BuildLockOptions = {
    ...common(flags),
    ...(servers ? { servers } : {}),
    ...(live ? { live } : {}),
    ...(flags.switches.has("resources") ? { resources: true } : {}),
    ...(flags.switches.has("require-provenance") ? { requireProvenance: true } : {}),
    ...(io.env ? { env: io.env } : {}),
    ...io.overrides,
  };
  const result = await buildLock(options);
  const lockFile = relative(resolve(options.root ?? "."), result.lockPath) || result.lockPath;
  const dryRun = flags.switches.has("dry-run");
  if (dryRun) {
    // The lock holds what servers listed: printed, it must not run as a CI workflow command
    io.stdout(`${jsonForLog(JSON.parse(result.text))}\n`);
    io.stderr(guardForCi(formatLockSummary(result, { dryRun, lockFile }), io.env));
    return 0;
  }
  if (!result.unchanged) writeLockFile(result.lockPath, result.text);
  io.stdout(guardForCi(formatLockSummary(result, { lockFile }), io.env));
  return 0;
}

/** `guardbee lock verify`: the CI gate. */
async function runVerify(args: string[], io: CommandIo): Promise<number> {
  const flags = parseFlags(args, [...COMMON_VALUES, "live", "format", "sarif-out", "fail-on", "base-ref", "base-lock"], ["offline"]);
  // `on` reads as `require`, so one spelling works for both commands
  const liveFlag = oneOf<VerifyLiveMode | "on">(flags, "live", ["auto", "require", "off", "on"]);
  const format = oneOf(flags, "format", ["text", "json", "sarif"] as const) ?? "text";
  const failOn = oneOf<FailOn>(flags, "fail-on", FAIL_ON) ?? "high";
  const sarifOut = single(flags, "sarif-out");
  const offline = flags.switches.has("offline");
  if (offline && (liveFlag === "require" || liveFlag === "on")) throw new UsageError("--offline starts no server; it cannot be combined with --live=require");
  const baseRef = single(flags, "base-ref");
  const baseLock = single(flags, "base-lock");
  if (baseRef !== undefined && baseLock !== undefined) throw new UsageError("--base-ref and --base-lock cannot be combined: give one trusted lock");
  const options: VerifyLockOptions = {
    ...common(flags),
    ...(liveFlag ? { live: liveFlag === "on" ? "require" : liveFlag } : {}),
    ...(offline ? { offline: true } : {}),
    ...(baseRef !== undefined ? { baseRef } : {}),
    ...(baseLock !== undefined ? { baseLock } : {}),
    ...(io.env ? { env: io.env } : {}),
    ...io.overrides,
  };
  const result = await verifyLock(options);
  const root = resolve(options.root ?? ".");
  const sarif = () => verifySarif(result, root, io.version ?? "0.0.0");
  if (sarifOut) writeFileSync(resolve(sarifOut), `${JSON.stringify(sarif(), null, 2)}\n`);
  if (format === "json") io.stdout(`${jsonForLog(verifyJson(result, failOn))}\n`);
  else if (format === "sarif") io.stdout(`${jsonForLog(sarif())}\n`);
  else io.stdout(guardForCi(formatVerifyText(result, failOn), io.env));
  return verifyExitCode(result, failOn);
}

/**
 * Runs `lock` or `lock verify` with the arguments after `lock`, and returns
 * the exit code. Errors are written to `stderr`, never thrown.
 */
export async function runLockCommand(args: string[], io: CommandIo): Promise<number> {
  if (args[0] === "--help" || args[0] === "-h" || args[0] === "help") {
    io.stdout(LOCK_USAGE);
    return 0;
  }
  const verify = args[0] === "verify";
  try {
    return verify ? await runVerify(args.slice(1), io) : await runLock(args, io);
  } catch (err) {
    if (err instanceof UsageError) {
      io.stderr(`guardbee lock${verify ? " verify" : ""}: ${err.message}\nRun guardbee lock --help for usage.\n`);
      return 2;
    }
    if (err instanceof MissingOptionalError) {
      io.stderr(guardForCi(formatLockProblems(`guardbee lock${verify ? " verify" : ""}`, err.message, []), io.env));
      return 2;
    }
    if (err instanceof LockCommandError) {
      io.stderr(guardForCi(formatLockProblems(`guardbee lock${verify ? " verify" : ""}`, err.message, err.problems), io.env));
      return err.exitCode;
    }
    io.stderr(guardForCi(formatLockProblems(`guardbee lock${verify ? " verify" : ""}`, err instanceof Error ? err.message : String(err), []), io.env));
    return 2;
  }
}
