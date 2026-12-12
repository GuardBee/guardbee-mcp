import { execFileSync } from "child_process";
import { existsSync, readFileSync, realpathSync } from "fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "path";
import { canonicalJson, parseLaunch, parseLockFile, toPosixPath, type LockFile, type LockedServer } from "@guardbee/guard-core";
import { LockCommandError, type ProjectPaths } from "./build.js";
import { expand } from "./live.js";
import type { LaunchSpec } from "./sources.js";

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
 * project: the same path as `lockPath`, relative to the top level. Only the
 * directory of `lockPath` is resolved through symbolic links, so a lock file
 * that the change replaced with a link cannot choose which file of the base
 * revision is trusted. Undefined when the revision has no such file. Throws
 * when the revision is not in the local repository, as in a shallow clone
 * that did not fetch it, when the path there is a symbolic link or not a
 * file, or when the file there is not a lock this code reads.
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
  const path = toPosixPath(relative(realPath(top), join(realPath(dirname(resolve(lockPath))), basename(lockPath))));
  if (path === "" || path.startsWith("../") || isAbsolute(path)) throw new Error(`${lockPath} is not inside the repository at ${top}`);
  let entry: string;
  try {
    entry = git(top, ["ls-tree", "--full-tree", commit, "--", path]).trim();
  } catch (err) {
    throw new Error(`cannot read ${path} at ${ref}: ${gitMessage(err)}`);
  }
  if (entry === "") return undefined;
  // `<mode> <type> <object>\t<path>`: 120000 is a symbolic link, 160000 a submodule, 040000 a directory
  const mode = entry.split(" ", 1)[0];
  if (mode === "120000") throw new Error(`${path} is a symbolic link at ${ref}, so it does not name the lock file to trust`);
  if (mode !== "100644" && mode !== "100755") throw new Error(`${path} is not a file at ${ref}`);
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

/**
 * The directories a pull request writes: the project root and, when git
 * knows it, the top level of the repository that holds it, each as given
 * and with symbolic links resolved.
 */
export function checkoutDirectories(root: string, git: GitRunner = runGit): string[] {
  const dirs = [resolve(root)];
  try {
    dirs.push(resolve(git(root, ["rev-parse", "--show-toplevel"]).trim()));
  } catch {
    // Not in a git repository: the project root is the whole checkout
  }
  return [...new Set(dirs.flatMap((dir) => [dir, realPath(dir)]))];
}

/** Docker and podman options whose value names a mount: `-v`, `--volume` and `--mount`, in their separate, `=` and attached forms. */
const MOUNT_OPTION = /^(?:-v|--volume|--mount)$/;
const MOUNT_INLINE = /^(?:(?:-v|--volume|--mount)=|-v(?!=))(.+)$/s;
/** A named volume: the source of a mount that is not a path on the host. */
const VOLUME_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

/**
 * The fields of a `--mount` value, read as CSV the way docker and podman
 * read it: a field that starts with `"` ends at the next lone `"`, and `""`
 * inside it is one quote. A line break separates fields like a comma, so
 * every line is read, not only the first one the runner reads.
 */
function csvFields(value: string): string[] {
  const fields: string[] = [];
  let field = "";
  let at = 0;
  while (at <= value.length) {
    if (value[at] === '"' && field === "") {
      at++;
      while (at < value.length) {
        if (value[at] === '"') {
          if (value[at + 1] !== '"') break;
          at++;
        }
        field += value[at++];
      }
      // Past the closing quote; an unclosed field ends with the value
      if (at < value.length) at++;
      continue;
    }
    const char = value[at];
    if (char === undefined || char === "," || char === "\n" || char === "\r") {
      fields.push(field);
      field = "";
    } else {
      field += char;
    }
    at++;
  }
  return fields;
}

/** The host sources of the mounts of a `docker run` or `podman run`, from the options before the image. */
function mountSources(args: readonly string[], imageIndex: number): string[] {
  const sources: string[] = [];
  const add = (option: string, value: string) => {
    if (option.startsWith("--mount")) {
      for (const field of csvFields(value)) {
        const equals = field.indexOf("=");
        if (equals === -1) continue;
        // The runners lowercase the key; spaces around it are dropped to read it the widest way
        const key = field.slice(0, equals).trim().toLowerCase();
        if (key === "source" || key === "src") sources.push(field.slice(equals + 1));
      }
      return;
    }
    // `-v /container/path` with no host part is an anonymous volume
    const colon = value.indexOf(":");
    if (colon !== -1) sources.push(value.slice(0, colon));
  };
  for (let at = 1; at < imageIndex; at++) {
    const arg = args[at]!;
    if (MOUNT_OPTION.test(arg)) {
      add(arg, args[at + 1] ?? "");
      at++;
      continue;
    }
    const inline = MOUNT_INLINE.exec(arg);
    if (inline) add(arg, inline[1]!);
  }
  return sources;
}

/**
 * Variables that make docker or podman read another configuration, use
 * another context, or send its requests to another daemon. Their value is in
 * the lock, but what it points to is not, so a container launch that sets
 * one is not started.
 */
const RUNNER_VARIABLE = /^(?:DOCKER_(?:CONFIG|HOST|CONTEXT|CERT_PATH|TLS_VERIFY)|CONTAINERS_[A-Z0-9_]+|CONTAINER_(?:HOST|CONNECTION|SSHKEY)|REGISTRY_AUTH_FILE)$/i;
/** Variables that hold directories the runner finds its program or its configuration in, each a list of paths. */
const SEARCH_VARIABLE = /^(?:PATH|HOME|XDG_CONFIG_HOME|XDG_RUNTIME_DIR)$/i;

/** Whether a list of directories, such as `PATH`, holds an entry that is empty or relative, which the runner reads from its working directory. */
function relativeEntry(value: string): boolean {
  const entries = value.split(process.platform === "win32" ? ";" : ":");
  return entries.some((entry) => entry === "" || !isAbsolute(entry));
}

/** Whether `path`, absolute, is one of `dirs` or inside one. */
function inside(path: string, dirs: readonly string[]): boolean {
  const resolved = resolve(path);
  return dirs.some((dir) => resolved === dir || resolved.startsWith(dir.endsWith(sep) ? dir : dir + sep));
}

/** Whether `value` names a path in one of `dirs`: as a whole, after an `=` or a `:`, or anywhere in it as text. */
function namesCheckout(value: string, dirs: readonly string[]): boolean {
  if (dirs.some((dir) => value.includes(dir + sep) || value.endsWith(dir))) return true;
  return value.split(/[\s=:,;"']+/).some((piece) => isAbsolute(piece) && inside(piece, dirs));
}

/**
 * Why a server whose entry is the same in the trusted lock could still run
 * what a file of the checkout says; undefined when it cannot. The lock pins
 * an entry, not the files it names, and the change may have rewritten them.
 * That is a command given as a relative path, a container mount whose
 * source is a relative path, a container launch whose environment points
 * docker or podman to another configuration or daemon or puts a relative
 * directory in `PATH`, and a command, argument or environment value that
 * names a path in `dirs` once its `${VAR}` references are read from `env`.
 * A package and an image start in an empty directory, so any other relative
 * path they are given names nothing of the checkout. Under the baseline
 * `none` the checkout is trusted and nothing is refused.
 */
export function checkoutRefusal(baseline: Baseline, launch: LaunchSpec | undefined, dirs: readonly string[], env: NodeJS.ProcessEnv): string | undefined {
  if (baseline.kind === "none" || !launch?.command) return undefined;
  const missing = new Set<string>();
  const command = expand(launch.command, env, missing);
  const args = launch.args.map((arg) => expand(arg, env, missing));
  const serverEnv = Object.entries(launch.env).map(([name, value]) => [name, expand(value, env, missing)] as const);
  // A server that needs an unset variable is not started at all
  if (missing.size > 0) return undefined;
  if (!isAbsolute(command) && /[\\/]/.test(command)) return "its command is a relative path, so it runs a file of the checkout, which the change may have rewritten";
  const target = parseLaunch(command, args);
  if (target?.ecosystem === "oci") {
    const relativeMount = mountSources(args, target.argIndex).find((source) => !VOLUME_NAME.test(source) && !isAbsolute(source));
    if (relativeMount !== undefined) return "it mounts a relative path into its container, so the container reads files of the checkout, which the change may have rewritten";
    const runner = serverEnv.find(([name]) => RUNNER_VARIABLE.test(name));
    if (runner) return `it sets ${runner[0]}, which decides the configuration or the daemon the container runner uses, and the lock does not pin what that points to`;
    const search = serverEnv.find(([name, value]) => SEARCH_VARIABLE.test(name) && relativeEntry(value));
    if (search) return `its ${search[0]} holds a relative directory, so the container runner would read its program or its configuration from the working directory`;
  }
  if ([command, ...args, ...serverEnv.map(([, value]) => value)].some((value) => namesCheckout(value, dirs))) {
    return "its command, an argument or an environment value names a path in the checkout, and the lock does not pin the files there, which the change may have rewritten";
  }
  return undefined;
}
