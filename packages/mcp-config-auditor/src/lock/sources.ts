import { existsSync, readFileSync, statSync } from "fs";
import { parse as parseYamlText } from "yaml";
import { isAbsolute, relative, resolve } from "path";
import { GATEWAY_UPSTREAM_KEYS, commandBase, gatewayConfigDigest, redactArgs, sanitizeUrl, toPosixPath } from "@guardbee/guard-core";
import { parseHostConfig } from "../discover.js";
import { isScalarRecord, isStringList, otherFields, packageSpec, splitPackageSpec } from "../parseConfig.js";
import type { ParsedServer } from "../types.js";

/** A project-level file that can define MCP servers, relative to the project root. */
export interface ProjectSource {
  /** Client label. Also selects the parser. */
  client: string;
  /** Path relative to the root, with forward slashes. */
  path: string;
}

/**
 * The files `guardbee lock` reads by default. Only project files: the user's
 * home directory is never read, because a lock belongs to a project and CI has no home.
 */
export const PROJECT_SOURCES: readonly ProjectSource[] = [
  { client: "claude-code-project", path: ".mcp.json" },
  { client: "cursor", path: ".cursor/mcp.json" },
  { client: "vscode", path: ".vscode/mcp.json" },
  { client: "gemini-cli", path: ".gemini/settings.json" },
  { client: "kiro", path: ".kiro/settings/mcp.json" },
  { client: "roo-code", path: ".roo/mcp.json" },
  { client: "opencode", path: "opencode.json" },
  { client: "guardbee-proxy", path: "guardbee-proxy.yaml" },
  { client: "guardbee-proxy", path: "guardbee-proxy.yml" },
];

/** Project files that can define MCP servers and that `lock` does not read yet. They are reported, never skipped silently. */
export const UNSUPPORTED_SOURCES: readonly string[] = [".codex/config.toml"];

export const UNSUPPORTED_SOURCE_MESSAGE = "Codex project config is not yet supported as a lock source";

export type ServerTransport = "stdio" | "http";

/**
 * What a client would run to start the server, secrets included. Present only
 * when discovery is asked for it, so a lock can start servers for live
 * listing. It must never be written to disk or printed.
 */
export interface LaunchSpec {
  command?: string;
  args: string[];
  env: Record<string, string>;
  url?: string;
  headers: Record<string, string>;
  /** Every other field of the entry, as `ParsedServer.extra` holds it. */
  extra?: Record<string, unknown>;
}

/** One MCP server definition found in a project file, with secrets removed. */
export interface DiscoveredServer {
  /** `<file>#<name>`: the same name in two files is two servers. */
  id: string;
  name: string;
  client: string;
  /** Path relative to the root, with forward slashes. */
  file: string;
  transport: ServerTransport;
  command?: string;
  /** Arguments with secret values replaced by `[redacted]`. */
  args: string[];
  /** URL without credentials, query values or fragment. */
  url?: string;
  /** Environment variable names, sorted. Values are never kept. */
  envNames: string[];
  /** Header names, sorted. Values are never kept. */
  headerNames: string[];
  /** npm, PyPI or container spec when the command is a package launcher. */
  packageSpec?: string;
  /** `gatewayConfigDigest` of the upstream's gateway settings; only for an upstream a proxy YAML defines. */
  gatewayDigest?: string;
  /** The server is `guardbee-proxy` itself. */
  isProxy: boolean;
  launch?: LaunchSpec;
}

export interface DiscoveryError {
  file: string;
  message: string;
}

export interface DiscoveryResult {
  /** Enabled servers, sorted by id. */
  servers: DiscoveredServer[];
  /** Servers marked disabled. They are not locked and do not count as unlocked. */
  disabled: Array<{ id: string; name: string; file: string }>;
  /** Files that were found and read, in reading order. */
  files: Array<{ client: string; file: string }>;
  errors: DiscoveryError[];
  /** Files that were found but are not a supported lock source. Their servers are neither locked nor verified. */
  unsupported: Array<{ file: string; message: string }>;
}

export interface DiscoverOptions {
  /** Read exactly these files instead of the default list. Relative paths are taken from the root. */
  configs?: string[];
  /** Parses YAML text. Defaults to the `yaml` package; tests pass their own. */
  parseYaml?: (text: string) => unknown;
  /** Keep `launch` on each server. */
  keepLaunch?: boolean;
}

const MAX_FILE_BYTES = 4 * 1024 * 1024;

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function stringMap(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(record(value) ?? {})) {
    if (typeof entry === "string") out[key] = entry;
    else if (typeof entry === "number" || typeof entry === "boolean") out[key] = String(entry);
  }
  return out;
}

/** The `upstreams` of a guardbee-proxy YAML document, in the shape every other client file is read into. */
function proxyUpstreams(doc: unknown): { servers: ParsedServer[]; error?: string } {
  const root = record(doc);
  if (!root) return { servers: [], error: "Config root is not a mapping" };
  const upstreams = record(root["upstreams"]);
  if (!upstreams) return { servers: [] };
  const servers: ParsedServer[] = [];
  for (const [name, value] of Object.entries(upstreams)) {
    const rec = record(value);
    if (!rec) continue;
    const read = [
      ...(typeof rec["command"] === "string" ? ["command"] : []),
      ...(isStringList(rec["args"]) ? ["args"] : []),
      ...(isScalarRecord(rec["env"]) ? ["env"] : []),
      ...(typeof rec["url"] === "string" ? ["url"] : []),
      ...(isScalarRecord(rec["headers"]) ? ["headers"] : []),
      ...(typeof rec["disabled"] === "boolean" ? ["disabled"] : []),
      ...(typeof rec["enabled"] === "boolean" ? ["enabled"] : []),
      ...GATEWAY_UPSTREAM_KEYS,
    ];
    const extra = otherFields(rec, read);
    servers.push({
      name,
      ...(typeof rec["command"] === "string" ? { command: rec["command"] } : {}),
      args: Array.isArray(rec["args"]) ? rec["args"].map(String) : [],
      env: stringMap(rec["env"]),
      ...(typeof rec["url"] === "string" ? { url: rec["url"] } : {}),
      headers: stringMap(rec["headers"]),
      autoApprove: undefined,
      ...(rec["disabled"] === true || rec["enabled"] === false ? { disabled: true } : {}),
      ...(extra ? { extra } : {}),
      gatewayDigest: gatewayConfigDigest(rec),
    });
  }
  return { servers };
}

function clientFor(file: string): string {
  const known = PROJECT_SOURCES.find((source) => source.path === file);
  if (known) return known.client;
  if (/\.ya?ml$/i.test(file)) return "guardbee-proxy";
  return "mcp-config";
}

function isProxyServer(server: ParsedServer): boolean {
  if (server.command && commandBase(server.command) === "guardbee-proxy") return true;
  const spec = packageSpec(server.command, server.args);
  return spec !== null && splitPackageSpec(spec).name === "@guardbee/mcp-security-proxy";
}

/** The value of `--config <file>` or `--config=<file>`. */
function configArgument(args: string[]): string | null {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === "--config") return args[i + 1] ?? null;
    if (arg.startsWith("--config=")) return arg.slice("--config=".length) || null;
  }
  return null;
}

function normalize(server: ParsedServer, client: string, file: string, keepLaunch: boolean): DiscoveredServer {
  const spec = packageSpec(server.command, server.args);
  return {
    id: `${file}#${server.name}`,
    name: server.name,
    client,
    file,
    transport: server.url && !server.command ? "http" : "stdio",
    ...(server.command ? { command: server.command } : {}),
    args: redactArgs(server.args),
    ...(server.url ? { url: sanitizeUrl(server.url) } : {}),
    envNames: Object.keys(server.env).sort(),
    headerNames: Object.keys(server.headers).sort(),
    ...(spec ? { packageSpec: spec } : {}),
    ...(server.gatewayDigest !== undefined ? { gatewayDigest: server.gatewayDigest } : {}),
    isProxy: isProxyServer(server),
    ...(keepLaunch
      ? {
          launch: {
            ...(server.command ? { command: server.command } : {}),
            args: [...server.args],
            env: { ...server.env },
            ...(server.url ? { url: server.url } : {}),
            headers: { ...server.headers },
            ...(server.extra ? { extra: server.extra } : {}),
          },
        }
      : {}),
  };
}

/**
 * Finds the MCP client files and the guardbee-proxy YAML of a project and
 * reads the server definitions in them. Secrets are not carried: environment
 * and header values are dropped, arguments and URLs are redacted. A file that
 * is missing is skipped; a file that cannot be read or parsed is reported in
 * `errors` and does not stop the others.
 */
export function discoverProjectSources(root: string, options: DiscoverOptions = {}): DiscoveryResult {
  const rootDir = resolve(root);
  const result: DiscoveryResult = { servers: [], disabled: [], files: [], errors: [], unsupported: [] };
  const queue: string[] = (options.configs ?? PROJECT_SOURCES.map((source) => source.path)).map((path) => toPosixPath(isAbsolute(path) ? relative(rootDir, path) || path : path));
  const queued = new Set(queue);
  // A file the user named, or a proxy entry pointed at, is an error when it is missing. A default guess is not.
  const required = new Set(options.configs !== undefined ? queue : []);
  if (options.configs === undefined) {
    for (const file of UNSUPPORTED_SOURCES) {
      if (existsSync(resolve(rootDir, file))) result.unsupported.push({ file, message: UNSUPPORTED_SOURCE_MESSAGE });
    }
  }

  for (let index = 0; index < queue.length; index++) {
    const file = queue[index]!;
    const absolute = resolve(rootDir, file);
    if (!existsSync(absolute) || !statSync(absolute).isFile()) {
      if (required.has(file)) result.errors.push({ file, message: "File not found" });
      continue;
    }
    if (/\.toml$/i.test(file)) {
      if (!result.unsupported.some((entry) => entry.file === file)) result.unsupported.push({ file, message: UNSUPPORTED_SOURCE_MESSAGE });
      continue;
    }
    const client = clientFor(file);
    let parsed: { servers: ParsedServer[]; error?: string };
    try {
      if (statSync(absolute).size > MAX_FILE_BYTES) throw new Error("File is larger than 4 MiB");
      const text = readFileSync(absolute, "utf8");
      if (client === "guardbee-proxy") {
        parsed = proxyUpstreams((options.parseYaml ?? parseYamlText)(text));
      } else {
        const host = parseHostConfig(client, text);
        parsed = { servers: host.groups.flatMap((group) => group.servers), ...(host.error ? { error: host.error } : {}) };
      }
    } catch (err) {
      parsed = { servers: [], error: err instanceof Error ? err.message : String(err) };
    }
    if (parsed.error) {
      result.errors.push({ file, message: parsed.error });
      continue;
    }
    result.files.push({ client, file });

    for (const server of parsed.servers) {
      const entry = normalize(server, client, file, options.keepLaunch === true);
      if (server.disabled) {
        result.disabled.push({ id: entry.id, name: entry.name, file });
        continue;
      }
      result.servers.push(entry);
      // A proxy entry names its YAML. That file is a source too when it lives inside the project.
      if (entry.isProxy && client !== "guardbee-proxy") {
        const named = configArgument(server.args);
        if (named) {
          const target = resolve(rootDir, named);
          const inside = relative(rootDir, target);
          if (inside && !inside.startsWith("..") && !isAbsolute(inside)) {
            const rel = toPosixPath(inside);
            if (!queued.has(rel)) {
              queued.add(rel);
              required.add(rel);
              queue.push(rel);
            }
          }
        }
      }
    }
  }

  result.servers.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  result.disabled.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return result;
}

