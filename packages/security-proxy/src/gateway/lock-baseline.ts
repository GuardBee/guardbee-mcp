import fs from "fs";
import {
  LOCK_RULES,
  LockFileError,
  compareLockedServer,
  hashPromptDefinition,
  hashToolDefinition,
  imageDigest,
  isExactVersion,
  lockServerId,
  parseLaunch,
  parseLockFile,
  pinLaunchArgs,
  pinLaunchEnv,
  promptSnapshot,
  toolSnapshot,
  withoutDigest,
  type LockFile,
  type LockFinding,
  type LockedServer,
  type PromptDefinition,
} from "@guardbee/guard-core";
import { recordEvent } from "@guardbee/mcp-telemetry";
import type { AuditLogger } from "../audit/logger.js";
import { isHttpUpstream, type AuditEvent, type McpServerConfig, type UpstreamConfig } from "../types.js";
import type { GatewayConfig, LockConfig, LockMode } from "./config.js";
import { PinStore, type DriftHandling, type PinChange, type PinCheck, type PinnedTool, type PinnedUpstream, type PromptRefusal } from "./pin-store.js";
import { checkUpstreamProvenance, npmRegistry, type CheckOptions, type ProvenanceMode, type UpstreamProvenance } from "./provenance.js";
import type { Upstream } from "./upstream.js";

/**
 * The proxy side of `guardbee-lock.json`: the lock `guardbee lock` wrote and a
 * team reviewed is the trusted state of the upstreams it holds.
 *
 * At start, every upstream is matched to its lock entry and its package is
 * started at the locked version, after its integrity and provenance identity
 * are held to the lock. While it runs, its tools and prompts are compared
 * with the locked definitions instead of trust on first use.
 *
 * `enforce` refuses what differs, with no runtime approval: the lock is the
 * team's reviewed decision. `warn` logs it, and the usual pin approval writes
 * a local override to pins.json. The lock file is only read, never written.
 */

/** The provenance identity a lock entry may hold, which an offline cache answer must hold as well. */
const IDENTITY = ["repositoryId", "ownerId", "sourceRepository", "signer", "issuer"] as const;

/** Findings at these severities refuse the upstream under `enforce`; lower ones only warn. */
const BLOCKING = new Set(["critical", "high"]);

/** The audit `ruleId` of a lock rule: `lock/tool-changed` → `lock:tool-changed`. */
const auditRule = (rule: string) => rule.replace("lock/", "lock:");

const hasOwn = (record: object, key: string) => Object.prototype.hasOwnProperty.call(record, key);

/** Read and check the lock file. A file that is missing or does not parse is an error in every mode: the proxy fails closed. */
export function readLockFile(file: string): LockFile {
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    throw new Error(`lock.file ${file} cannot be read${code === "ENOENT" ? ": no such file (run guardbee lock, or remove the lock section)" : `: ${err instanceof Error ? err.message : String(err)}`}`);
  }
  try {
    return parseLockFile(text, { file });
  } catch (err) {
    if (!(err instanceof LockFileError)) throw err;
    const more = err.issues.length > 1 ? `\n${err.issues.map((issue) => `  - ${issue}`).join("\n")}` : "";
    throw new Error(`${err.message}${more}`);
  }
}

/**
 * Each upstream's lock entry id, or undefined when it has none: first
 * `lockEntry`, then the entry of this config file with the same name, then
 * the only entry with that name. Throws when a `lockEntry` is not in the lock
 * or a name matches several entries, naming the `lockEntry` to write.
 */
export function matchLockEntries(lock: LockFile, upstreams: readonly string[], settings: Pick<LockConfig, "entries" | "source" | "file">): Map<string, string | undefined> {
  const matched = new Map<string, string | undefined>();
  const problems: string[] = [];
  const ids = Object.keys(lock.servers);
  for (const name of upstreams) {
    const explicit = settings.entries[name];
    if (explicit !== undefined) {
      if (!hasOwn(lock.servers, explicit)) problems.push(`upstreams.${name}.lockEntry: ${JSON.stringify(explicit)} is not in ${settings.file}`);
      matched.set(name, explicit);
      continue;
    }
    const own = settings.source !== undefined ? lockServerId(settings.source, name) : undefined;
    if (own !== undefined && hasOwn(lock.servers, own)) {
      matched.set(name, own);
      continue;
    }
    const named = ids.filter((id) => lock.servers[id]!.name === name);
    if (named.length > 1) {
      problems.push(`upstreams.${name} matches ${named.length} lock entries (${named.join(", ")}): set upstreams.${name}.lockEntry to one of them`);
      continue;
    }
    matched.set(name, named[0]);
  }
  if (problems.length > 0) throw new Error(`lock: cannot match the upstreams to ${settings.file}:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  return matched;
}

/** The lock file with every upstream matched to its entry. */
export class LockBaseline {
  private readonly matched: Map<string, string | undefined>;

  constructor(
    readonly lock: LockFile,
    readonly settings: LockConfig,
    upstreams: readonly string[],
  ) {
    this.matched = matchLockEntries(lock, upstreams, settings);
  }

  get mode(): Exclude<LockMode, "off"> {
    return this.settings.mode === "warn" ? "warn" : "enforce";
  }

  /** The entry id and entry an upstream is held to; undefined when it is not in the lock. */
  entry(upstream: string): { id: string; server: LockedServer } | undefined {
    const id = this.matched.get(upstream);
    return id === undefined ? undefined : { id, server: this.lock.servers[id]! };
  }

  /** Upstreams with no lock entry. */
  unlocked(): string[] {
    return [...this.matched].filter(([, id]) => id === undefined).map(([name]) => name);
  }

  /** Locked tool definitions by upstream, in the pin store's shape; `firstSeen` names the lock. */
  lockedTools(upstream: string): PinnedUpstream | undefined {
    const entry = this.entry(upstream);
    if (!entry?.server.tools) return undefined;
    const tools: Record<string, PinnedTool> = {};
    for (const [name, locked] of Object.entries(entry.server.tools)) tools[name] = { hash: locked.hash, snapshot: locked.snapshot, firstSeen: this.label(entry.id) };
    return { ...(entry.server.serverInfo ? { serverInfo: entry.server.serverInfo } : {}), tools };
  }

  /** How a person refreshes this entry after reviewing the change. */
  fix(id: string): string {
    return `guardbee lock --server=${id}, review and commit the lock`;
  }

  private label(id: string): string {
    return `in the lock, ${id}`;
  }

  /**
   * Log one finding about an upstream: `blocked` and thrown under `enforce`
   * for a blocking severity, `warn` otherwise. `force` blocks whatever the
   * severity, for what could not be checked at all.
   */
  report(audit: AuditLogger, upstream: string, rule: string, reason: string, severity: string, force = false): void {
    const block = this.mode === "enforce" && (force || BLOCKING.has(severity));
    const ruleId = auditRule(rule);
    audit.log({ ts: new Date().toISOString(), type: block ? "blocked" : "warn", upstream, ruleId, reason });
    const where = `[guardbee-proxy] lock ${upstream}`;
    if (!block) {
      process.stderr.write(`${where}: ${reason}\n`);
      return;
    }
    void recordEvent({ server: "security-proxy", tool: "lock", params: { upstream }, success: false, durationMs: 0, error: `blocked: ${ruleId}` });
    throw new Error(`${where} refused (lock.mode: enforce, ${ruleId}): ${reason}`);
  }

  private reportFindings(audit: AuditLogger, upstream: string, findings: LockFinding[]): void {
    // Warnings first, so a refusal is the last thing logged and the one thrown
    const sorted = [...findings].sort((a, b) => Number(BLOCKING.has(a.severity)) - Number(BLOCKING.has(b.severity)));
    for (const finding of sorted) this.report(audit, upstream, finding.rule, `${finding.message} (${finding.owasp})`, finding.severity);
  }

  /**
   * What can be told from the configuration alone, before anything starts:
   * the upstream has an entry, the same transport and the same package, an
   * exact version it pins is the locked one, its configuration has the locked
   * digest and hides no value from it that could change what runs, and the
   * entry was listed when it was locked. Throws under `enforce`.
   */
  admit(upstream: string, server: UpstreamConfig, audit: AuditLogger): void {
    const entry = this.entry(upstream);
    if (!entry) {
      const reason = `upstream ${upstream} is not in ${this.settings.file}: run guardbee lock for it, review the change and commit the lock`;
      this.report(audit, upstream, "lock/not-locked", `${reason} (MCP04:2025)`, "high");
      return;
    }
    const changed = (what: string) => this.report(audit, upstream, "lock/config-changed", `${what}; locked as ${entry.id}: run ${this.fix(entry.id)} (MCP04:2025)`, "high");
    const described = this.artifactChange(upstream, entry, server, audit);
    if (described) changed(described);
    // The digest covers what the checks above do not: a local command, its arguments, the environment, the URL
    else if (this.settings.digests[upstream] !== entry.server.config.digest) changed(`the configuration differs from ${entry.id}: its command, arguments, environment, headers or URL changed`);
    // An entry locked before gatewayDigest existed, or one of a client file, holds no gateway settings: nothing to compare
    const lockedGateway = entry.server.gatewayDigest;
    const gateway = this.settings.gatewayDigests[upstream];
    if (lockedGateway !== undefined && gateway !== undefined && gateway !== lockedGateway) {
      this.report(audit, upstream, "lock/gateway-config-changed", `the sandbox, network, auth, protocol, transport or provenance settings differ from ${entry.id}; run ${this.fix(entry.id)} (MCP04:2025)`, LOCK_RULES["lock/gateway-config-changed"].severity);
    }
    const refusal = this.settings.refusals?.[upstream];
    if (refusal !== undefined) this.report(audit, upstream, "lock/live-refused", `not started: ${refusal}; locked as ${entry.id} (MCP04:2025)`, LOCK_RULES["lock/live-refused"].severity);
    if (entry.server.live.status !== "listed") {
      const reason = `${entry.id} was not listed when it was locked, so its tools were never reviewed: run ${this.fix(entry.id)} where the server can start (MCP04:2025)`;
      this.report(audit, upstream, "lock/not-listed", reason, LOCK_RULES["lock/not-listed"].severity);
    }
  }

  /** How the upstream's transport or package differs from the entry, in words; undefined when they match. Logs a version drift itself. */
  private artifactChange(upstream: string, entry: { id: string; server: LockedServer }, server: UpstreamConfig, audit: AuditLogger): string | undefined {
    const transport = isHttpUpstream(server) ? "http" : "stdio";
    if (entry.server.transport !== transport) return `the upstream is ${transport}, the lock entry ${entry.server.transport}`;
    if (isHttpUpstream(server) || !entry.server.artifact) return undefined;
    const artifact = entry.server.artifact;
    const target = parseLaunch(server.command, server.args ?? []);
    if (!target) return artifact.ecosystem !== "local" ? `the command runs no registry package, the lock has ${artifact.ecosystem === "oci" ? artifact.reference : artifact.name}` : undefined;
    if (artifact.ecosystem === "local") return "the command runs a registry package, the lock has a local command";
    if (target.ecosystem !== artifact.ecosystem) return `the command runs a ${target.ecosystem} package, the lock has ${artifact.ecosystem}`;
    if (target.ecosystem === "oci" && artifact.ecosystem === "oci") {
      if (withoutDigest(target.reference) !== withoutDigest(artifact.reference)) return `the image is ${withoutDigest(target.reference)}, the lock has ${withoutDigest(artifact.reference)}`;
      const digest = imageDigest(target.reference);
      if (digest && digest !== artifact.digest) this.report(audit, upstream, "lock/version-drift", `${withoutDigest(target.reference)} is pinned to ${digest}; the lock has ${artifact.digest} (MCP04:2025)`, "high");
      return undefined;
    }
    if (target.ecosystem === "oci" || artifact.ecosystem === "oci") return undefined;
    if (target.name !== artifact.name) return `the package is ${target.name}, the lock has ${artifact.name}`;
    if (isExactVersion(target.ecosystem, target.spec) && target.spec !== artifact.version) {
      this.report(audit, upstream, "lock/version-drift", `${target.name} is pinned to ${target.spec}; the lock has ${artifact.version}: run ${this.fix(entry.id)} (MCP04:2025)`, "high");
    }
    return undefined;
  }

  /**
   * The provenance check of a locked stdio upstream: its package argument is
   * pinned to the locked version first, so a floating spec starts what was
   * reviewed, and under `enforce` its package manager is held by
   * `pinLaunchEnv` to the registry checked here. The working directory is
   * not changed, so a project `.npmrc` still counts for the npm keys it
   * does not set. The check runs even under `provenance.mode: off`, because
   * the integrity and identity come from it. Then both are held to the lock.
   * The result keeps the configured mode's action: `off` logs nothing of its own.
   */
  async checkProvenance(upstream: string, server: McpServerConfig, mode: ProvenanceMode, options: CheckOptions, audit: AuditLogger): Promise<UpstreamProvenance> {
    const entry = this.entry(upstream);
    const artifact = entry?.server.artifact;
    const target = parseLaunch(server.command, server.args ?? []);
    if (!entry || !artifact || artifact.ecosystem === "local" || !target) return checkUpstreamProvenance(server, mode, options);
    const version = artifact.ecosystem === "oci" ? artifact.digest : artifact.version;
    // Under enforce the package manager installs from the registry the check used, with no user or global config file
    const env = this.mode === "enforce" ? pinLaunchEnv(target, { registry: npmRegistry(options.registry), ...(options.pypiIndex ? { pypiIndex: options.pypiIndex } : {}) }) : {};
    const pinned: McpServerConfig = { ...server, args: pinLaunchArgs(server.args ?? [], target, version), ...(Object.keys(env).length > 0 ? { env: { ...(server.env ?? {}), ...env } } : {}) };
    // An offline answer from a cache entry written before these fields were kept cannot be held to them
    const identity = IDENTITY.filter((field) => entry.server.provenance?.[field] !== undefined);
    const checked = await checkUpstreamProvenance(pinned, mode === "off" ? "warn" : mode, { ...options, ...(identity.length > 0 ? { identity } : {}) });
    const result = checked.result!;
    if (result.status === "error") {
      // Offline without a cached answer, or the registry is down: nothing was held to the lock
      this.report(audit, upstream, "lock/unchecked", `${result.artifact}: the integrity and provenance could not be checked against the lock: ${result.reason} (MCP04:2025)`, LOCK_RULES["lock/unchecked"].severity, true);
    } else {
      this.reportFindings(
        audit,
        upstream,
        compareLockedServer(entry.server, {
          ...(result.version ? { resolved: { version: result.version } } : {}),
          ...(result.integrity ? { integrity: result.integrity } : {}),
          provenance: result,
        }),
      );
    }
    if (mode === "off") return { action: "allow", server: checked.server };
    return checked;
  }

  /** The pin store the gateway checks tools and prompts with: the lock first, pins.json for local approvals and unlocked upstreams. */
  pinStore(file: string, audit: AuditLogger, options: { persist?: boolean } = {}): LockedPinStore {
    return new LockedPinStore(this, file, audit, options);
  }
}

/**
 * Pins with the lock as the baseline of the upstreams it holds. Such an
 * upstream is never trusted on first use: a tool that is not in the lock is
 * added, one whose hash differs is changed. Under `warn`, a definition a
 * person approved here, kept in pins.json, counts as well; under `enforce`
 * pins.json is not read for it. An upstream with no entry, or whose entry was
 * not listed when it was locked, keeps the pins.json behavior.
 */
export class LockedPinStore extends PinStore {
  /** Prompt findings already logged, so each prompts/list does not log them again. */
  private readonly logged = new Set<string>();

  constructor(
    readonly baseline: LockBaseline,
    file: string,
    private readonly audit: AuditLogger,
    options: { persist?: boolean } = {},
  ) {
    super(file, options);
  }

  override check(upstream: string, tools: readonly { name?: unknown }[]): PinCheck {
    const locked = this.baseline.lockedTools(upstream);
    if (!locked) return super.check(upstream, tools);
    const local = this.baseline.mode === "warn" ? (this.upstreams()[upstream]?.tools ?? {}) : {};
    const changes: PinChange[] = [];
    const seen = new Set<string>();
    const counts = new Map<string, number>();
    for (const tool of tools) if (typeof tool.name === "string") counts.set(tool.name, (counts.get(tool.name) ?? 0) + 1);
    for (const tool of tools) {
      if (typeof tool.name !== "string") continue;
      const current = toolSnapshot(tool as { name: string });
      const currentHash = hashToolDefinition(current);
      seen.add(tool.name);
      // A name listed twice is one duplicate change below, whatever its definitions are
      if (counts.get(tool.name)! > 1) continue;
      const pinned = hasOwn(locked.tools, tool.name) ? locked.tools[tool.name] : undefined;
      if (pinned?.hash === currentHash) continue;
      if (hasOwn(local, tool.name) && local[tool.name]!.hash === currentHash) continue;
      changes.push(pinned ? { kind: "changed", tool: tool.name, pinned, current, currentHash } : { kind: "added", tool: tool.name, current, currentHash });
    }
    for (const [name, count] of counts) {
      if (count < 2) continue;
      const last = [...tools].reverse().find((tool) => tool.name === name)!;
      const current = toolSnapshot(last as { name: string });
      changes.push({ kind: "duplicate", tool: name, count, current, currentHash: hashToolDefinition(current) });
    }
    for (const [name, pinned] of Object.entries(locked.tools)) if (!seen.has(name)) changes.push({ kind: "removed", tool: name, pinned });
    return { firstUse: false, changes };
  }

  override driftHandling(upstream: string): DriftHandling {
    const entry = this.baseline.entry(upstream);
    if (!entry?.server.tools) return super.driftHandling(upstream);
    const ruleId = (kind: PinChange["kind"]) => (kind === "duplicate" ? "lock:duplicate-name" : `lock:tool-${kind}`);
    if (this.baseline.mode === "enforce") return { action: "block", ruleId, fix: () => this.baseline.fix(entry.id) };
    return { ruleId, fix: (tool) => `guardbee-proxy pins approve ${upstream} ${tool} to trust it here, or ${this.baseline.fix(entry.id)}` };
  }

  /** What differs between the listed prompts and the locked ones, by name: undefined when nothing does or the entry has no prompts. */
  private promptChanges(upstream: string, prompts: readonly PromptDefinition[]): Map<string, { ruleId: string; reason: string }> | undefined {
    const entry = this.baseline.entry(upstream);
    const locked = entry?.server.prompts;
    if (!entry || !locked) return undefined;
    const changes = new Map<string, { ruleId: string; reason: string }>();
    const seen = new Set<string>();
    for (const prompt of prompts) {
      if (seen.has(prompt.name)) {
        const count = prompts.filter((p) => p.name === prompt.name).length;
        changes.set(prompt.name, { ruleId: "lock:duplicate-name", reason: `Prompt "${prompt.name}" is listed ${count} times: only one definition can match ${entry.id} (MCP03:2025)` });
        continue;
      }
      seen.add(prompt.name);
      const pinned = hasOwn(locked, prompt.name) ? locked[prompt.name] : undefined;
      const hash = hashPromptDefinition(promptSnapshot(prompt));
      if (pinned?.hash === hash) continue;
      const fix = `run ${this.baseline.fix(entry.id)}`;
      changes.set(
        prompt.name,
        pinned
          ? { ruleId: "lock:prompt-changed", reason: `Prompt "${prompt.name}" changed: its definition differs from ${entry.id} (pinned ${pinned.hash.slice(0, 12)}, now ${hash.slice(0, 12)}); ${fix} (MCP03:2025)` }
          : { ruleId: "lock:prompt-added", reason: `New prompt "${prompt.name}" is not in ${entry.id}; ${fix} (MCP03:2025)` },
      );
    }
    for (const name of Object.keys(locked)) {
      if (!seen.has(name)) changes.set(name, { ruleId: "lock:prompt-removed", reason: `Prompt "${name}" of ${entry.id} is gone (MCP03:2025)` });
    }
    return changes;
  }

  /**
   * Under `enforce` a changed or added prompt is left out: the text prompts/get
   * returns comes from the server, so the locked definition cannot stand in
   * for it. Under `warn` it is listed and logged. A removed prompt only warns.
   */
  override checkPrompts<T extends PromptDefinition>(upstream: string, prompts: T[]): T[] {
    const changes = this.promptChanges(upstream, prompts);
    if (!changes) return prompts;
    for (const [name, change] of changes) {
      const blocked = this.baseline.mode === "enforce" && change.ruleId !== "lock:prompt-removed";
      const key = `${upstream}\0${name}\0${change.reason}`;
      if (this.logged.has(key)) continue;
      this.logged.add(key);
      const event: AuditEvent = { ts: new Date().toISOString(), type: blocked ? "blocked" : "warn", tool: `prompt:${name}`, upstream, ruleId: change.ruleId, reason: `${change.reason}${blocked ? " — prompt hidden" : ""}` };
      this.audit.log(event);
    }
    if (this.baseline.mode === "warn") return prompts;
    return prompts.filter((prompt) => !changes.has(prompt.name));
  }

  /** Under `enforce`, prompts/get lists the upstream's prompts again: a prompt that changed since the agent listed it is refused. */
  override async promptRefusal(upstream: Upstream, prompt: string): Promise<PromptRefusal | undefined> {
    if (this.baseline.mode !== "enforce" || !this.baseline.entry(upstream.name)?.server.prompts) return undefined;
    let listed: PromptDefinition[];
    try {
      listed = await upstream.listPrompts();
    } catch (err) {
      return { ruleId: "lock:unchecked", reason: `prompts/list failed, so "${prompt}" cannot be held to the lock: ${err instanceof Error ? err.message : String(err)}` };
    }
    const change = this.promptChanges(upstream.name, listed)?.get(prompt);
    if (change && change.ruleId !== "lock:prompt-removed") return change;
    if (!listed.some((p) => p.name === prompt)) return { ruleId: "lock:prompt-removed", reason: `Prompt "${prompt}" is no longer listed by ${upstream.name}` };
    return undefined;
  }
}

/** The lock baseline of a gateway config; undefined when it has no lock or `lock.mode: off`. Throws when the file cannot be read or matched. */
export function loadLockBaseline(config: GatewayConfig): LockBaseline | undefined {
  if (!config.lock || config.lock.mode === "off") return undefined;
  return new LockBaseline(readLockFile(config.lock.file), config.lock, Object.keys(config.upstreams));
}
