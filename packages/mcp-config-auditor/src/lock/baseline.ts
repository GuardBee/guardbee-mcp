import { execFileSync } from "child_process";
import { existsSync, readFileSync, realpathSync } from "fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "path";
import { canonicalJson, parseLockFile, toPosixPath, type LockFile, type LockedServer } from "@guardbee/guard-core";
import { LockCommandError, type ProjectPaths } from "./build.js";

/** Where `lock verify` reads the lock it trusts for the live listing, when it is not the checkout's own. */
export interface BaselineOptions {
  /** A lock file from a trusted revision, such as the base branch; resolved from the working directory. */
  baseLock?: string;
  /** A git revision whose lock file is trusted, such as `origin/main`; read with git from the project's repository. */
  baseRef?: string;
}

/**
 * The trusted lock the live listing is held to. `none`: the run is not a
 * pull request and no base was given, so the checkout's lock is trusted.
 * `trusted`: a server is started only when its entry is the same there;
 * `lock` is undefined when that revision has no lock file. `unknown`: the
 * run is a pull request and no trusted lock could be read, so nothing is
 * started.
 */
export type Baseline =
  | { kind: "none" }
  | { kind: "trusted"; label: string; lock: LockFile | undefined }
  | { kind: "unknown"; context: string; reason: string };

/** Runs git with `args` in `cwd` and returns its stdout; throws with git's message when it fails. Tests pass their own. */
export type GitRunner = (cwd: string, args: readonly string[]) => string;

const runGit: GitRunner = (cwd, args) =>
  execFileSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
    // No prompt for credentials, no index lock taken, and messages in English so they can be shown as they are
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_OPTIONAL_LOCKS: "0", LC_ALL: "C" },
  });

const set = (value: string | undefined) => value !== undefined && value !== "" && value !== "false";

/** Variables that mark a pull request or merge request run when they are set to anything but `false`. */
const PULL_REQUEST_IDS = ["GITHUB_BASE_REF", "CI_MERGE_REQUEST_IID", "CI_EXTERNAL_PULL_REQUEST_IID", "SYSTEM_PULLREQUEST_PULLREQUESTID", "BITBUCKET_PR_ID", "CIRCLE_PULL_REQUEST", "BUILDKITE_PULL_REQUEST", "TRAVIS_PULL_REQUEST", "CHANGE_ID"] as const;

/** Every variable `pullRequestContext` reads. A test that runs the CLI as a process clears them, so it runs the same inside a pull request build. */
export const PULL_REQUEST_VARIABLES: readonly string[] = ["GITHUB_EVENT_NAME", "CI_PIPELINE_SOURCE", "BUILD_REASON", ...PULL_REQUEST_IDS];

/**
 * The CI variable that says this run builds a pull request or a merge
 * request, as `NAME=value`; undefined for any other run. In such a run the
 * checkout, its configuration and its lock file are written by the author of
 * the change, so they cannot decide what is started.
 */
export function pullRequestContext(env: NodeJS.ProcessEnv): string | undefined {
  const event = env["GITHUB_EVENT_NAME"];
  if (event !== undefined && (event.startsWith("pull_request") || event === "merge_group")) return `GITHUB_EVENT_NAME=${event}`;
  const source = env["CI_PIPELINE_SOURCE"];
  if (source === "merge_request_event" || source === "external_pull_request_event") return `CI_PIPELINE_SOURCE=${source}`;
  if (env["BUILD_REASON"] === "PullRequest") return "BUILD_REASON=PullRequest";
  for (const name of PULL_REQUEST_IDS) {
    if (set(env[name])) return `${name}=${env[name]}`;
  }
  return undefined;
}

/**
 * The base revision a pull request run names, as a git revision and a label:
 * GitLab's merge base commit, else the target branch as fetched from
 * `origin`, the same for GitHub's base branch. Undefined when the CI names none.
 */
export function pullRequestBase(env: NodeJS.ProcessEnv): { ref: string; label: string } | undefined {
  const sha = env["CI_MERGE_REQUEST_DIFF_BASE_SHA"] || env["CI_EXTERNAL_PULL_REQUEST_TARGET_BRANCH_SHA"];
  if (sha) return { ref: sha, label: sha.slice(0, 12) };
  const branch = env["GITHUB_BASE_REF"] || env["CI_MERGE_REQUEST_TARGET_BRANCH_NAME"] || env["CI_EXTERNAL_PULL_REQUEST_TARGET_BRANCH_NAME"];
  if (branch) return { ref: `refs/remotes/origin/${branch}`, label: `origin/${branch}` };
  return undefined;
}

/** The first line of a git error, without the command line Node.js puts before it. */
function gitMessage(err: unknown): string {
  const stderr = (err as { stderr?: unknown }).stderr;
  const text = typeof stderr === "string" && stderr.trim() ? stderr : err instanceof Error ? err.message : String(err);
  return text.trim().split("\n")[0]!.replace(/^(?:fatal|error): /, "").slice(0, 200);
}

/** A path with every directory that exists resolved, so it compares with git's top level through a symbolic link. */
function realPath(path: string): string {
  if (existsSync(path)) return realpathSync(path);
  return join(realPath(dirname(path)), basename(path));
}

/**
 * The lock file at `ref`, read with git from the repository that holds the
 * project: the same path as `lockPath`, relative to the top level. Undefined
 * when the revision has no such file. Throws when the revision is not in the
 * local repository, as in a shallow clone that did not fetch it, or when the
 * file there is not a lock this code reads.
 */
export function readLockAtRef(root: string, lockPath: string, ref: string, git: GitRunner = runGit): LockFile | undefined {
  // A revision that starts with "-" would be read as an option; a colon would name a path of another revision
  if (ref.startsWith("-") || /[\s:\u0000-\u001f\u007f]/.test(ref)) throw new Error(`${JSON.stringify(ref)} is not a git revision this command reads`);
  let top: string;
  try {
    top = git(root, ["rev-parse", "--show-toplevel"]).trim();
  } catch (err) {
    throw new Error(`${root} is not in a git repository: ${gitMessage(err)}`);
  }
  let commit: string;
  try {
    commit = git(root, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]).trim();
  } catch {
    throw new Error(`${ref} is not in the local repository; fetch it first, a shallow clone has only the commit it checked out`);
  }
  const path = toPosixPath(relative(realPath(top), realPath(lockPath)));
  if (path === "" || path.startsWith("../") || isAbsolute(path)) throw new Error(`${lockPath} is not inside the repository at ${top}`);
  try {
    git(top, ["cat-file", "-e", `${commit}:${path}`]);
  } catch {
    return undefined;
  }
  let text: string;
  try {
    text = git(top, ["cat-file", "blob", `${commit}:${path}`]);
  } catch (err) {
    throw new Error(`cannot read ${path} at ${ref}: ${gitMessage(err)}`);
  }
  return parseLockFile(text, { file: `${basename(path)} at ${ref}` });
}

/**
 * The trusted lock for this run. `--base-lock` or `--base-ref` when given:
 * one that cannot be read is an error, exit code 2. Otherwise, in a pull
 * request run, the lock at the base revision the CI names, when the local
 * repository has it; when it does not, the baseline is `unknown`.
 */
export function resolveBaseline(paths: ProjectPaths, options: BaselineOptions, env: NodeJS.ProcessEnv, git: GitRunner = runGit): Baseline {
  if (options.baseLock !== undefined && options.baseRef !== undefined) throw new LockCommandError("--base-lock and --base-ref cannot be combined", 2);
  if (options.baseLock !== undefined) {
    const path = resolve(options.baseLock);
    if (!existsSync(path)) throw new LockCommandError(`${options.baseLock} not found: --base-lock needs the lock file of the base revision`, 2);
    if (existsSync(paths.lockPath) && realpathSync(path) === realpathSync(paths.lockPath)) {
      throw new LockCommandError(`--base-lock names the lock file that is verified; pass the lock file of the base revision`, 2);
    }
    try {
      return { kind: "trusted", label: options.baseLock, lock: parseLockFile(readFileSync(path, "utf8"), { file: basename(path) }) };
    } catch (err) {
      throw new LockCommandError(err instanceof Error ? err.message : String(err), 2);
    }
  }
  if (options.baseRef !== undefined) {
    try {
      return { kind: "trusted", label: options.baseRef, lock: readLockAtRef(paths.root, paths.lockPath, options.baseRef, git) };
    } catch (err) {
      throw new LockCommandError(`--base-ref: ${err instanceof Error ? err.message : String(err)}`, 2);
    }
  }
  const context = pullRequestContext(env);
  if (context === undefined) return { kind: "none" };
  const base = pullRequestBase(env);
  if (!base) return { kind: "unknown", context, reason: "the CI names no base revision" };
  try {
    return { kind: "trusted", label: base.label, lock: readLockAtRef(paths.root, paths.lockPath, base.ref, git) };
  } catch (err) {
    return { kind: "unknown", context, reason: err instanceof Error ? err.message : String(err) };
  }
}

/** The parts of a lock entry that decide what is started for a live listing: transport, configuration digest and artifact. */
const launchIdentity = (entry: LockedServer) => canonicalJson({ transport: entry.transport, digest: entry.config.digest, artifact: entry.artifact ?? null });

/**
 * Why a server whose entry passed the checks against the checkout's lock is
 * still not started under `baseline`; undefined when it may start. Under a
 * trusted lock it must have an entry there that starts the same thing, and
 * it must not be a local command, whose files the lock does not pin and the
 * change may have rewritten. Under an unknown baseline nothing starts.
 */
export function baselineRefusal(baseline: Baseline, id: string, locked: LockedServer): string | undefined {
  if (baseline.kind === "none") return undefined;
  if (baseline.kind === "unknown") return "this run builds a pull request and no trusted lock was found to compare with";
  if (!baseline.lock) return `the lock file does not exist at ${baseline.label}, so the server is new`;
  const trusted = Object.prototype.hasOwnProperty.call(baseline.lock.servers, id) ? baseline.lock.servers[id] : undefined;
  if (!trusted) return `it has no entry in the lock at ${baseline.label}, so the server is new`;
  if (launchIdentity(trusted) !== launchIdentity(locked)) return `its entry differs from the lock at ${baseline.label}, so what it starts comes from this change`;
  if (locked.transport === "stdio" && (!locked.artifact || locked.artifact.ecosystem === "local")) {
    return "it runs a local command, and the lock does not pin the files it runs, which the change may have rewritten";
  }
  return undefined;
}
