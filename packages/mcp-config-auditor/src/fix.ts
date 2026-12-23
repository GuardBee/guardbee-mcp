import { chmodSync, copyFileSync, readFileSync, renameSync, statSync, writeFileSync } from "fs";
import { parseLaunch } from "@guardbee/guard-core";
import { isPinnedVersion, jsonErrorMessage } from "./parseConfig.js";

export interface FixOptions {
  registry?: string;
  pypiIndex?: string;
  timeoutMs?: number;
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
}

export interface FixChange {
  server: string;
  kind: "pin" | "auto_approve";
  before: string;
  after: string;
}

export interface FixPlan {
  /** The file with the changes made; the same text when there are none. */
  text: string;
  changes: FixChange[];
  /** What was found but needs a person, and why. */
  skipped: Array<{ server: string; reason: string }>;
}

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

const TAG = /^[a-z][a-z0-9._-]*$/i;
const RELEASE = /^\d+\.\d+(?:\.\d+)*[0-9A-Za-z.+-]*$/;

async function currentVersion(ecosystem: "npm" | "pypi", name: string, tag: string, options: FixOptions): Promise<string> {
  const given = ecosystem === "npm" ? (options.registry ?? "https://registry.npmjs.org") : (options.pypiIndex ?? "https://pypi.org");
  const base = given.endsWith("/") ? given.slice(0, -1) : given;
  const url = ecosystem === "npm" ? `${base}/${encodeURIComponent(name)}/${encodeURIComponent(tag)}` : `${base}/pypi/${encodeURIComponent(name)}/json`;
  const response = await (options.fetch ?? fetch)(url, { signal: AbortSignal.timeout(options.timeoutMs ?? 15_000) });
  if (!response.ok) throw new Error(`the registry answered HTTP ${response.status}`);
  const body = record(await response.json());
  const version = ecosystem === "npm" ? body?.["version"] : record(body?.["info"])?.["version"];
  if (typeof version !== "string" || !RELEASE.test(version)) throw new Error("the registry gave no version");
  return version;
}

/** The launch argument with its version pinned, or why it cannot be. */
async function pin(command: string, args: string[], options: FixOptions): Promise<{ index: number; value: string } | { reason: string } | null> {
  const target = parseLaunch(command, args);
  if (!target || (target.ecosystem !== "npm" && target.ecosystem !== "pypi")) return null;
  const { ecosystem, name, argIndex } = target;
  // npm gives "1.2.3", "latest" or a range; PyPI may keep its operator ("==1.2.3")
  const version = target.spec.replace(/^==/, "") || null;
  if (isPinnedVersion(version)) return null;
  if (version && !(ecosystem === "npm" ? TAG.test(version) : version === "latest")) return { reason: `${name}: "${version}" is a version range; choose the exact version yourself` };
  const arg = args[argIndex]!;
  if (ecosystem === "pypi" && arg.includes("[")) return { reason: `${name}: has extras; choose the exact version yourself` };
  let exact: string;
  try {
    exact = await currentVersion(ecosystem, name, version ?? "latest", options);
  } catch (err) {
    return { reason: `${name}: ${err instanceof Error ? err.message : String(err)}` };
  }
  // The scan accepts x.y.z only; writing anything else would leave the finding in place
  if (!isPinnedVersion(exact)) return { reason: `${name}: the current version ${exact} is not in x.y.z form` };
  const prefix = arg.startsWith("--package=") ? "--package=" : "";
  // uvx takes name@version as its tool, and name==version after --from
  const separator = ecosystem === "pypi" && args[argIndex - 1] === "--from" ? "==" : "@";
  return { index: argIndex, value: `${prefix}${name}${separator}${exact}` };
}

function narrowed(value: unknown): unknown[] | null {
  if (value === true || value === "*") return [];
  if (Array.isArray(value) && value.includes("*")) return value.filter((item) => item !== "*");
  return null;
}

/** Works out the safe, mechanical fixes for a JSON client config. Reads nothing but the registry. */
export async function planFix(text: string, options: FixOptions = {}): Promise<FixPlan> {
  let root: Record<string, unknown> | null;
  try {
    root = record(JSON.parse(text));
  } catch (err) {
    throw new Error(`${jsonErrorMessage(err)}. A file with comments has to be fixed by hand: rewriting it would drop them.`);
  }
  if (!root) throw new Error("Config root is not a JSON object");
  const maps = [record(root["mcpServers"]), record(root["servers"]), record(record(root["mcp"])?.["servers"])].filter((map) => map !== null);
  if (maps.length === 0) throw new Error("No mcpServers, servers, or mcp.servers object found");

  const changes: FixChange[] = [];
  const skipped: FixPlan["skipped"] = [];
  for (const map of maps) {
    for (const [server, value] of Object.entries(map)) {
      const entry = record(value);
      if (!entry) continue;
      for (const key of ["autoApprove", "alwaysAllow"]) {
        const names = narrowed(entry[key]);
        if (!names) continue;
        changes.push({ server, kind: "auto_approve", before: `${key}: ${JSON.stringify(entry[key])}`, after: `${key}: ${JSON.stringify(names)}` });
        entry[key] = names;
      }
      const args = entry["args"];
      if (typeof entry["command"] !== "string" || !Array.isArray(args) || !args.every((arg) => typeof arg === "string")) continue;
      const pinned = await pin(entry["command"], args as string[], options);
      if (pinned && "reason" in pinned) skipped.push({ server, reason: pinned.reason });
      else if (pinned) {
        changes.push({ server, kind: "pin", before: args[pinned.index] as string, after: pinned.value });
        args[pinned.index] = pinned.value;
      }
    }
  }
  if (changes.length === 0) return { text, changes, skipped };
  const indent = /^[{[]\r?\n([ \t]+)/.exec(text.trimStart())?.[1] ?? "  ";
  return { text: JSON.stringify(root, null, indent) + (/\n$/.test(text) ? "\n" : ""), changes, skipped };
}

/** Writes a plan: a backup readable by its owner only, then the new file in one step with the old one's mode. */
export function applyFix(file: string, plan: FixPlan, original: string, now = new Date()): string {
  if (readFileSync(file, "utf8") !== original) throw new Error(`${file} changed while the fix was being prepared; run the command again`);
  const { mode } = statSync(file);
  const backup = `${file}.guardbee-backup-${now.toISOString().replace(/[:.]/g, "-")}`;
  copyFileSync(file, backup);
  chmodSync(backup, 0o600);
  const temporary = `${file}.guardbee-tmp-${process.pid}`;
  writeFileSync(temporary, plan.text, { mode: mode & 0o777 });
  renameSync(temporary, file);
  return backup;
}
