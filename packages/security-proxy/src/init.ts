import fs from "fs";
import os from "os";
import path from "path";
import { stringify as toYaml } from "yaml";
import { gradeBelow, lookupMcpGrade, parseLaunch, type McpGrade, type McpIndex } from "@guardbee/guard-core";
import type { UpstreamConfig } from "./types.js";
import type { SandboxConfig, SandboxRuntime } from "./gateway/sandbox.js";
import { appendAuditEventsSync } from "./audit/logger.js";

export const CLIENTS = [
  "claude-desktop", "cursor", "claude-code", "vscode", "windsurf", "gemini-cli", "copilot-cli", "kiro", "amazon-q", "lm-studio", "cline", "roo-code",
] as const;
export type ClientName = (typeof CLIENTS)[number];

/** Where each client keeps its user-level MCP config. */
export function clientConfigPath(client: ClientName, platform = process.platform, home = os.homedir()): string {
  const appData =
    platform === "darwin"
      ? path.join(home, "Library", "Application Support")
      : platform === "win32"
        ? (process.env["APPDATA"] ?? path.join(home, "AppData", "Roaming"))
        : path.join(home, ".config");
  const codeUser = path.join(appData, "Code", "User");
  switch (client) {
    case "claude-desktop":
      return path.join(appData, "Claude", "claude_desktop_config.json");
    case "cursor":
      return path.join(home, ".cursor", "mcp.json");
    case "claude-code":
      return path.join(home, ".claude.json");
    case "vscode":
      return path.join(codeUser, "mcp.json");
    case "windsurf":
      return path.join(home, ".codeium", "windsurf", "mcp_config.json");
    case "gemini-cli":
      return path.join(home, ".gemini", "settings.json");
    case "copilot-cli":
      return path.join(home, ".copilot", "mcp-config.json");
    case "kiro":
      return path.join(home, ".kiro", "settings", "mcp.json");
    case "amazon-q":
      return path.join(home, ".aws", "amazonq", "mcp.json");
    case "lm-studio":
      return path.join(home, ".lmstudio", "mcp.json");
    case "cline":
      return path.join(codeUser, "globalStorage", "saoudrizwan.claude-dev", "settings", "cline_mcp_settings.json");
    case "roo-code":
      return path.join(codeUser, "globalStorage", "rooveterinaryinc.roo-cline", "settings", "mcp_settings.json");
  }
}

export interface InitPlan {
  /** guardbee-proxy.yaml contents. */
  yaml: string;
  /** The client config rewritten to launch the proxy. */
  clientConfig: string;
  /** Server entries moved behind the proxy: config key → upstream name. */
  migrated: Record<string, string>;
  /** Entries left in the client config, and why. */
  kept: { name: string; reason: string }[];
  /** GuardBee MCP Index grade of each moved server (with `grades`). */
  graded: { name: string; grade: McpGrade | null; note: string }[];
  /** Servers below `minGrade`: neither moved nor left in the client config (the backup still has them). */
  blocked: { name: string; reason: string }[];
}

export interface InitGrades {
  index: McpIndex;
  /** Leave out servers graded below this. */
  minGrade?: McpGrade;
}

function gradeOf(grades: InitGrades, command: string | undefined, args: string[] | undefined, url: string | undefined): { grade: McpGrade | null; note: string } {
  if (url) return { grade: null, note: "remote server: the index grades published packages" };
  const target = command ? parseLaunch(command, args ?? []) : undefined;
  if (!target) return { grade: null, note: "local command: not a registry package" };
  const match = lookupMcpGrade(grades.index, target);
  if (!match) return { grade: null, note: "not in the MCP Index" };
  if (match.entry.grade === null) return { grade: null, note: match.entry.note ?? "not graded" };
  return { grade: match.entry.grade, note: `${match.entry.name}, ${match.entry.score}/100 (${match.package.identifier}@${match.package.version ?? "?"})` };
}

const PROXY_PACKAGE = "@guardbee/mcp-security-proxy";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function isProxyEntry(entry: Record<string, unknown>): boolean {
  const words = [entry["command"], ...(Array.isArray(entry["args"]) ? entry["args"] : [])].map(String);
  return words.some((word) => word.includes(PROXY_PACKAGE) || /(^|[/\\])guardbee-proxy(\.cmd)?$/.test(word));
}

/** Config keys become upstream names: letters, digits, - and single _. */
function upstreamName(key: string, taken: Set<string>): string {
  const base =
    key
      .replace(/[^A-Za-z0-9_-]+/g, "-")
      .replace(/_{2,}/g, "_")
      .replace(/^[_-]+|[_-]+$/g, "") || "server";
  let name = base;
  for (let i = 2; taken.has(name); i++) name = `${base}-${i}`;
  taken.add(name);
  return name;
}

function stringRecord(value: unknown): Record<string, string> | undefined {
  const rec = asRecord(value);
  if (!rec) return undefined;
  const out = Object.fromEntries(
    Object.entries(rec).flatMap(([k, v]) => (typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? [[k, String(v)]] : [])),
  );
  return Object.keys(out).length > 0 ? out : undefined;
}

/** The config and the object in it that lists the servers: `mcpServers`, or VS Code's `servers`. */
function readServers(text: string): { root: Record<string, unknown>; key: "mcpServers" | "servers"; servers: Record<string, unknown> | null } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    // The parser's own message can quote the file, tokens included
    throw new Error("The client config is not plain JSON. If it has comments or trailing commas, remove them first: rewriting the file would lose them");
  }
  const root = asRecord(parsed);
  if (!root) throw new Error("The client config is not a JSON object");
  const key = !asRecord(root["mcpServers"]) && asRecord(root["servers"]) ? "servers" : "mcpServers";
  return { root, key, servers: asRecord(root[key]) };
}

/** `${input:…}`, `${env:…}`, `${workspaceFolder}`: filled in by the editor, unknown to the proxy. Plain `${VAR}` works in both. */
const EDITOR_VARIABLE = /\$\{(?:[A-Za-z]+:|workspaceFolder|workspaceRoot|userHome|pathSeparator|\/)/;

/** Why moving this entry would break it or allow more than it does now; undefined when it can move. */
function mustStay(entry: Record<string, unknown>): string | undefined {
  if (EDITOR_VARIABLE.test(JSON.stringify([entry["command"], entry["args"], entry["env"], entry["url"], entry["httpUrl"], entry["serverUrl"], entry["headers"]]))) {
    return "uses a ${...} value that only this app can fill in; write the value or a plain ${VAR} instead";
  }
  if (entry["envFile"] !== undefined) return "reads its variables from envFile; put them under env instead";
  const only = entry["includeTools"] ?? entry["tools"];
  if (Array.isArray(only) && !only.includes("*")) return "allows only some of its tools; move it by hand and list them under tools.expose";
  return undefined;
}

/** Tools the user turned off for this server (Windsurf, Kiro, Roo: disabledTools; Gemini CLI: excludeTools). */
function disabledTools(entry: Record<string, unknown>): string[] {
  return ["disabledTools", "excludeTools"].flatMap((key) => (Array.isArray(entry[key]) ? (entry[key] as unknown[]).filter((tool): tool is string => typeof tool === "string" && tool !== "") : []));
}

/**
 * Work out the migration without touching the disk. stdio and Streamable HTTP
 * servers and legacy SSE servers move into the YAML; disabled entries and an existing
 * proxy entry stay.
 */
/** The sandbox runtime `init --sandbox` uses when none is named: the one this OS has built in, else a container. */
export function defaultSandboxRuntime(platform = process.platform, pathEnv = process.env["PATH"] ?? ""): SandboxRuntime {
  if (platform === "darwin") return "sandbox-exec";
  if (platform === "linux" && pathEnv.split(path.delimiter).some((dir) => dir && fs.existsSync(path.join(dir, "bwrap")))) return "bwrap";
  return "docker";
}

/** Directory arguments (a filesystem server's roots) become writable paths; the rest of the disk stays read-only. */
function sandboxFor(command: string, args: string[] | undefined, runtime: SandboxRuntime, home: string): Record<string, unknown> | undefined {
  if (/(^|[/\\])(docker|podman)(\.exe)?$/.test(command)) return undefined; // already a container
  const dirs = (args ?? []).filter((arg) => {
    if (!/^(\/|~\/|\.{1,2}\/|[A-Za-z]:\\)/.test(arg)) return false;
    const resolved = arg.startsWith("~/") ? path.join(home, arg.slice(2)) : path.resolve(arg);
    try {
      return fs.statSync(resolved).isDirectory() && resolved !== home && resolved !== path.parse(resolved).root;
    } catch {
      return false;
    }
  });
  return { runtime, ...(dirs.length ? { fs: { readWrite: dirs } } : {}) };
}

export function planInit(clientConfigText: string, yamlPath: string, auditPath: string, options: { sandbox?: SandboxRuntime; home?: string; grades?: InitGrades; client?: ClientName } = {}): InitPlan {
  const { root, key: serversKey, servers } = readServers(clientConfigText);
  if (!servers || Object.keys(servers).length === 0) throw new Error("No MCP servers found in the client config (looked for mcpServers and servers)");

  const upstreams: Record<string, UpstreamConfig> = {};
  const migrated: Record<string, string> = {};
  const kept: InitPlan["kept"] = [];
  const graded: InitPlan["graded"] = [];
  const blocked: InitPlan["blocked"] = [];
  /** With grades: record the grade; false when the server is below the minimum and must not be moved. */
  const admit = (key: string, command: string | undefined, args: string[] | undefined, url: string | undefined): boolean => {
    if (!options.grades) return true;
    const { grade, note } = gradeOf(options.grades, command, args, url);
    graded.push({ name: key, grade, note });
    const minimum = options.grades.minGrade;
    if (grade && minimum && gradeBelow(grade, minimum)) {
      blocked.push({ name: key, reason: `MCP Index grade ${grade} is below --min-grade ${minimum} (${note})` });
      return false;
    }
    return true;
  };
  const remaining: Record<string, unknown> = {};
  const taken = new Set<string>();
  const hide: string[] = [];

  for (const [key, value] of Object.entries(servers)) {
    const entry = asRecord(value);
    if (!entry) {
      remaining[key] = value;
      kept.push({ name: key, reason: "not an object" });
    } else if (isProxyEntry(entry)) {
      remaining[key] = value;
      kept.push({ name: key, reason: "already the GuardBee proxy" });
    } else if (entry["disabled"] === true) {
      remaining[key] = value;
      kept.push({ name: key, reason: "disabled" });
    } else if (mustStay(entry)) {
      remaining[key] = value;
      kept.push({ name: key, reason: mustStay(entry)! });
    } else if (typeof entry["command"] !== "string") {
      const url = [entry["httpUrl"], entry["url"], entry["serverUrl"]].find((value) => typeof value === "string") as string | undefined;
      if (!url) {
        remaining[key] = value;
        kept.push({ name: key, reason: "no command or url" });
      } else if (admit(key, undefined, undefined, url)) {
        const name = upstreamName(key, taken);
        const headers = stringRecord(entry["headers"]);
        // type: "sse" (Claude Code, VS Code, Cline), or a bare URL ending in /sse (Cursor, Claude Desktop connectors)
        const sse = entry["type"] === "sse" || entry["transportType"] === "sse" || (entry["type"] === undefined && /\/sse\/?(?:[?#]|$)/.test(url));
        upstreams[name] = { url, ...(headers ? { headers } : {}), ...(sse ? { transport: "sse" as const } : {}) };
        migrated[key] = name;
        hide.push(...disabledTools(entry).map((tool) => `${name}__${tool}`));
      }
    } else if (admit(key, entry["command"], Array.isArray(entry["args"]) ? entry["args"].map(String) : undefined, undefined)) {
      const name = upstreamName(key, taken);
      const args = Array.isArray(entry["args"]) ? entry["args"].map(String) : undefined;
      const env = stringRecord(entry["env"]);
      const sandbox = options.sandbox ? sandboxFor(entry["command"], args, options.sandbox, options.home ?? os.homedir()) : undefined;
      upstreams[name] = { command: entry["command"], ...(args?.length ? { args } : {}), ...(env ? { env } : {}), ...(sandbox ? { sandbox: sandbox as unknown as SandboxConfig } : {}) };
      migrated[key] = name;
      hide.push(...disabledTools(entry).map((tool) => `${name}__${tool}`));
    }
  }
  if (Object.keys(upstreams).length === 0) throw new Error("No MCP servers to move behind the proxy");

  const proxyKey = !("guardbee" in remaining) ? "guardbee" : "guardbee-gateway";
  // Pinned to 1.x: 0.x does not understand --config and would fail to start.
  remaining[proxyKey] = {
    ...(serversKey === "servers" ? { type: "stdio" } : {}),
    // Copilot CLI wants both fields on every local server
    ...(options.client === "copilot-cli" ? { type: "local", tools: ["*"] } : {}),
    command: "npx",
    args: ["-y", `${PROXY_PACKAGE}@^1`, "--config", yamlPath],
  };

  const yaml =
    "# GuardBee MCP gateway — generated by `guardbee-proxy init`.\n" +
    "# Tools appear to the agent as <upstream>__<tool>. Check a change with `guardbee-proxy validate --config <this file>`.\n" +
    "# env and header values were copied from the client config; move secrets to ${VAR} references where you can.\n" +
    (options.sandbox
      ? `# stdio servers run in a ${options.sandbox} sandbox: read-only disk, credentials hidden, no host environment.\n` +
        "# List what a server needs under sandbox.fs.readWrite and sandbox.env; check with `guardbee-proxy validate`.\n"
      : "") +
    toYaml({
      version: 1,
      upstreams,
      ...(hide.length ? { tools: { hide } } : {}),
      taint: { mode: "strict" },
      audit: { sink: "file", filePath: auditPath },
    });

  return {
    yaml,
    clientConfig: JSON.stringify({ ...root, [serversKey]: remaining }, null, 2) + "\n",
    migrated,
    kept,
    graded,
    blocked,
  };
}

export interface InitOptions {
  clientConfigPath: string;
  client?: ClientName;
  yamlPath: string;
  dryRun?: boolean;
  force?: boolean;
  now?: Date;
  /** Put stdio servers in this sandbox runtime. */
  sandbox?: SandboxRuntime;
  /** Show MCP Index grades; leave out servers below minGrade. */
  grades?: InitGrades;
}

export interface InitResult extends InitPlan {
  backupPath?: string;
}

/**
 * What this run left outside the proxy, in the audit log the proxy will write
 * to: `guardbee-proxy report` lists the servers of the latest run, so a server
 * that bypasses the policy shows up in the report and not only in a terminal.
 */
function recordInventory(auditPath: string, plan: InitPlan, now: Date): void {
  const ts = now.toISOString();
  const run = `init-${ts}`;
  const outside = [
    ...plan.kept.filter((entry) => entry.reason !== "already the GuardBee proxy"),
    ...plan.blocked.map((entry) => ({ name: entry.name, reason: `left out by --min-grade: ${entry.reason}` })),
  ];
  appendAuditEventsSync(auditPath, [
    { ts, type: "warn", ruleId: "init:inventory", sessionId: run, reason: `init moved ${Object.keys(plan.migrated).length} servers behind the proxy; ${outside.length} left outside it` },
    ...outside.map((entry) => ({ ts, type: "warn" as const, ruleId: "bypass:unprotected", sessionId: run, server: entry.name, reason: entry.reason })),
  ]);
}

/** Write the YAML (mode 0600, it may hold tokens), back up the client config, then rewrite it. */
export function runInit(options: InitOptions): InitResult {
  const clientPath = path.resolve(options.clientConfigPath);
  const yamlPath = path.resolve(options.yamlPath);
  const auditPath = path.join(path.dirname(yamlPath), "guardbee-audit.jsonl");
  if (!fs.existsSync(clientPath)) throw new Error(`Client config not found: ${clientPath}`);
  if (fs.existsSync(yamlPath) && !options.force && !options.dryRun) {
    throw new Error(`${yamlPath} already exists; pass --force to overwrite it, or --out <another file> to keep both (one per app)`);
  }

  const plan = planInit(fs.readFileSync(clientPath, "utf8"), yamlPath, auditPath, { ...(options.sandbox ? { sandbox: options.sandbox } : {}), ...(options.grades ? { grades: options.grades } : {}), ...(options.client ? { client: options.client } : {}) });
  if (options.dryRun) return plan;

  const stamp = (options.now ?? new Date()).toISOString().replace(/[:.]/g, "-");
  const backupPath = `${clientPath}.guardbee-backup-${stamp}`;
  fs.mkdirSync(path.dirname(yamlPath), { recursive: true });
  fs.writeFileSync(yamlPath, plan.yaml, { mode: 0o600 });
  fs.chmodSync(yamlPath, 0o600); // `mode` only applies when the file is created; --force may overwrite a wider one

  fs.copyFileSync(clientPath, backupPath);
  // The backup keeps every server's env and headers (tokens included): readable by its owner only
  fs.chmodSync(backupPath, 0o600);
  fs.writeFileSync(clientPath, plan.clientConfig);
  recordInventory(auditPath, plan, options.now ?? new Date());
  return { ...plan, backupPath };
}

export interface UndoResult {
  /** The client config with its own servers back. */
  clientConfig: string;
  /** Servers put back from the backup. */
  restored: string[];
  backupPath: string;
}

/**
 * The backup's servers back in, the proxy entry out. Everything else stays as
 * it is now: a client writes other settings to the same file, and servers may
 * have been added since.
 */
export function planUndo(currentText: string, backupText: string): Pick<UndoResult, "clientConfig" | "restored"> {
  const { root, key, servers } = readServers(currentText);
  const backup = readServers(backupText);
  const now = servers ?? {};
  const before = backup.servers ?? {};
  const isProxy = (value: unknown) => {
    const entry = asRecord(value);
    return entry !== null && isProxyEntry(entry);
  };
  if (!Object.values(now).some(isProxy)) throw new Error("This client config does not start the GuardBee proxy: there is nothing to undo");
  const has = (object: object, name: string) => Object.prototype.hasOwnProperty.call(object, name);
  const restored: string[] = [];
  const merged: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(before)) {
    // init may have given the proxy the name of a server it moved
    const keep = has(now, name) && (!isProxy(now[name]) || isProxy(value));
    merged[name] = keep ? now[name] : value;
    if (!keep) restored.push(name);
  }
  for (const [name, value] of Object.entries(now)) if (!has(merged, name) && !isProxy(value)) merged[name] = value;
  return { clientConfig: JSON.stringify({ ...root, [servers ? key : backup.key]: merged }, null, 2) + "\n", restored };
}

/** Undo the latest `init` of a client config, from the backup it made. The backup is kept, renamed so the next undo takes the one before. */
export function runUndo(options: { clientConfigPath: string; dryRun?: boolean }): UndoResult {
  const clientPath = path.resolve(options.clientConfigPath);
  if (!fs.existsSync(clientPath)) throw new Error(`Client config not found: ${clientPath}`);
  const prefix = `${path.basename(clientPath)}.guardbee-backup-`;
  // The stamp is an ISO time, so the names sort by age
  const latest = fs.readdirSync(path.dirname(clientPath)).filter((name) => name.startsWith(prefix)).sort().pop();
  if (!latest) throw new Error(`No backup made by init next to ${clientPath}`);
  const backupPath = path.join(path.dirname(clientPath), latest);
  const plan = planUndo(fs.readFileSync(clientPath, "utf8"), fs.readFileSync(backupPath, "utf8"));
  if (options.dryRun) return { ...plan, backupPath };
  fs.writeFileSync(clientPath, plan.clientConfig);
  const used = path.join(path.dirname(clientPath), latest.replace(".guardbee-backup-", ".guardbee-restored-"));
  fs.renameSync(backupPath, used);
  return { ...plan, backupPath: used };
}
