import { randomBytes } from "crypto";
import { closeSync, existsSync, fsyncSync, openSync, readFileSync, renameSync, rmSync, writeSync } from "fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "path";
import {
  LOCKFILE_GENERATOR,
  LOCKFILE_NAME,
  LOCKFILE_VERSION,
  SECRET_RULES,
  canonicalJson,
  lockPrompts,
  lockResourceTemplates,
  lockResources,
  lockServerId,
  lockTools,
  lockedServerConfig,
  looksLikeSecret,
  parseLockFile,
  sensitiveEnvValue,
  toPosixPath,
  serializeLockFile,
  type LaunchRegistries,
  type LockFile,
  type LockSource,
  type LockedServer,
} from "@guardbee/guard-core";
import { discoverProjectSources, type DiscoveredServer, type DiscoveryResult } from "./sources.js";
import { launchSecrets, listServer, scrub, type LiveOptions } from "./live.js";
import { SIGNATURE_CHECK_PREFIX } from "./optional.js";
import { launchTarget, resolveArtifact, sigstoreLoadFailure, type RegistryOptions } from "./resolve.js";

/** `auto` lists every server it can, `on` fails when one cannot be listed, `off` starts none. */
export type LockLiveMode = "auto" | "on" | "off";

export interface ProjectOptions {
  /** Project root; default the working directory. */
  root?: string;
  /** Read exactly these config files instead of the default project list. */
  configs?: string[];
  /** The lock file, relative to the root; default `guardbee-lock.json`. */
  lockFile?: string;
}

export interface BuildLockOptions extends ProjectOptions, RegistryOptions {
  /** Lock only these server ids and keep every other entry of the existing lock as it is. */
  servers?: string[];
  live?: LockLiveMode;
  /** Also lock concrete resources, from `resources/list`. */
  resources?: boolean;
  /** Fail when a registry artifact has no verified provenance. */
  requireProvenance?: boolean;
  /** Per-request timeout of the live listing. */
  liveTimeoutMs?: number;
  /** Where `${VAR}` references in configs are read from; default `process.env`. */
  env?: NodeJS.ProcessEnv;
  /** The listing client; tests pass their own. */
  list?: LiveOptions["list"];
  /** Loads the listing client's package; tests pass one that fails, as when it is not installed. */
  loadListing?: LiveOptions["loadListing"];
}

/** What a run did to one entry, for the summary. */
export interface LockChange {
  id: string;
  state: "new" | "updated" | "unchanged" | "removed";
  entry?: LockedServer;
  previous?: LockedServer;
  /** Tools whose hash differs from the previous entry, or that are new in it. */
  toolsChanged: number;
  /** Why the server was not listed in this run, in words; the lock keeps only the code. */
  liveDetail?: string;
}

export interface BuildLockResult {
  /** Absolute path of the lock file. */
  lockPath: string;
  lock: LockFile;
  /** The bytes to write. */
  text: string;
  /** The text equals the existing file. */
  unchanged: boolean;
  changes: LockChange[];
  /** Config files read. */
  files: number;
  /** Servers locked without their listing because it could not be written, with the reason. */
  warnings: string[];
  /** Config files that were found and not read, with the reason. */
  notices: string[];
}

/**
 * A lock that cannot be built. `exitCode` 2 is a usage or input problem; 1 a
 * server that did not resolve or list, or a secret found in the lock text.
 * Nothing is written either way.
 */
export class LockCommandError extends Error {
  constructor(
    message: string,
    readonly exitCode: 1 | 2,
    readonly problems: readonly string[] = [],
  ) {
    super(message);
    this.name = "LockCommandError";
  }
}

/** Paths a lock and its verification share: the lock file and how config files are named in it. */
export interface ProjectPaths {
  root: string;
  lockPath: string;
  /** A config path relative to the root → the same file relative to the lock file. */
  source: (file: string) => string;
}

export function projectPaths(options: ProjectOptions): ProjectPaths {
  const root = resolve(options.root ?? ".");
  const lockPath = resolve(root, options.lockFile ?? LOCKFILE_NAME);
  const lockDir = dirname(lockPath);
  return { root, lockPath, source: (file) => toPosixPath(relative(lockDir, resolve(root, file))) || basename(file) };
}

/** Reads the lock at `path`; undefined when there is none. Throws `LockFileError` for a file that is not a lock this code reads. */
export function readExistingLock(path: string): LockFile | undefined {
  if (!existsSync(path)) return undefined;
  return parseLockFile(readFileSync(path, "utf8"), { file: basename(path) });
}

/** Discovery for a lock run: secrets kept for the launch, read errors as `LockCommandError`. */
export function discoverForLock(paths: ProjectPaths, configs: string[] | undefined): DiscoveryResult {
  const found = discoverProjectSources(paths.root, { ...(configs ? { configs } : {}), keepLaunch: true });
  if (found.errors.length > 0) {
    throw new LockCommandError("Cannot read the MCP configuration", 2, found.errors.map((error) => `${error.file}: ${error.message}`));
  }
  return found;
}

/** The lock's configuration record of a server, redacted values only, so its digest gives nothing away, and why it must not be started, if it must not. */
export function lockedRecord(server: DiscoveredServer): ReturnType<typeof lockedServerConfig> {
  // Discovery for a lock keeps the launch spec; the record and its digest are built from it as the proxy builds them
  if (!server.launch) throw new Error(`${server.id}: discovered without its launch configuration`);
  return lockedServerConfig(server.launch);
}

/** The registries a package is checked on, which its live listing installs from as well. */
export function launchRegistries(options: RegistryOptions): LaunchRegistries {
  return { ...(options.registry ? { registry: options.registry } : {}), ...(options.pypiIndex ? { pypiIndex: options.pypiIndex } : {}) };
}

/** The values a server's configuration passes that may be secrets, with `${VAR}` references resolved. */
function configuredSecrets(server: DiscoveredServer, env: NodeJS.ProcessEnv): string[] {
  const launch = server.launch;
  if (!launch) return [];
  const resolveRef = (value: string) => value.replace(/\$\{(?:env:)?([A-Za-z_][A-Za-z0-9_]*)\}/g, (whole, name: string) => env[name] ?? whole);
  const values: string[] = [];
  for (const [key, raw] of Object.entries(launch.env)) {
    const value = resolveRef(raw);
    if (sensitiveEnvValue(key, value) || looksLikeSecret(value)) values.push(value);
  }
  for (const raw of Object.values(launch.headers)) values.push(resolveRef(raw).replace(/^(?:Bearer|Basic|Token)\s+/i, ""));
  launch.args.forEach((raw, index) => {
    if (raw === server.args[index]) return;
    const value = resolveRef(raw);
    values.push(value.includes("=") ? value.slice(value.indexOf("=") + 1) : value);
  });
  if (launch.url) {
    try {
      const url = new URL(resolveRef(launch.url));
      values.push(decodeURIComponent(url.password), ...[...url.searchParams.values()]);
    } catch {
      // An unparseable URL is written as "[unparseable url]"
    }
  }
  return values.filter((value) => value.length >= 8);
}

const PRECISE_SECRET_RULES = SECRET_RULES.filter((rule) => !rule.broad);

/** Every string in `value` with its JSON path. */
function strings(value: unknown, path: string, visit: (path: string, text: string) => void): void {
  if (typeof value === "string") visit(path, value);
  else if (Array.isArray(value)) value.forEach((item, index) => strings(item, `${path}[${index}]`, visit));
  else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      visit(`${path}.<key>`, key);
      strings(item, /^[A-Za-z_]\w*$/.test(key) ? `${path}.${key}` : `${path}[${JSON.stringify(key)}]`, visit);
    }
  }
}

/**
 * Looks for secrets in a lock before it is written: the provider formats of
 * `SECRET_RULES`, and the exact values the configuration passes to each
 * server. A problem names the entry and the field, never the value.
 */
export function findSecretsInLock(lock: LockFile, configured: ReadonlyMap<string, readonly string[]> = new Map()): string[] {
  const problems: string[] = [];
  const all = [...configured.values()].flat();
  const check = (where: string, path: string, text: string) => {
    for (const rule of PRECISE_SECRET_RULES) {
      for (const match of text.matchAll(new RegExp(rule.pattern.source, rule.pattern.flags.includes("g") ? rule.pattern.flags : `${rule.pattern.flags}g`))) {
        if (rule.allowlist?.some((allow) => allow.test(match[0]))) continue;
        problems.push(`${where}: ${path} looks like a ${rule.name}`);
        return;
      }
    }
    if (all.some((secret) => text.includes(secret))) problems.push(`${where}: ${path} holds a value the configuration passes as a secret`);
  };
  strings(lock.sources, "sources", (path, text) => check("sources", path, text));
  for (const [id, entry] of Object.entries(lock.servers)) strings(entry, "", (path, text) => check(id, path.replace(/^\./, "") || "(key)", text));
  return problems;
}

function toolsChanged(entry: LockedServer, previous: LockedServer | undefined): number {
  const before = previous?.tools ?? {};
  return Object.entries(entry.tools ?? {}).filter(([name, tool]) => !Object.prototype.hasOwnProperty.call(before, name) || before[name]!.hash !== tool.hash).length;
}

const LISTING_FIELDS = ["tools", "prompts", "resourceTemplates", "resources"] as const;

/**
 * Why a server's listing cannot go into the lock: a definition named
 * `__proto__`, which no lock can hold, or text that looks like a secret.
 * A problem names the field, never the value.
 */
function listingProblems(id: string, listed: Partial<LockedServer>, secrets: readonly string[]): string[] {
  const problems = LISTING_FIELDS.filter((field) => Object.keys(listed[field] ?? {}).includes("__proto__")).map((field) => `${id}: ${field} has a definition named "__proto__", which a lock cannot hold`);
  const listingOnly = { lockfileVersion: LOCKFILE_VERSION, generator: LOCKFILE_GENERATOR, sources: [], servers: { [id]: listed as LockedServer } } as LockFile;
  return [...problems, ...findSecretsInLock(listingOnly, new Map([[id, secrets]]))];
}

interface LockedOne {
  entry?: LockedServer;
  /** What stops the whole lock. */
  problem?: string;
  /** Why the server was not listed, in words. */
  liveDetail?: string;
  /** Why the listing was left out of the entry. */
  warnings?: string[];
}

/** One server, resolved and listed: its lock entry, or the problem that stops the lock. */
async function lockServer(server: DiscoveredServer, source: string, options: BuildLockOptions, root: string): Promise<LockedOne> {
  const id = lockServerId(source, server.name);
  const env = options.env ?? process.env;
  const secrets = server.launch ? launchSecrets(server.launch, env) : [];
  const record = lockedRecord(server);
  const base = { source, name: server.name, transport: server.transport, config: record.config, ...(server.gatewayDigest !== undefined ? { gatewayDigest: server.gatewayDigest } : {}) } as const;
  let resolved: Awaited<ReturnType<typeof resolveArtifact>> | undefined;
  if (server.transport === "stdio") {
    try {
      resolved = await resolveArtifact(server.command, server.args, options);
    } catch (err) {
      return { problem: `${id}: ${scrub(err instanceof Error ? err.message : String(err), secrets)}` };
    }
    if (options.requireProvenance && resolved.artifact.ecosystem !== "local" && resolved.provenance?.status !== "verified") {
      return { problem: `${id}: provenance is ${resolved.provenance?.status ?? "missing"}; --require-provenance needs verified` };
    }
  }

  const mode = options.live ?? "auto";
  let live: LockedServer["live"] = { status: "skipped", reason: "live-off" };
  let liveDetail: string | undefined = "live listing off (--live=off)";
  let listed: Partial<LockedServer> = {};
  let warnings: string[] = [];
  if (mode !== "off" && record.liveRefusal !== undefined) {
    // Listed now, it could never be checked again: lock verify and the gateway refuse to start it
    if (mode === "on") return { problem: `${id}: not started: ${record.liveRefusal}` };
    live = { status: "skipped", reason: "unsafe-config" };
    liveDetail = `not started: ${record.liveRefusal}`;
  } else if (mode !== "off") {
    const artifact = resolved?.artifact;
    const version = artifact?.ecosystem === "oci" ? artifact.digest : artifact && artifact.ecosystem !== "local" ? artifact.version : undefined;
    const target = server.launch?.command ? launchTarget(server.launch.command, server.launch.args) : undefined;
    const result = await listServer(server, target, version, {
      cwd: root,
      registries: launchRegistries(options),
      env,
      ...(options.liveTimeoutMs ? { timeoutMs: options.liveTimeoutMs } : {}),
      ...(options.resources ? { resources: true } : {}),
      ...(options.list ? { list: options.list } : {}),
      ...(options.loadListing ? { loadListing: options.loadListing } : {}),
    });
    if (result.status === "skipped") {
      if (mode === "on") return { problem: `${id}: could not list the server: ${result.detail}` };
      live = { status: "skipped", reason: result.reason };
      liveDetail = result.detail;
    } else {
      const { listing } = result;
      listed = {
        ...(listing.serverInfo ? { serverInfo: listing.serverInfo } : {}),
        tools: lockTools(listing.tools),
        prompts: lockPrompts(listing.prompts),
        resourceTemplates: lockResourceTemplates(listing.resourceTemplates),
        ...(options.resources ? { resources: lockResources(listing.resources) } : {}),
      };
      warnings = listingProblems(id, listed, configuredSecrets(server, env));
      if (warnings.length > 0) {
        // The server is locked without what it listed; the proxy under enforce and lock verify treat it as never listed
        if (mode === "on") return { problem: `${id}: its listing cannot be locked: ${warnings.join("; ")}` };
        live = { status: "skipped", reason: "unsafe-listing" };
        liveDetail = "its listing cannot be locked";
        listed = {};
      } else {
        live = { status: "listed" };
        liveDetail = undefined;
      }
    }
  }
  return {
    entry: {
      ...base,
      ...(resolved ? { artifact: resolved.artifact } : {}),
      ...(resolved?.provenance ? { provenance: resolved.provenance } : {}),
      live,
      ...listed,
    },
    ...(liveDetail !== undefined ? { liveDetail } : {}),
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

/**
 * Builds `guardbee-lock.json` for a project: finds its MCP servers, resolves
 * each to an exact artifact on its registry, lists the ones it can start, and
 * checks the result for secrets. Writes nothing: pass the result to
 * `writeLockFile`. Throws `LockCommandError` when any server fails, so a lock
 * is all or nothing. A listing that cannot be written, with a secret or a
 * `__proto__` name in it, only leaves that server unlisted, in `warnings`.
 */
export async function buildLock(options: BuildLockOptions = {}): Promise<BuildLockResult> {
  const paths = projectPaths(options);
  const found = discoverForLock(paths, options.configs);
  let previous: LockFile | undefined;
  try {
    previous = readExistingLock(paths.lockPath);
  } catch (err) {
    throw new LockCommandError(`${err instanceof Error ? err.message : String(err)}. Fix or delete it, then run guardbee lock again.`, 2);
  }

  const configured = found.servers.map((server) => ({ server, source: paths.source(server.file) }));
  const ids = new Map(configured.map((item) => [lockServerId(item.source, item.server.name), item]));
  const twice = [...new Set(configured.map((item) => lockServerId(item.source, item.server.name)).filter((id, index, all) => all.indexOf(id) !== index))];
  if (twice.length > 0) {
    // Which definition a client starts depends on the client, so neither can be locked
    throw new LockCommandError(
      `${twice.length} server name${twice.length === 1 ? " is" : "s are"} defined twice; nothing was written`,
      1,
      twice.map((id) => `${id}: defined twice in its file, for example under both servers and mcpServers; keep one`),
    );
  }
  const selected = options.servers;
  if (selected) {
    const unknown = selected.filter((id) => !ids.has(id));
    if (unknown.length > 0) throw new LockCommandError(`Not a configured server: ${unknown.join(", ")}`, 2, [`configured: ${[...ids.keys()].join(", ") || "none"}`]);
  }

  const entries: Record<string, LockedServer> = selected && previous ? { ...previous.servers } : {};
  const problems: string[] = [];
  const warnings: string[] = [];
  const details = new Map<string, string>();
  const secrets = new Map<string, string[]>();
  const env = options.env ?? process.env;
  for (const [id, { server, source }] of ids) {
    if (selected && !selected.includes(id)) continue;
    const locked = await lockServer(server, source, options, paths.root);
    if (locked.problem) problems.push(locked.problem);
    if (locked.entry) entries[id] = locked.entry;
    if (locked.liveDetail !== undefined) details.set(id, locked.liveDetail);
    warnings.push(...(locked.warnings ?? []));
    secrets.set(id, configuredSecrets(server, env));
  }
  if (problems.length > 0) {
    const total = selected?.length ?? ids.size;
    // A signature check that could not run, because the Sigstore packages are missing or do not load on this Node.js, is exit 2, as in lock verify
    const unchecked = sigstoreLoadFailure() !== undefined && problems.some((problem) => problem.includes(SIGNATURE_CHECK_PREFIX));
    throw new LockCommandError(`${problems.length} of ${total} server${total === 1 ? "" : "s"} could not be locked; nothing was written`, unchecked ? 2 : 1, problems);
  }

  const sourcePaths = new Map<string, LockSource>(found.files.map((file) => [paths.source(file.file), { path: paths.source(file.file), client: file.client }]));
  for (const entry of Object.values(entries)) {
    if (!sourcePaths.has(entry.source)) sourcePaths.set(entry.source, previous?.sources.find((s) => s.path === entry.source) ?? { path: entry.source, client: "mcp-config" });
  }
  const lock: LockFile = { lockfileVersion: LOCKFILE_VERSION, generator: LOCKFILE_GENERATOR, sources: [...sourcePaths.values()], servers: entries };

  const leaks = findSecretsInLock(lock, secrets);
  if (leaks.length > 0) throw new LockCommandError("The lock would hold a secret; nothing was written", 1, leaks);
  const text = serializeLockFile(lock);

  const written = parseLockFile(text).servers;
  const changes: LockChange[] = [];
  for (const id of Object.keys(entries).sort()) {
    const entry = entries[id]!;
    const before = previous?.servers[id];
    const state = !before ? "new" : canonicalJson(before) === canonicalJson(written[id]) ? "unchanged" : "updated";
    const liveDetail = details.get(id);
    changes.push({ id, state, entry, ...(before ? { previous: before } : {}), toolsChanged: before ? toolsChanged(entry, before) : 0, ...(liveDetail !== undefined ? { liveDetail } : {}) });
  }
  for (const id of Object.keys(previous?.servers ?? {}).sort()) {
    if (!entries[id]) changes.push({ id, state: "removed", previous: previous!.servers[id]!, toolsChanged: 0 });
  }
  const existing = existsSync(paths.lockPath) ? readFileSync(paths.lockPath, "utf8") : undefined;
  return { lockPath: paths.lockPath, lock, text, unchanged: existing === text, changes, files: found.files.length, warnings, notices: found.unsupported.map((entry) => `${entry.file}: ${entry.message}`) };
}

/**
 * Writes the lock all at once: a new temporary file in the same directory,
 * flushed, then renamed over the old one, and the directory flushed so the
 * rename survives a crash. A reader sees the old lock or the new one, never a
 * part. The temporary file has a random name and is created exclusively, so
 * a file or link planted under that name is never written through. The file
 * is 0644: it is meant to be committed.
 */
export function writeLockFile(path: string, text: string): void {
  const target = isAbsolute(path) ? path : resolve(path);
  const directory = dirname(target);
  const temp = join(directory, `.${basename(target)}.${randomBytes(8).toString("hex")}.tmp`);
  let created = false;
  try {
    const fd = openSync(temp, "wx", 0o644);
    created = true;
    try {
      writeSync(fd, text);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(temp, target);
    created = false;
  } catch (err) {
    // Only a file this call created is removed: an existing one under the name is not ours
    if (created) rmSync(temp, { force: true });
    throw err;
  }
  syncDirectory(directory);
}

/** Flushes a directory's entries; a platform that cannot open a directory, such as Windows, skips it. */
function syncDirectory(directory: string): void {
  let fd: number | undefined;
  try {
    fd = openSync(directory, "r");
    fsyncSync(fd);
  } catch {
    // The lock is written; only its durability across a crash is weaker here
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}
