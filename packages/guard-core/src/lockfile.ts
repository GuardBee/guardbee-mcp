import { createHash } from "node:crypto";
import { sep } from "node:path";
import { z } from "zod";
import { behaviorEnvName, envDigestValues, redactFieldValue, redactLaunchArgs, sanitizeUrl, type EnvDigest } from "./config-redaction.js";
import { describeDefinitionChange, type DefinitionKind } from "./definition-change.js";
import { commandBase, parseLaunch, type ProvenanceResult, type ProvenanceStatus } from "./provenance.js";
import {
  canonicalize,
  canonicalJson,
  hashPromptDefinition,
  hashResourceDefinition,
  hashResourceTemplate,
  hashToolDefinition,
  promptSnapshot,
  resourceSnapshot,
  resourceTemplateSnapshot,
  toolSnapshot,
  type PromptDefinition,
  type ResourceDefinition,
  type ResourceTemplateDefinition,
  type ToolDefinition,
} from "./tool-hash.js";

/**
 * `guardbee-lock.json`: the MCP servers a project configures, frozen at a
 * reviewed state. Per server it records the configuration, the exact
 * artifact with its integrity, the provenance identity, and the definitions
 * the server listed. `guardbee lock` writes it, `guardbee lock verify` and
 * the proxy read it.
 *
 * This module holds the format and the rules only: types, schema, parse,
 * deterministic serialize and the comparison with what is observed today.
 * It reads no file and makes no request.
 */

/** The format version this code reads and writes. A reader refuses any other. */
export const LOCKFILE_VERSION = 1;

/** The default file name, in the project root. */
export const LOCKFILE_NAME = "guardbee-lock.json";

/** The fixed `generator` value. No tool version, so updating guardbee does not change the file. */
export const LOCKFILE_GENERATOR = "guardbee lock";

/** A client configuration file the lock was made from. */
export interface LockSource {
  /** Path relative to the lock file, with `/` separators. */
  path: string;
  /** The MCP client the file belongs to, such as `claude-code`, `cursor`, `vscode` or `guardbee-proxy`. */
  client: string;
}

export type LockTransport = "stdio" | "http";

/**
 * A server's configuration with every secret value removed: env and header
 * values are never written, only their names.
 */
export interface LockedConfig {
  /** The command as configured; stdio only. */
  command?: string;
  /** Launch arguments after redaction, in their order; stdio only. */
  args?: string[];
  /** Names of the environment variables the configuration sets, sorted. */
  envKeys: string[];
  /** Names of the HTTP headers the configuration sets, sorted. */
  headerKeys: string[];
  /** The URL with credentials and query values removed; http only. */
  url?: string;
  /** `lockConfigDigest` of these values. */
  digest: string;
}

/** The artifact a stdio server runs, resolved to an exact version. */
export type LockedArtifact =
  | {
      ecosystem: "npm" | "pypi";
      name: string;
      /** The spec as configured: a range, tag or exact version; empty when none. */
      spec: string;
      /** The exact version the spec resolved to. */
      version: string;
      /** npm `dist.integrity`, or PyPI's sorted `<file>=sha256:<hex>` list, as the registry served it. */
      integrity?: string;
    }
  | {
      ecosystem: "oci";
      /** The image reference as configured. */
      reference: string;
      /** The manifest digest the reference resolved to, `sha256:<hex>`. */
      digest: string;
    }
  /** A command with no registry artifact, such as a local binary or `node server.js`. */
  | { ecosystem: "local" };

/** A provenance status a lock records. `error` means nothing was checked, so it is never written. */
export type LockedProvenanceStatus = Exclude<ProvenanceStatus, "error">;

/** The provenance identity of the locked artifact: the fields of a `ProvenanceResult` that do not change between two checks. */
export interface LockedProvenance {
  status: LockedProvenanceStatus;
  sourceRepository?: string;
  sourceCommit?: string;
  repositoryId?: string;
  ownerId?: string;
  signer?: string;
  issuer?: string;
}

export interface LockedServerInfo {
  name: string;
  version: string;
}

/**
 * Why a server was not listed when it was locked, as a fixed code: the lock
 * holds no text that changes with the time, the machine or a path.
 * `live-off`: `--live=off`. `no-launch`, `no-command`: nothing to start.
 * `needs-header`, `needs-env`: a header or an unset variable it needs.
 * `start-failed`: it did not start or answer. `unsafe-listing`: what it
 * listed cannot be written, such as a secret or a `__proto__` name.
 * `unsafe-config`: its configuration hides a value from the digest that
 * could change what runs, as `lockedServerConfig` reports in `liveRefusal`.
 */
export const LOCK_SKIP_REASONS = ["live-off", "no-launch", "no-command", "needs-header", "needs-env", "start-failed", "unsafe-listing", "unsafe-config"] as const;

export type LockSkipReason = (typeof LOCK_SKIP_REASONS)[number];

/** Whether the server was started and listed when it was locked, or why not. */
export type LockedLive = { status: "listed" } | { status: "skipped"; reason: LockSkipReason };

/** A definition as locked: the snapshot and its hash. The same shape as a proxy pin without `firstSeen`. */
export interface LockedDefinition<T> {
  hash: string;
  snapshot: T;
}

export interface LockedServer {
  /** The source file, as in `LockSource.path`. */
  source: string;
  /** The server's name in that file. */
  name: string;
  transport: LockTransport;
  config: LockedConfig;
  /**
   * `gatewayDigest` of the gateway settings of an upstream written in a
   * guardbee-proxy YAML, `lockEntry` left out. Absent for an entry of a client
   * file, and for a lock written before it existed: nothing is checked then.
   */
  gatewayDigest?: string;
  /** stdio only. */
  artifact?: LockedArtifact;
  /** For a registry artifact. */
  provenance?: LockedProvenance;
  serverInfo?: LockedServerInfo;
  live: LockedLive;
  /** Tool name → definition. Present when the server was listed. */
  tools?: Record<string, LockedDefinition<ToolDefinition>>;
  /** Prompt name → definition. `{}` when the server lists none; absent when it was not listed. */
  prompts?: Record<string, LockedDefinition<PromptDefinition>>;
  /** URI template → definition, absent or empty as `prompts`. */
  resourceTemplates?: Record<string, LockedDefinition<ResourceTemplateDefinition>>;
  /** URI → definition. Only when concrete resources were locked on request: most servers' lists vary. */
  resources?: Record<string, LockedDefinition<ResourceDefinition>>;
}

export interface LockFile {
  lockfileVersion: typeof LOCKFILE_VERSION;
  generator: string;
  /** The configuration files read, sorted by path. */
  sources: LockSource[];
  /** `lockServerId(source, name)` → entry. */
  servers: Record<string, LockedServer>;
}

/** The key of a server in `LockFile.servers`: `<source>#<name>`. The same name in two files is two servers. */
export function lockServerId(source: string, name: string): string {
  return `${source}#${name}`;
}

/** The values `lockConfigDigest` covers, already redacted. */
export interface LockConfigInput {
  transport: LockTransport;
  command?: string;
  args?: readonly string[];
  envKeys?: readonly string[];
  /** The values of every environment variable, as `envDigestValues` gives them. */
  env?: Readonly<Record<string, string>>;
  headerKeys?: readonly string[];
  url?: string;
  /** Every other field of the entry, as `redactFieldValue` gives them. */
  extra?: Readonly<Record<string, unknown>>;
}

/**
 * `sha256:<hex>` of a configuration: the transport, the command as written,
 * a relative path included, the args in order, the sorted env and header
 * names, the values of every env variable, the URL, and every other field of the entry, as canonical JSON.
 * An entry with no other field gives the digest it gave before they were
 * covered. Pass redacted values only: the hash of a low-entropy secret gives
 * the secret away.
 */
export function lockConfigDigest(config: LockConfigInput): string {
  const canonical = canonicalJson({
    transport: config.transport,
    command: config.command ?? null,
    args: config.args ?? [],
    envKeys: [...(config.envKeys ?? [])].sort(),
    env: config.env ?? {},
    headerKeys: [...(config.headerKeys ?? [])].sort(),
    url: config.url ?? null,
    ...(config.extra !== undefined && Object.keys(config.extra).length > 0 ? { extra: config.extra } : {}),
  });
  return `sha256:${createHash("sha256").update(canonical, "utf8").digest("hex")}`;
}

/**
 * The keys of a guardbee-proxy YAML upstream that belong to the gateway, not
 * to the server. `lockEntry`, `provenance`, `sandbox`, `network`, `auth`,
 * `protocol` and `transport` stay out of `lockConfigDigest`, so an upstream
 * held to an entry of a client file through `lockEntry` still matches it.
 */
export const GATEWAY_UPSTREAM_KEYS: readonly string[] = ["lockEntry", "provenance", "sandbox", "network", "auth", "protocol", "transport"];

/**
 * `sha256:<hex>` of the gateway settings of a proxy YAML upstream: the keys of
 * `GATEWAY_UPSTREAM_KEYS` but `lockEntry`, as canonical JSON with secret
 * values redacted by `redactFieldValue`. Changing which entry an upstream is
 * held to is no change of its gateway settings. Pass the upstream as the YAML
 * writes it, not as a schema fills in defaults.
 */
export function gatewayConfigDigest(upstream: Readonly<Record<string, unknown>>): string {
  const settings: Record<string, unknown> = {};
  for (const key of GATEWAY_UPSTREAM_KEYS) if (key !== "lockEntry" && Object.prototype.hasOwnProperty.call(upstream, key)) settings[key] = upstream[key];
  return `sha256:${createHash("sha256").update(canonicalJson(redactFieldValue(settings).value), "utf8").digest("hex")}`;
}

/** A server as a client file or the proxy config defines it, secrets included. */
export interface ServerLaunchConfig {
  command?: string;
  args?: readonly string[];
  env?: Readonly<Record<string, string>>;
  url?: string;
  headers?: Readonly<Record<string, string>>;
  /**
   * Every other field of the entry, as written, such as `cwd`, `envFile`,
   * `headersHelper`, `type` or `trust`: the digest covers them all, with
   * secret values redacted. Leave out the fields read into the ones above.
   */
  extra?: Readonly<Record<string, unknown>>;
}

/** Entry fields that name a file the environment is read from: the digest sees its path, not its content. */
const ENV_FILE = /^env[-_]?file$/i;

/** A launch whose code is a string in its arguments: a shell's `-c`, or an interpreter's `-e`, by command name. */
const INLINE_CODE: readonly { command: RegExp; flag: (arg: string) => boolean }[] = [
  { command: /^(?:sh|bash|zsh|dash|ksh|ash|fish)$/, flag: (arg) => /^-[A-Za-z]*c[A-Za-z]*$/.test(arg) || arg === "--command" },
  { command: /^cmd$/, flag: (arg) => /^\/[ck]$/i.test(arg) },
  {
    command: /^(?:powershell|pwsh)$/,
    flag: (arg) => {
      const name = arg.toLowerCase().replace(/^\//, "-");
      return name.length >= 2 && (["-command", "-encodedcommand"].some((full) => full.startsWith(name)) || name === "-ec");
    },
  },
  { command: /^(?:node|nodejs|bun|perl|ruby)$/, flag: (arg) => /^(?:-e|-p|-pe|--eval|--print)(?:=|$)/.test(arg) },
  { command: /^deno$/, flag: (arg) => arg === "eval" },
  { command: /^(?:python[\d.]*|py|pypy[\d.]*)$/, flag: (arg) => arg === "-c" },
  { command: /^(?:npx|npm)$/, flag: (arg) => /^(?:-c|--call)(?:=|$)/.test(arg) },
];

/** The shell or interpreter in a launch that runs a string from its arguments as code, such as `sh -c`; undefined when there is none. */
function inlineCode(command: string, args: readonly string[]): string | undefined {
  const argv = [command, ...args];
  for (let at = 0; at < argv.length; at++) {
    const name = commandBase(argv[at]!).toLowerCase();
    const runner = INLINE_CODE.find((item) => item.command.test(name));
    const flag = runner ? argv.slice(at + 1).find((arg) => runner.flag(arg)) : undefined;
    if (flag !== undefined) return `${name} ${flag}`;
  }
  return undefined;
}

/** Whether `command args` fetches a package to run it: npx, bunx, `pnpm dlx`, `yarn dlx`, `npm exec`, uvx, `uv tool run`, `pipx run`. */
function packageLauncher(command: string, args: readonly string[]): boolean {
  const name = commandBase(command).toLowerCase();
  if (name === "npx" || name === "bunx" || name === "uvx") return true;
  if (name === "pnpm" || name === "yarn") return args[0] === "dlx";
  if (name === "bun") return args[0] === "x";
  if (name === "npm") return args[0] === "exec" || args[0] === "x";
  if (name === "uv") return args[0] === "tool" && args[1] === "run";
  if (name === "pipx") return args[0] === "run";
  return false;
}

/** Container runners whose `run` reads `--env-file` from the host. */
const CONTAINER_RUNNERS = new Set(["docker", "podman"]);

/** The `--env-file` option of a `docker` or `podman` command in a launch, as written; undefined when there is none. */
function containerEnvFile(command: string, args: readonly string[]): string | undefined {
  const argv = [command, ...args];
  for (let at = 0; at < argv.length; at++) {
    const name = commandBase(argv[at]!).toLowerCase();
    if (!CONTAINER_RUNNERS.has(name)) continue;
    const flag = argv.slice(at + 1).find((arg) => /^--env-file(?:=|$)/.test(arg));
    if (flag !== undefined) return `${name} --env-file`;
  }
  return undefined;
}

/**
 * Why a package launch cannot be held to a lock: the launcher stands behind
 * another command, such as `env`, so the package is neither resolved nor
 * pinned, or the package comes from somewhere other than a registry, such
 * as a git URL, a tarball or a path. Undefined for a registry package and
 * for a command that fetches nothing.
 */
function unpinnedPackage(command: string, args: readonly string[]): string | undefined {
  const argv = [command, ...args];
  for (let at = 0; at < argv.length; at++) {
    const rest = argv.slice(at + 1);
    if (!packageLauncher(argv[at]!, rest)) continue;
    // `npx -c` runs its string as shell code and fetches no package: the inline code rule covers it
    if (rest.some((arg) => /^(?:-c|--call)(?:=|$)/.test(arg))) return undefined;
    if (at > 0) return `it starts ${commandBase(argv[at]!)} through ${commandBase(command)}, so the package it fetches is not resolved on its registry or pinned`;
    const target = parseLaunch(command, rest);
    // A spec with a scheme or a path, such as git+https:, file:, npm: or user/repo, is not a registry version
    if (!target || (target.ecosystem !== "oci" && /[:/\\#]/.test(target.spec))) {
      return "it fetches a package from somewhere other than its registry, such as a git URL, a tarball or a path, so the lock cannot pin it";
    }
    return undefined;
  }
  return undefined;
}

/**
 * Why a configuration must not be started to be checked against its lock:
 * a value the digest does not see could change what runs. That is a
 * redacted argument that is not one plain token standing alone, any
 * redacted value in a launch that runs its arguments as shell or inline
 * code, a behavior-defining variable whose value was redacted, an
 * environment value that was redacted and is not plain as `envDigestValues`
 * reads it, an environment read from a file by an entry field or by `docker
 * run --env-file`, a redacted value in another field of the entry that is
 * not one plain token, and a package launch the lock cannot pin, as
 * `unpinnedPackage` tells.
 */
function liveRefusal(command: string | undefined, args: ReturnType<typeof redactLaunchArgs>, envRemoved: EnvDigest["removed"], extra: Readonly<Record<string, unknown>>, extraPlain: readonly boolean[]): string | undefined {
  if (command !== undefined && args.removed.length > 0) {
    const code = inlineCode(command, args.args);
    if (code) return `it passes a redacted value to a shell or to inline code, ${code}, so a change to that value would not show in the digest`;
  }
  const unpinned = command !== undefined ? unpinnedPackage(command, args.args) : undefined;
  if (unpinned !== undefined) return unpinned;
  if (args.removed.some((value) => !value.plain)) {
    return "a redacted value in its arguments is not one plain token, so a change to that value would not show in the digest";
  }
  const behavior = envRemoved.map((item) => item.name).filter(behaviorEnvName);
  if (behavior.length > 0) {
    return `the behavior-defining environment variable ${behavior.join(", ")} holds a redacted value, so a change to it would not show in the digest`;
  }
  const notPlain = envRemoved.filter((item) => !item.plain).map((item) => item.name);
  if (notPlain.length > 0) {
    return `the environment variable ${notPlain.join(", ")} holds a redacted value that is not one plain token, so a change to it would not show in the digest`;
  }
  const envFile = Object.keys(extra).find((name) => ENV_FILE.test(name));
  if (envFile !== undefined) return `it reads environment variables from ${envFile}, a file whose content the digest does not see`;
  const containerFile = command !== undefined ? containerEnvFile(command, args.args) : undefined;
  if (containerFile !== undefined) return `it reads environment variables from a file with ${containerFile}, and the digest does not see the content of that file`;
  if (extraPlain.some((plain) => !plain)) {
    return "a redacted value in another field of its entry is not one plain token, so a change to that value would not show in the digest";
  }
  return undefined;
}

/** The lock's record of a configured server, and whether it may be started to be checked. */
export interface LockedServerConfig {
  transport: LockTransport;
  config: LockedConfig;
  /**
   * Set when the configuration hides a value from its digest in a way that
   * could change what runs: `guardbee lock` does not list such a server,
   * `lock verify` does not start it and the gateway under `enforce` refuses
   * it. The text says why, without the value.
   */
  liveRefusal?: string;
}

/**
 * The lock's record of a configured server: transport, then the command, the
 * redacted args, env and header names and the sanitized URL with their
 * digest. Env values are never written; the digest covers every
 * value `envDigestValues` gives. The config auditor and the proxy both build it
 * here, so the same configuration gives the same digest in both.
 */
export function lockedServerConfig(server: ServerLaunchConfig): LockedServerConfig {
  const transport: LockTransport = server.url !== undefined && !server.command ? "http" : "stdio";
  const env = server.env ?? {};
  const stdio = transport === "stdio" && server.command ? server.command : undefined;
  const args = redactLaunchArgs(stdio !== undefined ? (server.args ?? []) : []);
  const envDigest = envDigestValues(env);
  const extra = redactFieldValue(server.extra ?? {});
  const input: LockConfigInput = {
    transport,
    ...(stdio !== undefined ? { command: stdio, args: args.args } : {}),
    envKeys: Object.keys(env).sort(compareText),
    headerKeys: Object.keys(server.headers ?? {}).sort(compareText),
    ...(server.url !== undefined ? { url: sanitizeUrl(server.url) } : {}),
  };
  const config: LockedConfig = {
    ...(input.command !== undefined ? { command: input.command, args: [...input.args!] } : {}),
    envKeys: [...input.envKeys!],
    headerKeys: [...input.headerKeys!],
    ...(input.url !== undefined ? { url: input.url } : {}),
    digest: lockConfigDigest({ ...input, env: envDigest.values, extra: extra.value as Record<string, unknown> }),
  };
  const refusal = transport === "stdio" ? liveRefusal(stdio, args, envDigest.removed, server.extra ?? {}, extra.plain) : undefined;
  return { transport, config, ...(refusal !== undefined ? { liveRefusal: refusal } : {}) };
}

/** A path with `/` separators, as a lock names files on every platform. */
export function toPosixPath(path: string): string {
  return path.split(sep).join("/");
}

function lockDefinitions<T>(items: readonly T[], key: (item: T) => string, snapshot: (item: T) => T, hash: (item: T) => string): Record<string, LockedDefinition<T>> {
  const locked = new Map<string, LockedDefinition<T>>();
  for (const item of items) {
    const id = key(item);
    // A name listed twice keeps its first definition
    if (locked.has(id)) continue;
    const snap = snapshot(item);
    locked.set(id, { hash: hash(snap), snapshot: snap });
  }
  // fromEntries defines own properties, so a server's "__proto__" stays a name
  return Object.fromEntries(locked);
}

/** A `tools/list` result as the lock records it, by tool name. Hashes are `hashToolDefinition`, as in proxy pins and rug-pull baselines. */
export function lockTools(tools: readonly ToolDefinition[]): Record<string, LockedDefinition<ToolDefinition>> {
  return lockDefinitions(tools, (t) => t.name, toolSnapshot, hashToolDefinition);
}

/** A `prompts/list` result as the lock records it, by prompt name. */
export function lockPrompts(prompts: readonly PromptDefinition[]): Record<string, LockedDefinition<PromptDefinition>> {
  return lockDefinitions(prompts, (p) => p.name, promptSnapshot, hashPromptDefinition);
}

/** A `resources/templates/list` result as the lock records it, by URI template. */
export function lockResourceTemplates(templates: readonly ResourceTemplateDefinition[]): Record<string, LockedDefinition<ResourceTemplateDefinition>> {
  return lockDefinitions(templates, (t) => t.uriTemplate, resourceTemplateSnapshot, hashResourceTemplate);
}

/** A `resources/list` result as the lock records it, by URI. */
export function lockResources(resources: readonly ResourceDefinition[]): Record<string, LockedDefinition<ResourceDefinition>> {
  return lockDefinitions(resources, (r) => r.uri, resourceSnapshot, hashResourceDefinition);
}

/**
 * Whether `spec` names one exact version, as `guardbee lock` resolves it:
 * npm semver, with a prerelease or build part, or a PyPI version. The config
 * auditor and the proxy both decide with it whether a spec needs a registry.
 */
export function isExactVersion(ecosystem: "npm" | "pypi", spec: string): boolean {
  if (ecosystem === "npm") return /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(spec);
  return /^[0-9][A-Za-z0-9.+!_-]*$/.test(spec);
}

/** The provenance a lock records for a check result; undefined for `error`, which checked nothing. */
export function lockedProvenance(result: Pick<ProvenanceResult, keyof LockedProvenance>): LockedProvenance | undefined {
  if (result.status === "error") return undefined;
  const optional = ["sourceRepository", "sourceCommit", "repositoryId", "ownerId", "signer", "issuer"] as const;
  const locked: LockedProvenance = { status: result.status };
  for (const field of optional) if (result[field] !== undefined) locked[field] = result[field];
  return locked;
}

// Schema

const HASH = /^[a-f0-9]{64}$/;
const SHA256_DIGEST = /^sha256:[a-f0-9]{64}$/;

const hashSchema = z.string().regex(HASH, "a lowercase hex SHA-256");
const lockedDefinitionSchema = <T extends z.ZodType>(snapshot: T) => z.object({ hash: hashSchema, snapshot });

const toolSnapshotSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  inputSchema: z.unknown().optional(),
  outputSchema: z.unknown().optional(),
  annotations: z.unknown().optional(),
});
const promptSnapshotSchema = z.object({
  name: z.string(),
  title: z.string().optional(),
  description: z.string().optional(),
  arguments: z.unknown().optional(),
});
const resourceFields = { name: z.string().optional(), title: z.string().optional(), description: z.string().optional(), mimeType: z.string().optional() };
const resourceTemplateSnapshotSchema = z.object({ uriTemplate: z.string(), ...resourceFields });
const resourceSnapshotSchema = z.object({ uri: z.string(), ...resourceFields });

const lockedServerSchema = z.object({
  source: z.string().min(1),
  name: z.string().min(1),
  transport: z.enum(["stdio", "http"]),
  gatewayDigest: z.string().regex(SHA256_DIGEST, "sha256:<hex>").optional(),
  config: z.object({
    command: z.string().min(1).optional(),
    args: z.array(z.string()).optional(),
    envKeys: z.array(z.string()),
    headerKeys: z.array(z.string()),
    url: z.string().min(1).optional(),
    digest: z.string().regex(SHA256_DIGEST, "sha256:<hex>"),
  }),
  artifact: z
    .discriminatedUnion("ecosystem", [
      z.object({ ecosystem: z.enum(["npm", "pypi"]), name: z.string().min(1), spec: z.string(), version: z.string().min(1), integrity: z.string().min(1).optional() }),
      z.object({ ecosystem: z.literal("oci"), reference: z.string().min(1), digest: z.string().regex(SHA256_DIGEST, "sha256:<hex>") }),
      z.object({ ecosystem: z.literal("local") }),
    ])
    .optional(),
  provenance: z
    .object({
      status: z.enum(["verified", "unsigned", "invalid", "unsupported"]),
      sourceRepository: z.string().optional(),
      sourceCommit: z.string().optional(),
      repositoryId: z.string().optional(),
      ownerId: z.string().optional(),
      signer: z.string().optional(),
      issuer: z.string().optional(),
    })
    .optional(),
  serverInfo: z.object({ name: z.string(), version: z.string() }).optional(),
  live: z.discriminatedUnion("status", [z.object({ status: z.literal("listed") }), z.object({ status: z.literal("skipped"), reason: z.enum(LOCK_SKIP_REASONS) })]),
  tools: z.record(z.string(), lockedDefinitionSchema(toolSnapshotSchema)).optional(),
  prompts: z.record(z.string(), lockedDefinitionSchema(promptSnapshotSchema)).optional(),
  resourceTemplates: z.record(z.string(), lockedDefinitionSchema(resourceTemplateSnapshotSchema)).optional(),
  resources: z.record(z.string(), lockedDefinitionSchema(resourceSnapshotSchema)).optional(),
});

/**
 * The structure of a lock file. Fields it does not know are dropped, so a
 * file with optional fields from a newer minor format still reads. Rules
 * that span fields, such as keys matching their entries and hashes matching
 * their snapshots, are checked by `parseLockFile` and `serializeLockFile`.
 */
export const lockFileSchema: z.ZodType<LockFile> = z.object({
  lockfileVersion: z.literal(LOCKFILE_VERSION),
  generator: z.string(),
  sources: z.array(z.object({ path: z.string().min(1), client: z.string().min(1) })),
  servers: z.record(z.string(), lockedServerSchema),
});

/** The lock file format as a JSON Schema document, for `docs/lockfile.schema.json` and editors. */
export function lockFileJsonSchema(): Record<string, unknown> {
  return {
    ...z.toJSONSchema(lockFileSchema, { io: "input", target: "draft-2020-12" }),
    title: "guardbee-lock.json",
    description: `MCP server lock file written by \`${LOCKFILE_GENERATOR}\`, format version ${LOCKFILE_VERSION}.`,
  };
}

export type LockFileErrorCode =
  /** The text is not JSON. */
  | "invalid-json"
  /** A `lockfileVersion` this code does not read. */
  | "unsupported-version"
  /** JSON, but not a valid lock file. */
  | "invalid";

/** A lock file that cannot be read or written. `issues` lists each problem with its path. */
export class LockFileError extends Error {
  constructor(
    message: string,
    readonly code: LockFileErrorCode,
    readonly issues: readonly string[] = [],
  ) {
    super(message);
    this.name = "LockFileError";
  }
}

const quoted = (key: string) => JSON.stringify(key);

function definitionIssues<T>(where: string, field: string, entries: Record<string, LockedDefinition<T>> | undefined, key: (snapshot: T) => string, hash: (snapshot: T) => string): string[] {
  const issues: string[] = [];
  for (const [id, entry] of Object.entries(entries ?? {})) {
    const at = `${where}.${field}[${quoted(id)}]`;
    if (key(entry.snapshot) !== id) issues.push(`${at}: the key does not match the snapshot's ${quoted(key(entry.snapshot))}`);
    if (hash(entry.snapshot) !== entry.hash) issues.push(`${at}: the hash does not match the snapshot`);
  }
  return issues;
}

/** The rules the schema cannot say: keys, hashes and transport-specific fields. */
function semanticIssues(lock: LockFile): string[] {
  const issues: string[] = [];
  for (const [id, server] of Object.entries(lock.servers)) {
    const where = `servers[${quoted(id)}]`;
    if (id !== lockServerId(server.source, server.name)) issues.push(`${where}: the key is not ${quoted(lockServerId(server.source, server.name))}, its source#name`);
    if (server.transport === "stdio") {
      if (server.config.command === undefined) issues.push(`${where}.config: a stdio server needs a command`);
    } else {
      if (server.config.url === undefined) issues.push(`${where}.config: an http server needs a url`);
      if (server.artifact !== undefined) issues.push(`${where}.artifact: an http server runs no artifact`);
    }
    issues.push(
      ...definitionIssues(where, "tools", server.tools, (s) => s.name, hashToolDefinition),
      ...definitionIssues(where, "prompts", server.prompts, (s) => s.name, hashPromptDefinition),
      ...definitionIssues(where, "resourceTemplates", server.resourceTemplates, (s) => s.uriTemplate, hashResourceTemplate),
      ...definitionIssues(where, "resources", server.resources, (s) => s.uri, hashResourceDefinition),
    );
  }
  return issues;
}

const RECORD_FIELDS = ["tools", "prompts", "resourceTemplates", "resources"] as const;

/** A "__proto__" key would be dropped by the schema without a word; the lock refuses it instead. */
function protoKeyIssues(value: unknown): string[] {
  const own = (object: unknown) => (object !== null && typeof object === "object" ? Object.keys(object) : []);
  const servers = (value as { servers?: unknown } | null)?.servers;
  const issues = own(servers).includes("__proto__") ? ['servers: "__proto__" cannot be a key'] : [];
  for (const id of own(servers)) {
    const server = (servers as Record<string, unknown>)[id] as Record<string, unknown> | null;
    for (const field of RECORD_FIELDS) {
      if (own(server?.[field]).includes("__proto__")) issues.push(`servers[${quoted(id)}].${field}: "__proto__" cannot be a key`);
    }
  }
  return issues;
}

function validated(value: unknown, file: string): LockFile {
  const protoIssues = protoKeyIssues(value);
  if (protoIssues.length > 0) throw new LockFileError(`${file} is not a valid lock file: ${protoIssues[0]}`, "invalid", protoIssues);
  const parsed = lockFileSchema.safeParse(value);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `${issue.path.length > 0 ? issue.path.map(String).join(".") : "(root)"}: ${issue.message}`);
    throw new LockFileError(`${file} is not a valid lock file: ${issues[0]}${issues.length > 1 ? ` and ${issues.length - 1} more` : ""}`, "invalid", issues);
  }
  const issues = semanticIssues(parsed.data);
  if (issues.length > 0) throw new LockFileError(`${file} is not a valid lock file: ${issues[0]}${issues.length > 1 ? ` and ${issues.length - 1} more` : ""}`, "invalid", issues);
  return parsed.data;
}

export interface ParseLockFileOptions {
  /** The file name used in messages; default `guardbee-lock.json`. */
  file?: string;
}

/**
 * Read a lock file's text. Throws `LockFileError`: `invalid-json`,
 * `unsupported-version` for any `lockfileVersion` but 1, or `invalid` with
 * every problem in `issues`. A definition whose hash does not match its
 * snapshot is invalid: a reviewer must see what the hash stands for.
 */
export function parseLockFile(text: string, options: ParseLockFileOptions = {}): LockFile {
  const file = options.file ?? LOCKFILE_NAME;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (err) {
    throw new LockFileError(`${file} is not JSON: ${err instanceof Error ? err.message : String(err)}`, "invalid-json");
  }
  const version = value !== null && typeof value === "object" && !Array.isArray(value) ? (value as { lockfileVersion?: unknown }).lockfileVersion : undefined;
  if (version === undefined) throw new LockFileError(`${file} is not a guardbee lock file: it has no lockfileVersion`, "invalid", ["lockfileVersion: missing"]);
  if (typeof version === "number" && Number.isInteger(version) && version > LOCKFILE_VERSION) {
    throw new LockFileError(`${file} is lockfileVersion ${version}; this guardbee reads ${LOCKFILE_VERSION}. Upgrade guardbee.`, "unsupported-version");
  }
  if (version !== LOCKFILE_VERSION) {
    throw new LockFileError(`${file} is not a valid lock file: lockfileVersion ${JSON.stringify(version)} is not a format version`, "invalid", ["lockfileVersion: not a positive integer"]);
  }
  return validated(value, file);
}

/**
 * The lock file's bytes: object keys sorted at every depth, `sources`,
 * `envKeys` and `headerKeys` sorted, other arrays in their order, two-space
 * indent, LF line ends and one final newline. The same lock always gives the
 * same text, whatever order it was built in. Throws `LockFileError` for a
 * lock `parseLockFile` would refuse, so what is written can be read.
 */
export function serializeLockFile(lock: LockFile): string {
  const checked = validated(lock, "the lock");
  const sorted: LockFile = {
    ...checked,
    sources: [...checked.sources].sort((a, b) => compareText(a.path, b.path) || compareText(a.client, b.client)),
    servers: Object.fromEntries(
      Object.entries(checked.servers).map(([id, server]) => [id, { ...server, config: { ...server.config, envKeys: [...server.config.envKeys].sort(), headerKeys: [...server.config.headerKeys].sort() } }]),
    ),
  };
  return `${JSON.stringify(canonicalize(sorted), null, 2)}\n`;
}

/** Code-unit order, as `Array.prototype.sort` without a comparator: stable across locales. */
function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Comparison rules

export type LockSeverity = "critical" | "high" | "medium" | "low";

export type LockRuleId =
  | "lock/not-locked"
  | "lock/stale-entry"
  | "lock/duplicate-server"
  | "lock/config-changed"
  | "lock/gateway-config-changed"
  | "lock/version-drift"
  | "lock/integrity-mismatch"
  | "lock/provenance-regression"
  | "lock/provenance-identity-changed"
  | "lock/signer-changed"
  | "lock/tool-changed"
  | "lock/tool-added"
  | "lock/tool-removed"
  | "lock/prompt-changed"
  | "lock/prompt-added"
  | "lock/prompt-removed"
  | "lock/resource-changed"
  | "lock/resource-added"
  | "lock/resource-removed"
  | "lock/duplicate-name"
  | "lock/server-info-changed"
  | "lock/live-unavailable"
  | "lock/live-refused"
  | "lock/not-listed"
  | "lock/unchecked";

export interface LockRule {
  id: LockRuleId;
  severity: LockSeverity;
  /** OWASP MCP Top 10 identifier, such as `MCP04:2025`. */
  owasp: string;
  /** Short name, for SARIF `rules[].name`. */
  title: string;
  /** What the rule means and what to do, for SARIF `fullDescription`. */
  description: string;
}

const rule = (id: LockRuleId, severity: LockSeverity, owasp: "MCP03:2025" | "MCP04:2025", title: string, description: string): LockRule => ({ id, severity, owasp, title, description });

/**
 * Every rule `checkLockCoverage` and `compareLockedServer` report, by id, and
 * those only the proxy reports at runtime: `lock/not-listed` and
 * `lock/unchecked`.
 */
export const LOCK_RULES: Readonly<Record<LockRuleId, LockRule>> = {
  "lock/not-locked": rule("lock/not-locked", "high", "MCP04:2025", "Server not locked", "A configured MCP server has no entry in the lock file. Run guardbee lock for it, review the change and commit the lock."),
  "lock/stale-entry": rule("lock/stale-entry", "low", "MCP04:2025", "Stale lock entry", "The lock file has an entry for a server that is no longer configured. A renamed server shows as this and a not-locked server."),
  "lock/duplicate-server": rule("lock/duplicate-server", "high", "MCP04:2025", "Server defined twice", "A configuration file defines two servers under one name, such as one under servers and one under mcpServers. Which one a client starts depends on the client, so neither is checked or started. Keep one."),
  "lock/config-changed": rule("lock/config-changed", "high", "MCP04:2025", "Server configuration changed", "The server's command, arguments, environment or header names, or URL differ from the locked configuration."),
  "lock/gateway-config-changed": rule("lock/gateway-config-changed", "high", "MCP04:2025", "Gateway configuration changed", "The sandbox, network, auth, protocol, transport or provenance settings of a guardbee-proxy upstream differ from the locked ones, so a pull request could loosen them unseen. lockEntry is not part of it."),
  "lock/version-drift": rule("lock/version-drift", "high", "MCP04:2025", "Version differs from the lock", "The configured package or image resolves to another version or digest than the locked one, so the client would run something that was not reviewed."),
  "lock/integrity-mismatch": rule("lock/integrity-mismatch", "critical", "MCP04:2025", "Registry serves other files", "The registry serves other files under the locked version than when it was locked: the artifact was replaced."),
  "lock/provenance-regression": rule("lock/provenance-regression", "high", "MCP04:2025", "Provenance regressed", "The artifact was locked with verified provenance and now has none, or its signature no longer holds."),
  "lock/provenance-identity-changed": rule("lock/provenance-identity-changed", "critical", "MCP04:2025", "Provenance identity changed", "The artifact is now built from another repository or owner than the locked one: a takeover or a fork published under the same name."),
  "lock/signer-changed": rule("lock/signer-changed", "high", "MCP04:2025", "Signing workflow changed", "The repository is the same, but another workflow or OIDC issuer signed the artifact."),
  "lock/tool-changed": rule("lock/tool-changed", "critical", "MCP03:2025", "Tool definition changed", "A tool's description, schema or annotations differ from the locked definition, which can carry instructions to the model."),
  "lock/tool-added": rule("lock/tool-added", "high", "MCP03:2025", "Tool added", "The server lists a tool that is not in the lock."),
  "lock/tool-removed": rule("lock/tool-removed", "low", "MCP03:2025", "Tool removed", "A locked tool is no longer listed."),
  "lock/prompt-changed": rule("lock/prompt-changed", "high", "MCP03:2025", "Prompt definition changed", "A prompt's title, description or arguments differ from the locked definition."),
  "lock/prompt-added": rule("lock/prompt-added", "high", "MCP03:2025", "Prompt added", "The server lists a prompt that is not in the lock."),
  "lock/prompt-removed": rule("lock/prompt-removed", "low", "MCP03:2025", "Prompt removed", "A locked prompt is no longer listed."),
  "lock/resource-changed": rule("lock/resource-changed", "medium", "MCP03:2025", "Resource definition changed", "A resource template or a locked resource differs from the locked definition."),
  "lock/resource-added": rule("lock/resource-added", "medium", "MCP03:2025", "Resource added", "The server lists a resource template, or a resource when resources are locked, that is not in the lock."),
  "lock/resource-removed": rule("lock/resource-removed", "low", "MCP03:2025", "Resource removed", "A locked resource template or resource is no longer listed."),
  "lock/duplicate-name": rule("lock/duplicate-name", "high", "MCP03:2025", "Definition listed twice", "The server lists two tools, prompts, resource templates or resources under one name. Only one can match the lock, and a client may call the other."),
  "lock/server-info-changed": rule("lock/server-info-changed", "low", "MCP04:2025", "Server info changed", "The name or version the server reports at initialization differs from the locked one."),
  "lock/live-unavailable": rule("lock/live-unavailable", "high", "MCP04:2025", "Live listing unavailable", "The server was listed when it was locked, but could not be started or listed now, so its definitions were not checked."),
  "lock/not-listed": rule("lock/not-listed", "high", "MCP04:2025", "Entry not listed when locked", "The server was not listed when it was locked, so the lock holds none of its tools to compare with. Lock it where the server can start."),
  "lock/unchecked": rule("lock/unchecked", "high", "MCP04:2025", "Lock not checked", "The integrity, provenance or prompts of a locked server could not be checked against the lock, for example offline with nothing cached or when the registry was down."),
  "lock/live-refused": rule("lock/live-refused", "high", "MCP04:2025", "Server not started", "The server was listed when it was locked, but its configuration or artifact differs from the lock or could not be checked, so it was not started and its definitions were not checked."),
};

/** One way a configured server differs from its lock entry. */
export interface LockFinding {
  rule: LockRuleId;
  severity: LockSeverity;
  owasp: string;
  /** The server's `lockServerId`. */
  server: string;
  /** The tool or prompt name, URI template or URI a definition rule is about. */
  definition?: string;
  /** What differs, in words. May span lines: a changed description adds `was:` and `now:` lines. Server text is not escaped. */
  message: string;
}

function finding(id: LockRuleId, server: string, message: string, extra: { definition?: string } = {}): LockFinding {
  const { severity, owasp } = LOCK_RULES[id];
  return { rule: id, severity, owasp, server, ...(extra.definition !== undefined ? { definition: extra.definition } : {}), message };
}

/**
 * Coverage of a project's configuration by its lock: every configured
 * server needs an entry (`lock/not-locked`), and an entry with no
 * configured server left is reported as `lock/stale-entry`. `configured`
 * holds `lockServerId`s; leave disabled servers out. An id that occurs more
 * than once is a name one file defines twice: `lock/duplicate-server`.
 */
export function checkLockCoverage(lock: LockFile, configured: Iterable<string>): LockFinding[] {
  const all = [...configured];
  const ids = new Set(all);
  const findings: LockFinding[] = [];
  for (const id of [...new Set(all.filter((item, index) => all.indexOf(item) !== index))].sort(compareText)) {
    findings.push(finding("lock/duplicate-server", id, `${id} is defined twice in its file, for example under both servers and mcpServers: keep one, then run guardbee lock --server=${id}`));
  }
  for (const id of ids) {
    if (!Object.prototype.hasOwnProperty.call(lock.servers, id)) findings.push(finding("lock/not-locked", id, `${id} is configured but not in the lock: run guardbee lock --server=${id}`));
  }
  for (const id of Object.keys(lock.servers).sort(compareText)) {
    if (!ids.has(id)) findings.push(finding("lock/stale-entry", id, `${id} is in the lock but no longer configured; if it was renamed, lock it under its new name`));
  }
  return findings;
}

/** A provenance check as observed today: a `ProvenanceResult` fits. */
export type ObservedProvenance = Pick<ProvenanceResult, "status" | "reason" | "sourceRepository" | "sourceCommit" | "repositoryId" | "ownerId" | "signer" | "issuer">;

/** What a live listing found today, or why there is none. */
export type LiveObservation =
  | {
      status: "listed";
      serverInfo?: LockedServerInfo;
      tools: readonly ToolDefinition[];
      /** Leave out when prompts were not listed; an empty array when the server has none. */
      prompts?: readonly PromptDefinition[];
      resourceTemplates?: readonly ResourceTemplateDefinition[];
      resources?: readonly ResourceDefinition[];
    }
  | { status: "unavailable"; reason: string }
  /** Not started on purpose: its configuration or artifact differs from the lock, so it could run what was not reviewed. */
  | { status: "refused"; reason: string };

/**
 * What `guardbee lock verify` found today for one server. Every part is
 * optional: a part left out was not checked, so it yields no finding. An
 * offline run passes `configDigest` and, for an exact spec, `resolved` only.
 */
export interface LockObservation {
  /** `lockConfigDigest` of the server's configuration today. */
  configDigest?: string;
  /** `gatewayConfigDigest` of the upstream's gateway settings today; only for an upstream a proxy YAML defines. */
  gatewayDigest?: string;
  /**
   * What the configured spec selects today: the npm or PyPI version, or the
   * image digest. With `provenance` when that version differs from the
   * locked one and was checked.
   */
  resolved?: { version: string; provenance?: ObservedProvenance };
  /** The integrity the registry serves today for the locked version or digest. */
  integrity?: string;
  /** Provenance of the locked version, checked today. */
  provenance?: ObservedProvenance;
  /** The live listing. Leave out when the server was not started. */
  live?: LiveObservation;
}

const short = (value: string) => (value.length > 24 ? `${value.slice(0, 20)}…` : value);

interface LockedVersion {
  /** `npm:<name>`, `pypi:<name>`, `oci:<reference>`. */
  name: string;
  /** The name with the configured spec, as a person wrote it. */
  configured: string;
  /** Exact version, or the image digest. */
  version: string;
  integrity?: string;
}

function lockedVersion(artifact: LockedArtifact | undefined): LockedVersion | undefined {
  if (!artifact || artifact.ecosystem === "local") return undefined;
  if (artifact.ecosystem === "oci") return { name: `oci:${artifact.reference}`, configured: `oci:${artifact.reference}`, version: artifact.digest };
  const name = `${artifact.ecosystem}:${artifact.name}`;
  const separator = artifact.ecosystem === "npm" ? "@" : "==";
  return { name, configured: artifact.spec ? `${name}${separator}${artifact.spec}` : name, version: artifact.version, ...(artifact.integrity ? { integrity: artifact.integrity } : {}) };
}

/**
 * A URL SAN without its ref: `https://github.com/o/r/.github/workflows/release.yml@refs/tags/v1.2.3`
 * → `…/release.yml`. The ref changes with every release; the workflow does not.
 */
function signerWorkflow(signer: string): string {
  const at = signer.lastIndexOf("@");
  return /^https?:\/\//.test(signer) && at !== -1 ? signer.slice(0, at) : signer;
}

const IDENTITY_FIELDS = ["repositoryId", "ownerId", "sourceRepository"] as const;

function provenanceFindings(server: string, locked: LockedProvenance, observed: ObservedProvenance, what: string): LockFinding[] {
  // error: nothing was checked; that is for the caller to report, not a drift
  if (observed.status === "error") return [];
  const findings: LockFinding[] = [];
  const reason = observed.reason ? `: ${observed.reason}` : "";
  const regressed = (observed.status === "invalid" && locked.status !== "invalid") || (locked.status === "verified" && observed.status === "unsigned");
  if (regressed) findings.push(finding("lock/provenance-regression", server, `${what}: provenance was ${locked.status} in the lock and is ${observed.status} now${reason}`));
  // A verified artifact that no longer names a locked id is a change too; one that lost its signature is the regression above
  const changed = IDENTITY_FIELDS.filter((field) => locked[field] !== undefined && locked[field] !== observed[field] && (observed[field] !== undefined || observed.status === "verified"));
  if (changed.length > 0) {
    findings.push(finding("lock/provenance-identity-changed", server, `${what}: built from another source: ${changed.map((field) => `${field} ${locked[field]} -> ${observed[field] ?? "none"}`).join(", ")}`));
    return findings;
  }
  const signerChanged = locked.signer !== undefined && observed.signer !== undefined && signerWorkflow(locked.signer) !== signerWorkflow(observed.signer);
  const issuerChanged = locked.issuer !== undefined && observed.issuer !== undefined && locked.issuer !== observed.issuer;
  if (signerChanged || issuerChanged) {
    const parts = [...(signerChanged ? [`signer ${locked.signer} -> ${observed.signer}`] : []), ...(issuerChanged ? [`issuer ${locked.issuer} -> ${observed.issuer}`] : [])];
    findings.push(finding("lock/signer-changed", server, `${what}: signed by another workflow: ${parts.join(", ")}`));
  }
  return findings;
}

/** One `lock/duplicate-name` finding for each name listed more than once, in name order. */
function duplicateFindings(server: string, definition: DefinitionKind, names: readonly string[]): LockFinding[] {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts]
    .filter(([, count]) => count > 1)
    .sort(([a], [b]) => compareText(a, b))
    .map(([name, count]) => finding("lock/duplicate-name", server, `${definition} ${JSON.stringify(name)} is listed ${count} times; a client may call any of the definitions`, { definition: name }));
}

interface DefinitionRules {
  definition: DefinitionKind;
  changed: LockRuleId;
  added: LockRuleId;
  removed: LockRuleId;
}

function definitionFindings<T extends { description?: string }>(server: string, locked: Record<string, LockedDefinition<T>>, current: Record<string, LockedDefinition<T>>, rules: DefinitionRules): LockFinding[] {
  const findings: LockFinding[] = [];
  const options = { definition: rules.definition };
  for (const name of Object.keys(current).sort(compareText)) {
    const now = current[name]!;
    const was = Object.prototype.hasOwnProperty.call(locked, name) ? locked[name] : undefined;
    if (!was) findings.push(finding(rules.added, server, describeDefinitionChange({ kind: "added", name, current: now.snapshot }, options), { definition: name }));
    else if (was.hash !== now.hash) findings.push(finding(rules.changed, server, describeDefinitionChange({ kind: "changed", name, trusted: was.snapshot, current: now.snapshot }, options), { definition: name }));
  }
  for (const name of Object.keys(locked).sort(compareText)) {
    if (!Object.prototype.hasOwnProperty.call(current, name)) findings.push(finding(rules.removed, server, describeDefinitionChange({ kind: "removed", name, trusted: locked[name]!.snapshot }, options), { definition: name }));
  }
  return findings;
}

/**
 * Compare one lock entry with what was observed today, in the order
 * `guardbee lock verify` checks: configuration, version, integrity,
 * provenance, then the live listing. Returns no finding for a part that was
 * not observed. A provenance check that ended in `error` yields no finding
 * either: the caller reports that nothing could be checked.
 *
 * Provenance: `verified` turning `unsigned`, or anything turning `invalid`,
 * is a regression. A locked identity field that differs today, or that a
 * verified artifact no longer names, is an identity change. The signer is
 * compared without its ref, so a new release tag of the same workflow is not
 * a change. When the spec resolves to another version,
 * that version's provenance is held to the locked identity as well.
 *
 * Definitions are compared only when the entry was listed at lock time;
 * prompts, resource templates and resources only when both sides have them.
 */
export function compareLockedServer(locked: LockedServer, observed: LockObservation): LockFinding[] {
  const id = lockServerId(locked.source, locked.name);
  const findings: LockFinding[] = [];

  if (observed.configDigest !== undefined && observed.configDigest !== locked.config.digest) {
    findings.push(finding("lock/config-changed", id, `the configuration differs from the locked one: run guardbee lock --server=${id} and review the change`));
  }

  if (observed.gatewayDigest !== undefined && locked.gatewayDigest !== undefined && observed.gatewayDigest !== locked.gatewayDigest) {
    findings.push(finding("lock/gateway-config-changed", id, `the gateway settings differ from the locked ones: run guardbee lock --server=${id} and review the change`));
  }

  const artifact = lockedVersion(locked.artifact);
  const drifted = artifact !== undefined && observed.resolved !== undefined && observed.resolved.version !== artifact.version;
  if (artifact && drifted) {
    findings.push(finding("lock/version-drift", id, `${artifact.configured} resolves to ${short(observed.resolved!.version)} today; the lock has ${short(artifact.version)}`));
  }
  if (artifact?.integrity !== undefined && observed.integrity !== undefined && observed.integrity !== artifact.integrity) {
    findings.push(finding("lock/integrity-mismatch", id, `${artifact.name} ${short(artifact.version)}: lock ${short(artifact.integrity)}, registry now ${short(observed.integrity)}`));
  }

  if (locked.provenance) {
    const what = (version: string) => (artifact ? `${artifact.name} ${short(version)}` : "the artifact");
    if (observed.provenance) findings.push(...provenanceFindings(id, locked.provenance, observed.provenance, what(artifact?.version ?? "")));
    if (drifted && observed.resolved?.provenance) findings.push(...provenanceFindings(id, locked.provenance, observed.resolved.provenance, what(observed.resolved.version)));
  }

  if (locked.live.status === "listed" && observed.live) {
    const live = observed.live;
    if (live.status === "unavailable") {
      findings.push(finding("lock/live-unavailable", id, `could not list the server: ${live.reason}`));
    } else if (live.status === "refused") {
      findings.push(finding("lock/live-refused", id, `not started: ${live.reason}`));
    } else {
      if (locked.serverInfo && live.serverInfo && (locked.serverInfo.name !== live.serverInfo.name || locked.serverInfo.version !== live.serverInfo.version)) {
        findings.push(finding("lock/server-info-changed", id, `the server reports ${live.serverInfo.name} ${live.serverInfo.version}; the lock has ${locked.serverInfo.name} ${locked.serverInfo.version}`));
      }
      // A name listed twice keeps its first definition below, so the second is reported here
      findings.push(...duplicateFindings(id, "tool", live.tools.map((tool) => tool.name)));
      if (locked.prompts && live.prompts) findings.push(...duplicateFindings(id, "prompt", live.prompts.map((prompt) => prompt.name)));
      if (locked.resourceTemplates && live.resourceTemplates) findings.push(...duplicateFindings(id, "resource template", live.resourceTemplates.map((template) => template.uriTemplate)));
      if (locked.resources && live.resources) findings.push(...duplicateFindings(id, "resource", live.resources.map((resource) => resource.uri)));
      findings.push(...definitionFindings(id, locked.tools ?? {}, lockTools(live.tools), { definition: "tool", changed: "lock/tool-changed", added: "lock/tool-added", removed: "lock/tool-removed" }));
      if (locked.prompts && live.prompts) {
        findings.push(...definitionFindings(id, locked.prompts, lockPrompts(live.prompts), { definition: "prompt", changed: "lock/prompt-changed", added: "lock/prompt-added", removed: "lock/prompt-removed" }));
      }
      const resourceRules = { changed: "lock/resource-changed", added: "lock/resource-added", removed: "lock/resource-removed" } as const;
      if (locked.resourceTemplates && live.resourceTemplates) {
        findings.push(...definitionFindings(id, locked.resourceTemplates, lockResourceTemplates(live.resourceTemplates), { definition: "resource template", ...resourceRules }));
      }
      if (locked.resources && live.resources) findings.push(...definitionFindings(id, locked.resources, lockResources(live.resources), { definition: "resource", ...resourceRules }));
    }
  }
  return findings;
}
