import { readFileSync } from "fs";
import type { SecretPattern } from "./patterns.js";
import { SECRET_PATTERNS } from "./patterns.js";

const SEVERITIES = ["critical", "high", "medium", "low"] as const;
const KEYS = new Set(["id", "name", "pattern", "flags", "severity", "allowlist"]);

/**
 * Rules of the user's own, from a JSON file: `[{ id, pattern, severity?, name?, flags?, allowlist? }]`.
 * A mistake in the file throws: a rule that is silently dropped would look like a clean scan.
 */
export function parseCustomRules(text: string): SecretPattern[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("the rules file is not valid JSON");
  }
  if (!Array.isArray(parsed)) throw new Error("the rules file must hold a list: [{ \"id\": \"...\", \"pattern\": \"...\" }]");
  const taken = new Set([...SECRET_PATTERNS.map((rule) => rule.id), "high_entropy_secret"]);
  return parsed.map((entry: unknown, i) => {
    const at = `rule ${i + 1}`;
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new Error(`${at} is not an object`);
    const rule = entry as Record<string, unknown>;
    const unknown = Object.keys(rule).find((key) => !KEYS.has(key));
    if (unknown) throw new Error(`${at}: unknown field "${unknown}"`);
    const { id, pattern, name = id, severity = "high", flags = "", allowlist = [] } = rule;
    if (typeof id !== "string" || !/^[a-z0-9][a-z0-9_-]*$/i.test(id)) throw new Error(`${at}: "id" must be letters, digits, - and _`);
    if (taken.has(id)) throw new Error(`${at}: the id "${id}" is already used`);
    taken.add(id);
    if (typeof name !== "string") throw new Error(`${id}: "name" must be text`);
    if (typeof pattern !== "string" || !pattern) throw new Error(`${id}: "pattern" must be a regular expression`);
    if (!SEVERITIES.includes(severity as never)) throw new Error(`${id}: "severity" is ${SEVERITIES.join(", ")}`);
    if (typeof flags !== "string" || /[^imsu]/.test(flags)) throw new Error(`${id}: "flags" may hold i, m, s and u`);
    if (!Array.isArray(allowlist) || allowlist.some((item) => typeof item !== "string")) throw new Error(`${id}: "allowlist" must be a list of regular expressions`);
    const compile = (source: string, withFlags: string): RegExp => {
      try {
        return new RegExp(source, withFlags);
      } catch (err) {
        throw new Error(`${id}: ${err instanceof Error ? err.message : String(err)}`);
      }
    };
    const compiled = compile(pattern, `${flags}g`);
    // An empty match would never advance
    if (compile(pattern, flags).test("")) throw new Error(`${id}: the pattern matches empty text`);
    return {
      id,
      name,
      pattern: compiled,
      severity: severity as SecretPattern["severity"],
      allowlist: (allowlist as string[]).map((source) => compile(source, flags)),
      // What to ignore is the user's to say, in allowlist: "ACME-12345678" matches their pattern, so it is reported
      skipPlaceholderCheck: true,
    };
  });
}

export function loadCustomRules(file: string): SecretPattern[] {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    throw new Error(`Cannot read the rules file: ${file}`);
  }
  try {
    return parseCustomRules(text);
  } catch (err) {
    throw new Error(`${file}: ${err instanceof Error ? err.message : String(err)}`);
  }
}
