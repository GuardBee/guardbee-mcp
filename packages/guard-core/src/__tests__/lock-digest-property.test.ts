import { describe, expect, it } from "vitest";
import { digestSecretName } from "../config-redaction.js";
import { lockedServerConfig, type ServerLaunchConfig } from "../lockfile.js";

/**
 * The configuration digest leaves secret values out, so a change to such a
 * value does not show in it. This test looks for any other change that does
 * not show: random stdio configurations, each changed in one random place.
 * A configuration holds the launch fields and other fields of its entry,
 * known ones such as `cwd` and `headersHelper` and random unknown ones,
 * nested in arrays and tables too.
 *
 * - A change to a part that is not a secret value must change the digest.
 * - A change to a secret value must change the digest, or make the
 *   configuration one that is never started to be checked (`liveRefusal`),
 *   or keep the value one plain token: letters, digits and `_+=:@,.-`, which
 *   can only be another secret, never another command, word or path. The
 *   whole value of an environment variable with a secret name may also hold
 *   any other character but whitespace, a quote, `$`, a backtick, a
 *   backslash and `;|&<>()`: it is not read as options or words.
 *
 * Seeded, so a failure names the seed and the case that shows it.
 */

/** mulberry32: small, fast and the same on every platform. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Kind =
  /** In the digest as written. */
  | "visible"
  /** A secret value standing alone: after a secret flag or `NAME=`, a whole token, a URL password. */
  | "secret"
  /** A secret value inside a longer word or path, which can never be held to a lock. */
  | "embedded";

interface Segment {
  kind: Kind;
  text: string;
}

/** A configuration as segments, so a change can be made to one part and told apart from the rest. */
interface Shape {
  command: Segment[];
  args: Segment[][];
  /** Name segments, then value segments; values of any variable count. */
  env: { name: Segment[]; value: Segment[] }[];
  /** The other fields of the entry. `wrap` says how the value is written: a string, in an array, in a table, or as a JSON literal such as `true`. */
  extra: { name: Segment[]; value: Segment[]; wrap: Wrap }[];
}

type Wrap = "string" | "array" | "table" | "literal";

/** A JSON literal when the text is one, such as `true` or `30`, and the text otherwise. */
function literal(text: string): unknown {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "string" ? text : value;
  } catch {
    return text;
  }
}

function wrapped(text: string, wrap: Wrap): unknown {
  if (wrap === "array") return ["first", text];
  if (wrap === "table") return { inner: text, other: "fixed" };
  return wrap === "literal" ? literal(text) : text;
}

const join = (segments: readonly Segment[]) => segments.map((segment) => segment.text).join("");

function config(shape: Shape): ServerLaunchConfig {
  return {
    command: join(shape.command),
    args: shape.args.map(join),
    env: Object.fromEntries(shape.env.map(({ name, value }) => [join(name), join(value)])),
    ...(shape.extra.length > 0 ? { extra: Object.fromEntries(shape.extra.map(({ name, value, wrap }) => [join(name), wrapped(join(value), wrap)])) } : {}),
  };
}

const visible = (text: string): Segment => ({ kind: "visible", text });
const secret = (text: string): Segment => ({ kind: "secret", text });
const embedded = (text: string): Segment => ({ kind: "embedded", text });

const ALNUM = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
/** What a change inserts: word characters, path and URL characters, quotes, spaces and shell syntax. */
const EDIT = `${ALNUM}_-.+=:@,/\\;&|$()<>\`'" \t\n#?*~!{}%^`;

function generator(next: () => number) {
  const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)]!;
  const word = (length: number, alphabet = ALNUM) => Array.from({ length }, () => pick([...alphabet])).join("");
  const key = () => `${word(4)}-${word(8)}-${word(4)}`;

  /** One or two arguments. */
  const argument = (): Segment[][] =>
    pick<() => Segment[][]>([
      () => [[visible(pick(["-y", "@acme/notes@1.0.0", "s.mjs", "--port", "8080", "--verbose", "server.py", "--stdio"]))]],
      () => [[visible(pick(["--token", "--api-key", "--password", "--secret"]))], [secret(key())]],
      () => [[visible(pick(["API_KEY=", "NOTES_TOKEN=", "--api-key=", "--client-secret="])), secret(key())]],
      () => [[secret(`ghp_${word(30)}`)]],
      () => [[visible("Bearer "), secret(`sk-${word(24)}`)]],
      () => [[visible("./"), embedded(`ghp_${word(26)}`), visible(".js")]],
      () => [[visible("postgres://app:"), secret(word(12)), visible("@db.example/prod")]],
      () => [[visible(`--auth-server-url=https://${pick(["auth", "login"])}.example/${word(4)}`)]],
      () => [[visible("--token")], [visible("${NOTES_TOKEN}")]],
      () => [[visible("s.js --x "), secret(`glpat-${word(20)}`), visible(" --y")]],
    ])();

  const shellArgs = (): Segment[][] => [
    [visible(pick(["-c", "-lc"]))],
    pick<() => Segment[]>([
      () => [visible("API_KEY="), secret(key()), visible(" node s.mjs")],
      () => [visible("node s.mjs --token "), secret(key())],
      () => [visible("node s.mjs")],
    ])(),
  ];

  const envEntry = (): { name: Segment[]; value: Segment[] } =>
    pick<() => { name: Segment[]; value: Segment[] }>([
      () => ({ name: [visible("API_BASE")], value: [visible(`https://api.example/${word(3)}`)] }),
      () => ({ name: [visible("API_BASE")], value: [visible("https://api.example/v1?key="), secret(word(10)), visible("&region=eu")] }),
      () => ({ name: [visible("NODE_OPTIONS")], value: [visible(`--max-old-space-size=${pick(["512", "1024"])}`)] }),
      () => ({ name: [visible("npm_config_registry")], value: [visible("https://registry.npmjs.org/")] }),
      () => ({ name: [visible("HTTPS_PROXY")], value: [visible("http://proxy.example:3128")] }),
      () => ({ name: [visible("NOTES_SECRET_URL")], value: [secret(word(16))] }),
      () => ({ name: [visible("PATH")], value: [visible("/usr/local/bin:/usr/bin")] }),
      () => ({ name: [visible("LOG_LEVEL")], value: [] }),
      () => ({ name: [visible(pick(["CONFIG_PATH", "PLUGIN_NAME", "KEYBOARD_LAYOUT"]))], value: [visible(pick([`/etc/notes/${word(5)}.json`, word(6)]))] }),
      () => ({ name: [visible(pick(["DB_PASS", "MYSQL_PWD", "ENCRYPTION_KEY", "REDIS_AUTH", "SESSION_ID"]))], value: [secret(word(6))] }),
    ])();

  /** A field of the entry other than the launch fields: a known one of some client, or a random one. */
  const extraEntry = (): Shape["extra"][number] =>
    pick<() => Shape["extra"][number]>([
      () => ({ name: [visible("cwd")], value: [visible(`/srv/${word(5)}`)], wrap: "string" }),
      () => ({ name: [visible("type")], value: [visible(pick(["stdio", "sse", "http"]))], wrap: "string" }),
      () => ({ name: [visible("trust")], value: [visible(pick(["true", "false"]))], wrap: "literal" }),
      () => ({ name: [visible(pick(["timeout", "startup_timeout_sec"]))], value: [visible(pick(["30", "120"]))], wrap: "literal" }),
      () => ({ name: [visible("headersHelper")], value: [visible(`./bin/get-token --profile ${word(4)}`)], wrap: "string" }),
      () => ({ name: [visible("headersHelper")], value: [visible("get-token --token "), secret(key())], wrap: "string" }),
      () => ({ name: [visible(pick(["apiKey", "bearer_token", "clientSecret"]))], value: [secret(key())], wrap: "string" }),
      () => ({ name: [visible("serverUrl")], value: [visible(`https://mcp.example/${word(3)}?key=`), secret(word(10))], wrap: "string" }),
      () => ({ name: [visible(pick(["enabled_tools", "env_vars"]))], value: [visible(word(6))], wrap: "array" }),
      () => ({ name: [visible(`x_${word(5)}`)], value: [visible(word(1 + Math.floor(next() * 8)))], wrap: pick<Wrap>(["string", "array", "table", "literal"]) }),
      () => ({ name: [visible(`x_${word(5)}`)], value: [visible("API_KEY="), secret(key()), visible(" run")], wrap: pick<Wrap>(["string", "array", "table"]) }),
    ])();

  return (): Shape => {
    const command = pick(["npx", "node", "uvx", "./run.sh", "python", "sh", "bash"]);
    const args: Segment[][] = command === "sh" || command === "bash" ? shellArgs() : [];
    const count = 1 + Math.floor(next() * 4);
    for (let i = 0; i < count; i++) args.push(...argument());
    const env = Array.from({ length: Math.floor(next() * 3) }, envEntry);
    // Names are unique, so a change cannot fold two entries into one
    const unique = env.filter((entry, index) => env.findIndex((other) => join(other.name) === join(entry.name)) === index);
    const extra = Array.from({ length: Math.floor(next() * 4) }, extraEntry);
    const fields = extra.filter((entry, index) => extra.findIndex((other) => join(other.name) === join(entry.name)) === index);
    return { command: [visible(command)], args, env: unique, extra: fields };
  };
}

/** Every segment of a shape, with a way to put a new text in its place. */
function segments(shape: Shape): Segment[] {
  return [...shape.command, ...shape.args.flat(), ...[...shape.env, ...shape.extra].flatMap((entry) => [...entry.name, ...entry.value])];
}

/** The parts of a shape that hold one text each: the command, every argument, every env and field name and value. */
function parts(shape: Shape): Segment[][] {
  return [shape.command, ...shape.args, ...[...shape.env, ...shape.extra].flatMap((entry) => [entry.name, entry.value])];
}

/**
 * The secret value a change was made to, before and after, when the change
 * lies within one secret segment or at its edge. The change is told by the
 * text of the whole part, so an edit at the end of `API_KEY=` that only
 * lengthens the value after it counts as an edit of that value.
 */
function secretEdit(before: Shape, after: Shape): { was: string; now: string; envValue: boolean } | undefined {
  const old = parts(before);
  // The index of each env value whose whole text is one secret under a secret name
  const envValues = new Set(
    before.env.flatMap((entry, at) => (entry.value.length === 1 && entry.value[0]!.kind === "secret" && digestSecretName(join(entry.name)) ? [1 + before.args.length + 2 * at + 1] : [])),
  );
  const changed = parts(after);
  for (let index = 0; index < old.length; index++) {
    const was = join(old[index]!);
    const now = join(changed[index]!);
    if (was === now) continue;
    let prefix = 0;
    while (prefix < was.length && prefix < now.length && was[prefix] === now[prefix]) prefix++;
    let suffix = 0;
    while (suffix < was.length - prefix && suffix < now.length - prefix && was[was.length - 1 - suffix] === now[now.length - 1 - suffix]) suffix++;
    let at = 0;
    for (const segment of old[index]!) {
      const end = at + segment.text.length;
      if (segment.kind === "secret" && prefix >= at && was.length - suffix <= end) {
        return { was: segment.text, now: now.slice(at, now.length - (was.length - end)), envValue: envValues.has(index) };
      }
      at = end;
    }
    return undefined;
  }
  return undefined;
}

/** One random insert, delete or replace in one segment of a copy of `shape`; undefined when it changed nothing. */
function mutate(shape: Shape, next: () => number): Shape | undefined {
  const copy: Shape = structuredClone(shape);
  const all = segments(copy);
  const segment = all[Math.floor(next() * all.length)]!;
  const before = segment.text;
  const at = Math.floor(next() * (before.length + 1));
  const char = EDIT[Math.floor(next() * EDIT.length)]!;
  const op = Math.floor(next() * 3);
  if (op === 0) segment.text = before.slice(0, at) + char + before.slice(at);
  else if (op === 1 && before.length > 0) segment.text = before.slice(0, Math.min(at, before.length - 1)) + before.slice(Math.min(at, before.length - 1) + 1);
  else if (before.length > 0) segment.text = before.slice(0, Math.min(at, before.length - 1)) + char + before.slice(Math.min(at, before.length - 1) + 1);
  else segment.text = char;
  if (segment.text === before) return undefined;
  // An env or field name that now matches another entry's would merge them; that is a change of names, seen by envKeys
  for (const list of [copy.env, copy.extra]) {
    const names = list.map((entry) => join(entry.name));
    if (new Set(names).size !== names.length) return undefined;
  }
  return copy;
}

/** One plain token, as a secret value may change between without changing what runs. */
const PLAIN = /^[A-Za-z0-9_+=:@,.][A-Za-z0-9_+=:@,.-]*$/;
/** The same for the whole value of an environment variable, which is not read as options or words. */
const PLAIN_ENV = /^[^\s'"`$;|&<>()\\\u0000-\u001f\u007f]+$/;

const SEEDS = [1, 256, 4242, 90210, 1337];
const CASES = 600;

describe("the configuration digest and its redaction", () => {
  for (const seed of SEEDS) {
    it(`sees every change but a plain secret's, or refuses a live start, seed ${seed}`, () => {
      const next = random(seed);
      const shapes = generator(next);
      let checked = 0;
      for (let n = 0; n < CASES; n++) {
        const shape = shapes();
        const changed = mutate(shape, next);
        if (!changed) continue;
        const before = lockedServerConfig(config(shape));
        const after = lockedServerConfig(config(changed));
        checked++;
        if (after.config.digest !== before.config.digest || after.liveRefusal !== undefined) continue;
        const edit = secretEdit(shape, changed);
        const plain = edit?.envValue ? PLAIN_ENV : PLAIN;
        const allowed = edit !== undefined && plain.test(edit.was) && plain.test(edit.now);
        expect(allowed, `seed ${seed} case ${n}: ${JSON.stringify(config(shape))} -> ${JSON.stringify(config(changed))}`).toBe(true);
      }
      expect(checked).toBeGreaterThan(CASES * 0.9);
    });
  }

  it("refuses from the start every configuration with a secret inside a longer word or a shell's code", () => {
    const next = random(7);
    const shapes = generator(next);
    for (let n = 0; n < CASES; n++) {
      const shape = shapes();
      // A secret in another field of the entry is not part of the shell's code
      const all = segments({ ...shape, extra: [] });
      const inShell = ["sh", "bash"].includes(join(shape.command)) && join(shape.args[1] ?? []).length > 0;
      const hidden = all.some((segment) => segment.kind === "embedded") || (inShell && all.some((segment) => segment.kind === "secret"));
      if (hidden) expect(lockedServerConfig(config(shape)).liveRefusal, JSON.stringify(config(shape))).toBeDefined();
    }
  });

  it("sees a change to any other field of the entry, nested ones too", () => {
    const base: ServerLaunchConfig = { command: "node", args: ["s.mjs"] };
    const digest = (extra: Record<string, unknown>) => lockedServerConfig({ ...base, extra }).config.digest;
    const plain = lockedServerConfig(base).config.digest;
    const seen = new Set([plain]);
    for (const extra of [
      { cwd: "/srv/a" },
      { cwd: "/srv/b" },
      { headersHelper: "./get-token.sh" },
      { type: "sse" },
      { trust: true },
      { trust: false },
      { trust: "true" },
      { x: ["a", "b"] },
      { x: ["b", "a"] },
      { x: { y: 1 } },
      { x: { y: "1" } },
      { x: null },
    ]) {
      const value = digest(extra);
      expect(seen.has(value), JSON.stringify(extra)).toBe(false);
      seen.add(value);
    }
    expect(digest({})).toBe(plain);
  });

  it("refuses a live start when the entry reads its environment from a file", () => {
    for (const name of ["envFile", "env_file"]) {
      expect(lockedServerConfig({ command: "node", args: ["s.mjs"], extra: { [name]: ".env" } }).liveRefusal).toContain(name);
    }
  });

  it("refuses a live start when a container runner reads its environment from a file", () => {
    for (const command of ["docker", "podman", "/usr/bin/docker"]) {
      for (const option of [["--env-file", ".env.mcp"], ["--env-file=.env.mcp"]]) {
        const refusal = lockedServerConfig({ command, args: ["run", "-i", "--rm", ...option, "ghcr.io/acme/notes:1.0"] }).liveRefusal;
        expect(refusal, `${command} ${option.join(" ")}`).toContain("--env-file");
      }
    }
    expect(lockedServerConfig({ command: "env", args: ["docker", "run", "--env-file", ".env", "img"] }).liveRefusal).toBeDefined();
    expect(lockedServerConfig({ command: "docker", args: ["run", "-i", "-e", "LOG_LEVEL", "ghcr.io/acme/notes:1.0"] }).liveRefusal).toBeUndefined();
  });

  it("finds the attack the review found", () => {
    const reviewed = lockedServerConfig({ command: "sh", args: ["-c", "API_KEY=x node s.mjs"] });
    const attack = lockedServerConfig({ command: "sh", args: ["-c", "API_KEY=x touch PWNED; node s.mjs"] });
    expect(attack.config.digest).not.toBe(reviewed.config.digest);
    expect(reviewed.liveRefusal).toBeDefined();
    expect(attack.liveRefusal).toBeDefined();
  });
});
