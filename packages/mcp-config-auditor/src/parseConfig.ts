import type { ParsedServer } from "./types.js";

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  return null;
}

function stringRecord(value: unknown): Record<string, string> {
  const rec = asRecord(value);
  if (!rec) return {};
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(rec)) {
    if (typeof entry === "string") out[key] = entry;
    else if (typeof entry === "number" || typeof entry === "boolean") out[key] = String(entry);
  }
  return out;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

/** Whether every item is a string, so `stringList` keeps the value whole. */
export function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

/** Whether every value is a string, number or boolean, so `stringRecord` keeps the table whole. */
export function isScalarRecord(value: unknown): boolean {
  const rec = asRecord(value);
  return rec !== null && Object.values(rec).every((entry) => typeof entry === "string" || typeof entry === "number" || typeof entry === "boolean");
}

/**
 * The fields of an entry that were not read whole into the launch fields,
 * for the configuration digest. Undefined when there are none.
 */
export function otherFields(rec: Record<string, unknown>, read: Iterable<string>): Record<string, unknown> | undefined {
  const skip = new Set(read);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rec)) {
    if (!skip.has(key)) Object.defineProperty(out, key, { value, enumerable: true, writable: true, configurable: true });
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * The server tables of a client file: `mcpServers`, `servers` and VS Code's
 * `mcp.servers`. Every one that is present is read, since a client may read
 * any of them.
 */
function serverMaps(root: Record<string, unknown>): Record<string, unknown>[] {
  const nested = asRecord(root.mcp);
  return [asRecord(root.mcpServers), asRecord(root.servers), nested ? asRecord(nested.servers) : null].filter((map): map is Record<string, unknown> => map !== null);
}

const URL_KEYS = ["url", "serverUrl", "httpUrl"] as const;

function parseServer(name: string, value: unknown): ParsedServer | null {
  const rec = asRecord(value);
  if (!rec) return null;
  const urlKey = URL_KEYS.find((key) => typeof rec[key] === "string");
  const url = urlKey ? (rec[urlKey] as string) : undefined;
  const command = typeof rec.command === "string" ? rec.command : undefined;
  // A field counts as read only when the launch fields hold it whole; any other stays in the digest as written
  const read = [
    ...(command !== undefined ? ["command"] : []),
    ...(isStringList(rec.args) ? ["args"] : []),
    ...(isScalarRecord(rec.env) ? ["env"] : []),
    ...(urlKey ? [urlKey] : []),
    ...(isScalarRecord(rec.headers) ? ["headers"] : []),
    ...(typeof rec.disabled === "boolean" ? ["disabled"] : []),
    // A type that only names the transport the entry has adds nothing
    ...((rec.type === "stdio" && command !== undefined) || (rec.type === "http" && command === undefined && url !== undefined) ? ["type"] : []),
  ];
  const extra = otherFields(rec, read);
  return {
    name,
    command,
    args: stringList(rec.args),
    env: stringRecord(rec.env),
    url,
    headers: stringRecord(rec.headers),
    autoApprove: rec.autoApprove !== undefined ? rec.autoApprove : rec.alwaysAllow,
    ...(rec.disabled === true ? { disabled: true } : {}),
    ...(extra ? { extra } : {}),
  };
}

/**
 * Why a JSON text did not parse, and where, without the text itself. The
 * engine's message quotes the start of the text, which may be any file a
 * caller named, so it never leaves this function.
 */
export function jsonErrorMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  const where = /line (\d+) column (\d+)/.exec(message);
  if (where) return `Not valid JSON at line ${where[1]}, column ${where[2]}`;
  const position = /at position (\d+)/.exec(message);
  return position ? `Not valid JSON at position ${position[1]}` : "Not valid JSON";
}

/**
 * The servers of a client's JSON file. `duplicates` lists each name defined
 * in more than one of its server tables: which one a client starts depends
 * on the client.
 */
export function parseMcpConfig(text: string): { servers: ParsedServer[]; duplicates?: string[]; error?: string } {
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch (err) {
    return { servers: [], error: jsonErrorMessage(err) };
  }
  const rec = asRecord(root);
  if (!rec) return { servers: [], error: "Config root is not a JSON object" };
  const maps = serverMaps(rec);
  if (maps.length === 0) return { servers: [], error: "No mcpServers, servers, or mcp.servers object found" };

  const servers: ParsedServer[] = [];
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const map of maps) {
    for (const [name, value] of Object.entries(map)) {
      if (seen.has(name)) duplicates.add(name);
      seen.add(name);
      const parsed = parseServer(name, value);
      if (parsed) servers.push(parsed);
    }
  }
  return { servers, ...(duplicates.size > 0 ? { duplicates: [...duplicates] } : {}) };
}

const LAUNCHERS = /^(npx|npm|uvx|pnpm|yarn|bunx|pipx)(\.cmd|\.exe)?$/i;
const FLAG_WITH_VALUE = new Set(["-p", "--package", "-c", "--call", "--from"]);

/** First package spec passed to a package launcher. Paths and flags are skipped. */
export function packageSpec(command: string | undefined, args: string[]): string | null {
  const base = (command ?? "").split(/[/\\]/).pop() ?? "";
  if (!LAUNCHERS.test(base)) return null;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? "";
    if (arg === "--") break;
    // npx --package=name@1.2.3 tool: the package is in the flag, the word after it only names the binary
    const inline = /^--(?:package|from)=(.+)$/.exec(arg);
    if (inline) return inline[1]!;
    if (arg.startsWith("-")) {
      if (FLAG_WITH_VALUE.has(arg) && args[i + 1]) {
        return args[++i] ?? null;
      }
      continue;
    }
    if (arg.startsWith(".") || arg.startsWith("/") || /^[A-Za-z]:[\\/]/.test(arg)) continue;
    return arg;
  }
  return null;
}

export function splitPackageSpec(spec: string): { name: string; version: string | null } {
  // name==1.2.3 (PyPI): split at the last "==" without a backtracking regex
  const eq = spec.lastIndexOf("==");
  if (eq > 0 && /^[0-9][^"]*$/.test(spec.slice(eq + 2))) return { name: spec.slice(0, eq), version: spec.slice(eq + 2) };
  if (spec.startsWith("@")) {
    const slash = spec.indexOf("/");
    if (slash === -1) return { name: spec, version: null };
    const at = spec.indexOf("@", slash + 1);
    if (at === -1) return { name: spec, version: null };
    return { name: spec.slice(0, at), version: spec.slice(at + 1) };
  }
  const at = spec.lastIndexOf("@");
  if (at <= 0) return { name: spec, version: null };
  return { name: spec.slice(0, at), version: spec.slice(at + 1) };
}

export function isPinnedVersion(version: string | null): boolean {
  if (!version) return false;
  return /^\d+\.\d+\.\d+/.test(version);
}

/** `docker run` / `podman run` options that take a separate value, so the image is not mistaken for one. */
const CONTAINER_VALUE_FLAGS = new Set([
  "-e", "--env", "--env-file", "-v", "--volume", "--mount", "--name", "-p", "--publish", "--network", "--net", "-w", "--workdir",
  "-u", "--user", "--entrypoint", "-l", "--label", "--platform", "--pull", "-m", "--memory", "--cpus", "--add-host", "--cap-add",
  "--cap-drop", "--security-opt", "--tmpfs", "--device", "-h", "--hostname", "--ulimit", "--restart", "--runtime", "--gpus",
]);

/** The image a `docker run` / `podman run` server starts, or null. */
export function containerImage(command: string | undefined, args: string[]): string | null {
  const base = (command ?? "").split(/[/\\]/).pop()?.replace(/\.exe$/i, "") ?? "";
  if ((base !== "docker" && base !== "podman") || args[0] !== "run") return null;
  for (let i = 1; i < args.length; i++) {
    const arg = args[i] ?? "";
    if (CONTAINER_VALUE_FLAGS.has(arg)) {
      i++;
      continue;
    }
    if (!arg.startsWith("-")) return arg;
  }
  return null;
}
