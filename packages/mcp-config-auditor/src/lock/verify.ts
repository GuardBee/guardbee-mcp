import { relative } from "path";
import {
  checkLockCoverage,
  compareLockedServer,
  isExactVersion,
  lockServerId,
  type LiveObservation,
  type LockFile,
  type LockFinding,
  type LockObservation,
  type LockedServer,
  type ProvenanceResult,
  withoutDigest,
} from "@guardbee/guard-core";
import { discoverForLock, launchRegistries, LockCommandError, lockedRecord, projectPaths, readExistingLock, type ProjectOptions } from "./build.js";
import { launchSecrets, listServer, scrub, type LiveOptions } from "./live.js";
import { artifactLabel, artifactVersion, checkTarget, launchTarget, type RegistryOptions } from "./resolve.js";
import type { DiscoveredServer } from "./sources.js";

/**
 * `auto` lists the servers that were listed when locked, `off` starts none.
 * `require` is the same as `auto`: a locked server that cannot be listed is
 * high either way.
 */
export type VerifyLiveMode = "auto" | "require" | "off";

export interface VerifyLockOptions extends ProjectOptions, RegistryOptions {
  live?: VerifyLiveMode;
  /** No registry request and no live listing: only coverage, configuration and exact versions are checked. */
  offline?: boolean;
  /** Per-request timeout of the live listing. */
  liveTimeoutMs?: number;
  /** Where `${VAR}` references in configs are read from; default `process.env`. */
  env?: NodeJS.ProcessEnv;
  /** The listing client; tests pass their own. */
  list?: LiveOptions["list"];
  loadListing?: LiveOptions["loadListing"];
}

/** One server as `lock verify` saw it, for the report. */
export interface VerifiedServer {
  id: string;
  /** The config file that defines it, relative to the root; absent for an entry no file configures any more. */
  file?: string;
  name: string;
  /** `npm:<name>`, `pypi:<name>`, `oci:<image>`, `local`, or `http`. */
  artifact: string;
  /** The locked version or short digest. */
  version: string;
  /** The locked provenance status. */
  provenance?: string;
  /** Whether the registry was asked. */
  registry: "checked" | "not checked" | "error";
  /** Whether the live listing ran, or was refused because the server differs from the lock. */
  live: "listed" | "unavailable" | "refused" | "not locked" | "not checked";
  /** Locked tools, and how many of them the server lists unchanged today. */
  tools?: { locked: number; unchanged?: number };
}

export interface VerifyLockResult {
  /** Absolute path of the lock file. */
  lockPath: string;
  /** The lock file as named in messages: relative to the root. */
  lockFile: string;
  /** Config files read. */
  files: number;
  servers: VerifiedServer[];
  findings: LockFinding[];
  /** Things to know that are not findings, such as a lock written before a check existed. */
  notices: string[];
  /** Checks that could not run, such as an unreachable registry. Each turns the run's exit code to 2. */
  errors: string[];
}

interface ServerCheck {
  observation: LockObservation;
  registry: VerifiedServer["registry"];
  errors: string[];
}

/** Version, integrity and provenance of one locked server, as its configuration resolves today. */
async function checkRegistry(server: DiscoveredServer, locked: LockedServer, options: VerifyLockOptions, secrets: readonly string[]): Promise<ServerCheck> {
  const id = lockServerId(locked.source, locked.name);
  const artifact = locked.artifact;
  const target = launchTarget(server.command, server.args);
  const observation: LockObservation = {};
  if (!artifact || artifact.ecosystem === "local" || !target || target.ecosystem !== artifact.ecosystem) return { observation, registry: "not checked", errors: [] };
  const sameName = target.ecosystem === "oci" ? artifact.ecosystem === "oci" && withoutDigest(target.reference) === withoutDigest(artifact.reference) : artifact.ecosystem !== "oci" && target.name === artifact.name;
  // Another package is a configuration change, reported as such; comparing versions of two packages says nothing
  if (!sameName) return { observation, registry: "not checked", errors: [] };

  if (options.offline) {
    if (target.ecosystem === "oci" && target.digest) observation.resolved = { version: target.digest };
    else if (target.ecosystem !== "oci" && target.spec && isExactVersion(target.ecosystem, target.spec)) observation.resolved = { version: target.spec };
    return { observation, registry: "not checked", errors: [] };
  }

  const errors: string[] = [];
  const failed = (result: ProvenanceResult) => {
    errors.push(`${id}: ${scrub(result.reason, secrets)}`);
    return { observation, registry: "error" as const, errors };
  };
  const lockedVersion = artifact.ecosystem === "oci" ? artifact.digest : artifact.version;
  const lockedCheck = await checkTarget(target, options, lockedVersion);
  if (lockedCheck.status === "error") return failed(lockedCheck);
  if (artifact.ecosystem !== "oci" && lockedCheck.integrity) observation.integrity = lockedCheck.integrity;
  observation.provenance = lockedCheck;

  const configured = target.ecosystem === "oci" ? target.digest : target.spec;
  if (configured === lockedVersion) {
    observation.resolved = { version: lockedVersion };
  } else {
    const today = await checkTarget(target, options);
    if (today.status === "error" || !today.version) return failed(today);
    observation.resolved = { version: today.version, ...(today.version !== lockedVersion ? { provenance: today } : {}) };
  }
  return { observation, registry: "checked", errors };
}

/**
 * Why a locked server must not be started for its live listing: what would
 * run is not what was reviewed, could not be checked, or hides a value from
 * the digest that could change what runs. The package runs at its locked
 * version, so a spec that floats to another one is no reason.
 */
function refusal(locked: LockedServer, observation: LockObservation, registry: VerifiedServer["registry"], unsafe: string | undefined): string | undefined {
  if (observation.configDigest !== locked.config.digest) return "its configuration differs from the lock";
  if (unsafe !== undefined) return unsafe;
  if (registry === "error") return "its artifact could not be checked against the lock";
  const { integrity, provenance } = observation;
  const artifact = compareLockedServer(locked, { ...(integrity !== undefined ? { integrity } : {}), ...(provenance ? { provenance } : {}) });
  return artifact.length > 0 ? "its artifact differs from the lock" : undefined;
}

function liveObservation(listing: Awaited<ReturnType<typeof listServer>>, locked: LockedServer): LiveObservation {
  if (listing.status === "skipped") return { status: "unavailable", reason: listing.detail };
  const { listing: found } = listing;
  return {
    status: "listed",
    ...(found.serverInfo ? { serverInfo: found.serverInfo } : {}),
    tools: found.tools,
    prompts: found.prompts,
    resourceTemplates: found.resourceTemplates,
    ...(locked.resources ? { resources: found.resources } : {}),
  };
}

/**
 * Checks a project's MCP configuration against its lock, without an MCP
 * client: coverage, configuration, the version the configured spec selects
 * today, the integrity and provenance of the locked version, and, for entries
 * that were listed, the server's definitions started at its locked version.
 * A server whose configuration or artifact differs from the lock, or could
 * not be checked, is not started: `lock/live-refused`. Throws `LockCommandError`, exit code 2, when the lock or the configuration
 * cannot be read. A check that could not run is listed in `errors`.
 */
export async function verifyLock(options: VerifyLockOptions = {}): Promise<VerifyLockResult> {
  const paths = projectPaths(options);
  const lockFile = relative(paths.root, paths.lockPath) || paths.lockPath;
  let lock: LockFile | undefined;
  try {
    lock = readExistingLock(paths.lockPath);
  } catch (err) {
    throw new LockCommandError(err instanceof Error ? err.message : String(err), 2);
  }
  if (!lock) throw new LockCommandError(`${lockFile} not found: run guardbee lock first`, 2);
  const found = discoverForLock(paths, options.configs);
  const env = options.env ?? process.env;
  const live = options.offline ? "off" : (options.live ?? "auto");

  const ids = found.servers.map((server) => lockServerId(paths.source(server.file), server.name));
  const configured = new Map(found.servers.map((server, index) => [ids[index]!, server]));
  // A name one file defines twice is neither checked nor started: which definition a client uses depends on the client
  const duplicated = new Set(ids.filter((id, index) => ids.indexOf(id) !== index));
  const findings: LockFinding[] = [];
  const errors: string[] = [];
  const servers: VerifiedServer[] = [];
  // Upstreams of a proxy YAML whose lock entry has no gatewayDigest: a lock written before it existed
  const unchecked: string[] = [];
  const coverage = checkLockCoverage(lock, ids);

  for (const [id, server] of configured) {
    const locked = Object.prototype.hasOwnProperty.call(lock.servers, id) ? lock.servers[id] : undefined;
    if (!locked || duplicated.has(id)) {
      findings.push(...coverage.filter((f) => f.server === id));
      servers.push({ id, file: server.file, name: server.name, artifact: server.transport === "http" ? "http" : "", version: "", registry: "not checked", live: "not checked" });
      continue;
    }
    const secrets = server.launch ? launchSecrets(server.launch, env) : [];
    const check = server.transport === "stdio" ? await checkRegistry(server, locked, options, secrets) : { observation: {}, registry: "not checked" as const, errors: [] };
    errors.push(...check.errors);
    const record = lockedRecord(server);
    const observation: LockObservation = { ...check.observation, configDigest: record.config.digest, ...(server.gatewayDigest !== undefined ? { gatewayDigest: server.gatewayDigest } : {}) };
    if (server.gatewayDigest !== undefined && locked.gatewayDigest === undefined) unchecked.push(id);

    let liveState: VerifiedServer["live"] = locked.live.status === "listed" ? "not checked" : "not locked";
    if (locked.live.status === "listed" && live !== "off") {
      const refused = refusal(locked, observation, check.registry, record.liveRefusal);
      if (refused) {
        observation.live = { status: "refused", reason: refused };
        liveState = "refused";
      } else {
        const artifact = locked.artifact;
        const version = artifact?.ecosystem === "oci" ? artifact.digest : artifact && artifact.ecosystem !== "local" ? artifact.version : undefined;
        const target = server.launch?.command ? launchTarget(server.launch.command, server.launch.args) : undefined;
        const listing = await listServer(server, target, version, {
          cwd: paths.root,
          registries: launchRegistries(options),
          env,
          ...(options.liveTimeoutMs ? { timeoutMs: options.liveTimeoutMs } : {}),
          ...(locked.resources ? { resources: true } : {}),
          ...(options.list ? { list: options.list } : {}),
          ...(options.loadListing ? { loadListing: options.loadListing } : {}),
        });
        observation.live = liveObservation(listing, locked);
        liveState = listing.status === "listed" ? "listed" : "unavailable";
      }
    }
    const serverFindings = compareLockedServer(locked, observation);
    findings.push(...serverFindings);
    const lockedTools = Object.keys(locked.tools ?? {});
    const touched = new Set(serverFindings.filter((f) => f.rule === "lock/tool-changed" || f.rule === "lock/tool-removed").map((f) => f.definition));
    servers.push({
      id,
      file: server.file,
      name: server.name,
      artifact: locked.transport === "http" ? "http" : artifactLabel(locked.artifact),
      version: artifactVersion(locked.artifact),
      ...(locked.provenance ? { provenance: locked.provenance.status } : {}),
      registry: check.registry,
      live: liveState,
      ...(locked.tools ? { tools: { locked: lockedTools.length, ...(liveState === "listed" ? { unchanged: lockedTools.filter((name) => !touched.has(name)).length } : {}) } } : {}),
    });
  }
  for (const stale of coverage.filter((f) => f.rule === "lock/stale-entry")) {
    const entry = lock.servers[stale.server]!;
    findings.push(stale);
    servers.push({ id: stale.server, name: entry.name, artifact: entry.transport === "http" ? "http" : artifactLabel(entry.artifact), version: artifactVersion(entry.artifact), registry: "not checked", live: "not checked" });
  }
  return {
    lockPath: paths.lockPath,
    lockFile,
    files: found.files.length,
    servers,
    findings,
    notices: [...found.unsupported.map((entry) => `${entry.file}: ${entry.message}`), ...(unchecked.length > 0 ? [`The lock has no gatewayDigest for ${unchecked.length} guardbee-proxy upstream${unchecked.length === 1 ? "" : "s"}, so their sandbox, network and other gateway settings were not checked: run guardbee lock and commit the lock to start checking them.`] : [])],
    errors,
  };
}
