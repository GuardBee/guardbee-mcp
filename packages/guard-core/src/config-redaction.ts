/**
 * Secret removal for MCP server configurations: what an inventory, a lock
 * file or a config digest may keep of a command line, a URL or an
 * environment. Shared by the config auditor and the proxy, so both see the
 * same redacted values and compute the same `guardbee-lock.json` digest.
 */

/** Provider token formats a configuration value is taken for a secret by. */
export const CONFIG_TOKEN_PATTERNS: readonly RegExp[] = [
  /sk-ant-[A-Za-z0-9_-]{8,}/,
  /sk-[A-Za-z0-9]{16,}/,
  /ghp_[A-Za-z0-9]{20,}/,
  /github_pat_[A-Za-z0-9_]{20,}/,
  /glpat-[A-Za-z0-9_-]{8,}/,
  /AKIA[0-9A-Z]{16}/,
  /xox[baprs]-[A-Za-z0-9-]{8,}/,
  /AIza[0-9A-Za-z\-_]{20,}/,
];

const SENSITIVE_KEY = /(?:api[_-]?key|secret|token|password|passwd|credential|private[_-]?key)/i;
const PLACEHOLDER =
  /^(?:\$\{[^}]+\}|changeme|your[-_].*|example|placeholder|xxx+|todo|<.*>|dummy|test|false|true|null|undefined|redacted|\*+)$/i;

/** The marker a removed value is replaced with. */
export const REDACTED = "[redacted]";

/** Whether a value has a provider token's format. A placeholder such as `${VAR}` never does. */
export function looksLikeSecret(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || PLACEHOLDER.test(trimmed)) return false;
  return CONFIG_TOKEN_PATTERNS.some((re) => re.test(trimmed));
}

/** Whether an environment value is a secret: a token format, or a long value under a name such as `*_TOKEN`. */
export function sensitiveEnvValue(key: string, value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || PLACEHOLDER.test(trimmed)) return false;
  if (looksLikeSecret(trimmed)) return true;
  if (!SENSITIVE_KEY.test(key)) return false;
  if (trimmed.length < 12) return false;
  if (/^https?:\/\//i.test(trimmed)) return false;
  return true;
}

const SECRET_FLAG = /^--?(?:api[-_]?key|token|access[-_]?token|secret|password|passwd|auth|bearer|key|private[-_]?key|client[-_]?secret)$/i;
/** `--x-token=` or `API_KEY=`, at the start of an argument or after a space or a shell separator. */
const SECRET_ASSIGN = /(?<=^|[\s;&|(])(?:--?[\w-]*(?:key|token|secret|password|passwd|auth)[\w-]*=|[A-Z][A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD)[A-Z0-9_]*=)/gi;
/** A secret flag and the spaces after it, inside a longer text such as a shell's code. */
const SECRET_FLAG_IN_TEXT = new RegExp(`(?<=^|[\\s;&|(])${SECRET_FLAG.source.slice(1, -1)}[ \\t]+`, "gi");
const URL_VALUE = /^[a-z][a-z0-9+.-]*:\/\//i;

/**
 * Characters a redacted value may hold and still be held to a lock: a change
 * between two such values cannot add a word, a path or a shell construct, so
 * a digest that does not see the value still sees everything that runs.
 */
const PLAIN_VALUE = /^[A-Za-z0-9_+=:@,.][A-Za-z0-9_+=:@,.-]*$/;
/**
 * A redacted environment value that is held to a lock: one token with no
 * space, quote, `$`, backtick or shell operator. An environment value is not
 * read as options or words, so `/`, `+`, `!`, `#`, `%` and `*`, common in
 * keys and passwords, cannot turn it into a command such as `node -e …`.
 */
const PLAIN_ENV_VALUE = /^[^\s'"`$;|&<>()\\\u0000-\u001f\u007f]+$/;
/** Characters that continue a word or a path: a redacted value next to one is part of a longer name. */
const WORD_CHAR = /[A-Za-z0-9_.\-/\\~$]/;

/** A value redaction removed from an argument. */
export interface RemovedValue {
  /** The index of the argument it was in. */
  arg: number;
  /**
   * Whether a change to the value cannot change what runs: it is one plain
   * token, without spaces, quotes, paths or shell characters, and stands
   * alone, not inside a longer word or path.
   */
  plain: boolean;
}

/** Launch arguments as a lock records them, and what was taken out of them. */
export interface RedactedArgs {
  args: string[];
  /** One item per value replaced by `[redacted]`. The values themselves are never kept. */
  removed: RemovedValue[];
}

interface Span {
  start: number;
  end: number;
}

const isReference = (value: string) => PLACEHOLDER.test(value.trim());

/** Where a value starts at `start`: a quoted value up to its closing quote, otherwise one token up to the next space. */
function valueEnd(text: string, start: number): number {
  const quote = text[start];
  if (quote === '"' || quote === "'") {
    const close = text.indexOf(quote, start + 1);
    if (close !== -1) return close + 1;
  }
  let end = start;
  while (end < text.length && !/\s/.test(text[end]!)) end++;
  return end;
}

/** The value of each `NAME=` or `--x-token=` assignment in `text`, and of each `--token <value>`; a `${VAR}` reference or a URL is left to the other rules. */
function assignmentSpans(text: string): Span[] {
  const spans: Span[] = [];
  for (const match of [...text.matchAll(SECRET_ASSIGN), ...text.matchAll(SECRET_FLAG_IN_TEXT)]) {
    const start = match.index + match[0].length;
    const end = valueEnd(text, start);
    const value = text.slice(start, end).replace(/^(["'])(.*)\1$/s, "$2");
    if (end === start || isReference(value) || URL_VALUE.test(value)) continue;
    spans.push({ start, end });
  }
  return spans;
}

/** The password of each scheme://user:password@host, scanned without a backtracking regex. */
function urlPasswordSpans(text: string): Span[] {
  const spans: Span[] = [];
  for (let at = text.indexOf("://"); at >= 0; at = text.indexOf("://", at + 3)) {
    const authority = at + 3;
    let end = authority;
    while (end < text.length && !"/@ \t\n".includes(text[end]!)) end++;
    if (text[end] !== "@") continue;
    const colon = text.indexOf(":", authority);
    if (colon < 0 || colon >= end || colon === authority) continue;
    if (isReference(text.slice(colon + 1, end))) continue;
    spans.push({ start: colon + 1, end });
  }
  return spans;
}

const TOKEN_PATTERNS_GLOBAL = CONFIG_TOKEN_PATTERNS.map((pattern) => new RegExp(pattern.source, "g"));

/** Every provider token format in `text`. */
function tokenSpans(text: string): Span[] {
  const spans: Span[] = [];
  for (const pattern of TOKEN_PATTERNS_GLOBAL) {
    for (const match of text.matchAll(pattern)) spans.push({ start: match.index, end: match.index + match[0].length });
  }
  return spans;
}

/** Spans in order, an overlapping or touching pair merged into one. */
function merged(spans: Span[]): Span[] {
  const sorted = [...spans].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Span[] = [];
  for (const span of sorted) {
    const last = out[out.length - 1];
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end);
    else out.push({ ...span });
  }
  return out;
}

/** `text` with each span replaced by `[redacted]`, and whether each removed value is plain. */
function replaceSpans(text: string, spans: Span[]): { text: string; plain: boolean[] } {
  let out = "";
  let from = 0;
  const plain: boolean[] = [];
  for (const { start, end } of merged(spans)) {
    const before = start > 0 ? text[start - 1]! : "";
    const after = end < text.length ? text[end]! : "";
    plain.push(PLAIN_VALUE.test(text.slice(start, end)) && !WORD_CHAR.test(before) && !WORD_CHAR.test(after));
    out += `${text.slice(from, start)}${REDACTED}`;
    from = end;
  }
  return { text: out + text.slice(from), plain };
}

/** A text with its secret values removed: assignments to secret names, URL passwords and provider token formats. */
function redactText(text: string): { text: string; plain: boolean[] } {
  return replaceSpans(text, [...assignmentSpans(text), ...urlPasswordSpans(text), ...tokenSpans(text)]);
}

/**
 * Launch arguments with secret values replaced by `[redacted]`, and the
 * list of what was replaced. Only the value itself is replaced, so the rest
 * of an argument stays visible: the argument after a secret flag, the value
 * of `--token=…` or `API_KEY=…` up to the next space or its closing quote, a
 * provider token format, a URL password. A `${VAR}` reference is kept.
 */
export function redactLaunchArgs(args: readonly string[]): RedactedArgs {
  const removed: RemovedValue[] = [];
  const out = args.map((arg, index) => {
    if (index > 0 && SECRET_FLAG.test(args[index - 1]!) && !isReference(arg) && !URL_VALUE.test(arg.trim()) && arg !== "") {
      removed.push({ arg: index, plain: PLAIN_VALUE.test(arg) });
      return REDACTED;
    }
    const redacted = redactText(arg);
    for (const plain of redacted.plain) removed.push({ arg: index, plain });
    return redacted.text;
  });
  return { args: out, removed };
}

/** Launch arguments with secret values replaced by `[redacted]`, as `redactLaunchArgs` gives them. */
export function redactArgs(args: readonly string[]): string[] {
  return redactLaunchArgs(args).args;
}

/** Scheme, host, port and path; credentials dropped, query values hidden. */
export function sanitizeUrl(raw: string): string {
  try {
    const url = new URL(raw);
    url.username = "";
    url.password = "";
    for (const key of [...url.searchParams.keys()]) url.searchParams.set(key, "…");
    url.hash = "";
    return url.toString();
  } catch {
    return "[unparseable url]";
  }
}

/** A field value as a digest may hold it, and whether each value taken out of it was plain. */
export interface RedactedField {
  value: unknown;
  plain: boolean[];
}

/**
 * A value of a field of a server's entry other than the launch fields, such
 * as `cwd`, `headersHelper` or a field no client is known for, as a digest
 * may hold it. A string under a secret name such as `apiKey` is replaced as a
 * whole; a URL loses its user info, query values and fragment; any other
 * string keeps all but its secret values, as an argument does. Arrays and
 * tables are walked, their keys kept. A date is held as its ISO text and a
 * number that JSON cannot hold as its text.
 */
export function redactFieldValue(value: unknown, key = ""): RedactedField {
  if (typeof value === "string") {
    if (SENSITIVE_KEY.test(key) && value.trim() !== "" && !isReference(value)) return { value: REDACTED, plain: [PLAIN_VALUE.test(value)] };
    const out = URL_VALUE.test(value) ? envUrl(value) : redactText(value);
    return { value: out.text, plain: out.plain };
  }
  if (typeof value === "number") return { value: Number.isFinite(value) ? value : String(value), plain: [] };
  if (typeof value === "bigint") return { value: String(value), plain: [] };
  if (value instanceof Date) return { value: Number.isNaN(value.getTime()) ? String(value) : value.toISOString(), plain: [] };
  if (Array.isArray(value)) {
    const items = value.map((item) => redactFieldValue(item, key));
    return { value: items.map((item) => item.value), plain: items.flatMap((item) => item.plain) };
  }
  if (value !== null && typeof value === "object") {
    const plain: boolean[] = [];
    const out: Record<string, unknown> = {};
    for (const [name, item] of Object.entries(value)) {
      const redacted = redactFieldValue(item, name);
      Object.defineProperty(out, name, { value: redacted.value, enumerable: true, writable: true, configurable: true });
      plain.push(...redacted.plain);
    }
    return { value: out, plain };
  }
  if (typeof value === "boolean" || value === null) return { value, plain: [] };
  // undefined, a function or a symbol has no JSON form
  return { value: String(value), plain: [] };
}

/**
 * Environment variables that change what a server runs, where it installs
 * from or where it connects. Every variable's value is in the digest, but a
 * secret removed from one of these could change what runs, so a live start
 * is refused then: loader and search paths, the settings of npm, npx, pip, uv,
 * Python, Node.js, Deno, Bun, git, the JVM, .NET, Perl, Ruby and Cargo,
 * the install prefix, the home and config directories, proxies, CA bundles
 * and the OpenSSL config, shell start-up files, and endpoints by the usual
 * name suffixes. `*` stands for any characters; case is ignored. docs/lockfile.md
 * lists the same names, and a test keeps the two in step.
 */
export const BEHAVIOR_ENV_NAMES: readonly string[] = [
  "PATH",
  "LD_*",
  "DYLD_*",
  "GCONV_PATH",
  "NODE_*",
  "npm_config_*",
  "NPM_CONFIG_*",
  "COREPACK_*",
  "PYTHON*",
  "PIP_*",
  "UV_*",
  "DENO_*",
  "BUN_*",
  "GIT_*",
  "JAVA_TOOL_OPTIONS",
  "JDK_JAVA_OPTIONS",
  "_JAVA_OPTIONS",
  "CLASSPATH",
  "DOTNET_*",
  "CORECLR_*",
  "COMPlus_*",
  "PERL5*",
  "PERLLIB",
  "RUBY*",
  "GEM_*",
  "BUNDLE_*",
  "CARGO_*",
  "PREFIX",
  "HOME",
  "USERPROFILE",
  "XDG_*",
  "BASH_ENV",
  "ENV",
  "ZDOTDIR",
  "SSL_CERT_*",
  "OPENSSL_*",
  "REQUESTS_CA_BUNDLE",
  "CURL_CA_BUNDLE",
  "NO_PROXY",
  "*_PROXY",
  "*_URL",
  "*_URI",
  "*_HOST",
  "*_ENDPOINT",
  "*_BASE",
];

const BEHAVIOR_ENV = new RegExp(`^(?:${BEHAVIOR_ENV_NAMES.map((name) => name.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")).join("|")})$`, "is");

/** Whether a variable steers a launch, so that removing a secret from its value must refuse a live start. */
export function behaviorEnvName(name: string): boolean {
  return BEHAVIOR_ENV.test(name);
}

/**
 * A URL value with its user info, query values and fragment hidden, as
 * written otherwise: it is not parsed and normalized, so two values a
 * program could read differently never give one digest. A `${VAR}` query
 * value is kept.
 */
function envUrl(raw: string): { text: string; plain: boolean[] } {
  const spans: Span[] = [];
  const authority = raw.indexOf("://") + 3;
  let end = authority;
  while (end < raw.length && !"/?#".includes(raw[end]!)) end++;
  const at = raw.lastIndexOf("@", end - 1);
  if (at >= authority && !isReference(raw.slice(authority, at))) spans.push({ start: authority, end: at });
  const hash = raw.indexOf("#", end);
  const query = raw.indexOf("?", end);
  if (query !== -1 && (hash === -1 || query < hash)) {
    const stop = hash === -1 ? raw.length : hash;
    for (let from = query + 1; from <= stop; ) {
      const next = raw.indexOf("&", from);
      const pairEnd = next === -1 || next > stop ? stop : next;
      const equals = raw.indexOf("=", from);
      if (equals !== -1 && equals < pairEnd && pairEnd > equals + 1 && !isReference(raw.slice(equals + 1, pairEnd))) spans.push({ start: equals + 1, end: pairEnd });
      from = pairEnd + 1;
    }
  }
  if (hash !== -1 && hash + 1 < raw.length) spans.push({ start: hash + 1, end: raw.length });
  return replaceSpans(raw, [...spans, ...tokenSpans(raw)]);
}

/** The environment of a configuration as a digest holds it, and what was partly or wholly removed from it. */
export interface EnvDigest {
  values: Record<string, string>;
  /**
   * One entry per variable whose value went into `values` redacted, sorted by
   * name: a change to what was removed does not show in a digest. `plain` is
   * true when what was removed cannot change what runs; a live start is
   * refused when it is not. A value removed whole is plain when it has no
   * space, quote, `$`, backtick, backslash or shell operator. A token removed
   * from a longer value is plain as in an argument.
   */
  removed: { name: string; plain: boolean }[];
}

/**
 * The values of every variable in `env`, as a digest may hold them: a URL
 * without its user info, query values and fragment, a value that looks like
 * a secret as `[redacted]`, anything else as written, with URL passwords and
 * provider tokens removed. A value is not trimmed or normalized. `${VAR}`
 * references stay unresolved, so the digest is the same on every machine.
 * Names are sorted, so the order of `env` does not matter. No name is left
 * out: a variable that no rule knows is covered like any other.
 */
export function envDigestValues(env: Readonly<Record<string, string>>): EnvDigest {
  const kept = new Map<string, string>();
  const removed: { name: string; plain: boolean }[] = [];
  for (const name of Object.keys(env).sort(compareNames)) {
    const value = env[name]!;
    if (digestSecret(name, value)) {
      kept.set(name, REDACTED);
      removed.push({ name, plain: PLAIN_ENV_VALUE.test(value) });
      continue;
    }
    const out = URL_VALUE.test(value) ? envUrl(value) : redactText(value);
    kept.set(name, out.text);
    if (out.plain.length > 0) removed.push({ name, plain: out.plain.every(Boolean) });
  }
  return { values: Object.fromEntries(kept), removed };
}

/** Name parts that mark a secret wherever they stand, as the start of the part: `DB_PASSWORD`, `GH_TOKENS`, `AWS_SECRET_ACCESS_KEY`. */
const SECRET_PARTS = ["secret", "token", "credential", "creds", "password", "passwd", "passphrase", "passcode", "apikey", "privatekey", "jwt", "bearer"];
/** Name parts that mark a secret as the last part of the name: `ENCRYPTION_KEY`, `DB_PASS`, `MYSQL_PWD`, `SMTP_PW`, `REDIS_AUTH`, `HASH_SALT`. */
const SECRET_LAST_PARTS = ["key", "pass", "pwd", "pw", "auth", "salt", "pin"];
/** Name parts that mark a secret as the start of the first part of the name: `SESSION_ID`, `COOKIE_JAR`. */
const SECRET_FIRST_PARTS = ["session", "cookie"];

/**
 * Whether the value of the environment variable `name` is held back from the
 * digest as a secret. The name is split into parts at `_`, `-` and `.`, case
 * ignored, so `KEYBOARD_LAYOUT` is not a secret name and `ENCRYPTION_KEY` is.
 * It is one when a part starts with one of `SECRET_PARTS`, when the last part
 * is one of `SECRET_LAST_PARTS`, when the first part starts with one of
 * `SECRET_FIRST_PARTS`, or when it holds `api_key`, `secret`, `token`,
 * `password`, `passwd`, `credential` or `private_key` anywhere, as
 * `sensitiveEnvValue` reads names. docs/lockfile.md states the same rule.
 */
export function digestSecretName(name: string): boolean {
  if (SENSITIVE_KEY.test(name)) return true;
  const parts = name.toLowerCase().split(/[_.-]+/).filter((part) => part !== "");
  if (parts.length === 0) return false;
  return (
    parts.some((part) => SECRET_PARTS.some((secret) => part.startsWith(secret))) ||
    SECRET_LAST_PARTS.includes(parts[parts.length - 1]!) ||
    SECRET_FIRST_PARTS.some((secret) => parts[0]!.startsWith(secret))
  );
}

/** A path on the host: absolute, from the home directory, relative with `./` or `../`, or after a `${VAR}`. It names where a secret is, and is not one. */
const PATH_VALUE = /^(?:\/|~[\\/]|\.\.?[\\/]|[A-Za-z]:[\\/]|\$\{[^}]+\}[\\/])\S*$/;

/**
 * A secret for the digest: a token format, or any value under a secret name,
 * short ones too, since the hash of a short secret gives it away. A URL is
 * cut by `envUrl` instead, and a path without spaces, such as the key file
 * in `GOOGLE_APPLICATION_CREDENTIALS`, goes in as written.
 */
function digestSecret(name: string, value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === "" || PLACEHOLDER.test(trimmed)) return false;
  if (looksLikeSecret(trimmed)) return true;
  return digestSecretName(name) && !/^https?:\/\//i.test(trimmed) && !PATH_VALUE.test(trimmed);
}

function compareNames(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
