import { mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import type { connectAndList, LiveServerListing } from "@guardbee/mcp-rug-pull-detector";
import { loadRugPull } from "./optional.js";
import { pinLaunchArgs, pinLaunchEnv, type LaunchRegistries, type LaunchTarget, type LockSkipReason } from "@guardbee/guard-core";
import type { DiscoveredServer, LaunchSpec } from "./sources.js";

/** How a server is started for live listing. */
export interface LiveOptions {
  /**
   * Working directory of a stdio server that runs no npm or PyPI package:
   * the project root, where a local command's files are. A package starts in
   * a new empty directory instead, so no `node_modules`, `.npmrc` or
   * `uv.toml` of the project changes what it installs.
   */
  cwd: string;
  /**
   * Start every stdio server in a new empty directory, a container image
   * included, so a relative path that docker or podman reads, such as a
   * mount source or a seccomp profile, names nothing of the project. `lock
   * verify` sets it under a trusted lock, where the change wrote the project.
   */
  isolate?: boolean;
  /** The registries the package was checked on: it installs from these, with no user or project configuration. */
  registries?: LaunchRegistries;
  /** Per-request timeout in milliseconds; default 15000. */
  timeoutMs?: number;
  /** Also call `resources/list`. */
  resources?: boolean;
  /** Where `${VAR}` references are read from; default `process.env`. */
  env?: NodeJS.ProcessEnv;
  /** The listing client; tests pass their own. */
  list?: typeof connectAndList;
  /** Loads `@guardbee/mcp-rug-pull-detector`; tests pass one that fails, as when it is not installed. */
  loadListing?: typeof loadRugPull;
}

/** A listing, or why there is none: the code the lock records and the words a person reads, never written to the lock. */
export type LiveResult = { status: "listed"; listing: LiveServerListing } | { status: "skipped"; reason: LockSkipReason; detail: string };

const skipped = (reason: LockSkipReason, detail: string): LiveResult => ({ status: "skipped", reason, detail });

const REFERENCE = /\$\{(?:env:)?([A-Za-z_][A-Za-z0-9_]*)\}/g;

/**
 * Replaces `${VAR}` and VS Code's `${env:VAR}` with the variable's value, as
 * clients do when they start a server. Returns the names that are not set.
 */
export function expand(value: string, env: NodeJS.ProcessEnv, missing: Set<string>): string {
  return value.replace(REFERENCE, (whole, name: string) => {
    const resolved = env[name];
    if (resolved === undefined) {
      missing.add(name);
      return whole;
    }
    return resolved;
  });
}

/** Every string in a field value, at any depth. */
function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value !== null && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

/** Every value of a launch spec that may be a secret, longest first, so a message can be scrubbed of them. */
export function launchSecrets(launch: LaunchSpec, env: NodeJS.ProcessEnv = process.env): string[] {
  const missing = new Set<string>();
  const values = [
    ...Object.values(launch.env),
    ...Object.values(launch.headers),
    ...launch.args,
    ...(launch.url ? [launch.url] : []),
    ...strings(launch.extra),
  ].flatMap((value) => [value, expand(value, env, missing)]);
  // Short values such as "1" or "-y" would scrub ordinary words
  return [...new Set(values.filter((value) => value.length >= 6))].sort((a, b) => b.length - a.length);
}

/** `text` with every launch secret replaced, for a reason that is printed. */
export function scrub(text: string, secrets: readonly string[]): string {
  let out = text;
  for (const secret of secrets) out = out.split(secret).join("[redacted]");
  return out;
}

/**
 * Starts the server as its client would, with the package argument pinned to
 * `version` when there is one, and an npm or PyPI package in an empty
 * directory with its registry fixed by `pinLaunchEnv`, any other server too
 * under `isolate`, and reads its tools, prompts and resource templates. A
 * server that cannot be started or listed is `skipped` with a reason code
 * and its detail; the detail never holds a configured secret.
 */
export async function listServer(server: DiscoveredServer, target: LaunchTarget | undefined, version: string | undefined, options: LiveOptions): Promise<LiveResult> {
  const launch = server.launch;
  if (!launch) return skipped("no-launch", "no launch configuration");
  const env = options.env ?? process.env;
  const secrets = launchSecrets(launch, env);
  const missing = new Set<string>();
  // Loaded before the try: a missing package stops the run, it is not a server that failed to start
  const list = options.list ?? (await (options.loadListing ?? loadRugPull)()).connectAndList;
  const listOptions = { timeoutMs: options.timeoutMs ?? 15_000, ...(options.resources ? { resources: true } : {}) };
  try {
    if (server.transport === "http") {
      // The listing client sends no headers, and a server that needs one would refuse it
      if (server.headerNames.length > 0) return skipped("needs-header", `needs header ${server.headerNames.join(", ")}`);
      const url = expand(launch.url ?? "", env, missing);
      if (missing.size > 0) return skipped("needs-env", `needs environment variable ${[...missing].sort().join(", ")}`);
      return { status: "listed", listing: await list({ type: "http", url }, listOptions) };
    }
    if (!launch.command) return skipped("no-command", "no command");
    const args = launch.args.map((arg) => expand(arg, env, missing));
    const serverEnv = Object.fromEntries(Object.entries(launch.env).map(([key, value]) => [key, expand(value, env, missing)]));
    if (missing.size > 0) return skipped("needs-env", `needs environment variable ${[...missing].sort().join(", ")}`);
    const pinned = target && version ? pinLaunchArgs(args, target, version) : args;
    const command = expand(launch.command, env, missing);
    // An npm or PyPI package installs from the registry it was checked on
    const registryEnv = target && target.ecosystem !== "oci" ? pinLaunchEnv(target, options.registries) : undefined;
    if (!registryEnv && !options.isolate) {
      return { status: "listed", listing: await list({ type: "stdio", command, args: pinned, env: serverEnv, cwd: options.cwd }, listOptions) };
    }
    const empty = mkdtempSync(join(tmpdir(), "guardbee-live-"));
    try {
      return { status: "listed", listing: await list({ type: "stdio", command, args: pinned, env: { ...serverEnv, ...registryEnv }, cwd: empty }, listOptions) };
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  } catch (err) {
    // Scrubbed whole before it is cut: a cut through a secret would leave its start
    const message = scrub(err instanceof Error ? err.message : String(err), secrets).split("\n")[0]!.slice(0, 200);
    return skipped("start-failed", message || "the server did not answer");
  }
}
