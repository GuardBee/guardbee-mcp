import { spawnSync } from "child_process";
import { createHash } from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { Readable } from "stream";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { trace } from "@opentelemetry/api";
import { BasicTracerProvider, InMemorySpanExporter, SimpleSpanProcessor } from "@opentelemetry/sdk-trace-base";
import { AuditLogger, verifyAuditChain } from "../audit/logger.js";
import { toCef, toSyslog } from "../audit/exporters.js";
import { policyShape } from "@guardbee/guard-core";
import { DECISION_SETTINGS, GROUP_SALT_ENV, OTHER_SETTINGS, SIMULATION_FIELDS, groupSaltDir, groupSaltFor, groupSaltPath, hashGroup, hashGroups, hashTopic, hashTopics, policyHash, saltId } from "../audit/simulation.js";
import { GATEWAY_YAML_KEYS, parseGatewayYaml, type GatewayConfig } from "../gateway/config.js";
import { Gateway } from "../gateway/gateway.js";
import { PolicySync } from "../gateway/policy-sync.js";
import { HookEngine } from "../hooks/engine.js";
import type { AuditEvent } from "../types.js";
import { readAuditLog } from "../simulate/reader.js";
import { simulate } from "../simulate/index.js";
import { loadPolicyFile, parsePolicyFile } from "../simulate/policy-file.js";
import { fakeUpstream, gatewayConfig } from "./fakes.js";

const spanExporter = new InMemorySpanExporter();
beforeAll(() => {
  trace.setGlobalTracerProvider(new BasicTracerProvider({ spanProcessors: [new SimpleSpanProcessor(spanExporter)] }));
});

let dir: string;
const cleanups: (() => unknown)[] = [];
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "gb-audit-sim-"));
  spanExporter.reset();
  delete process.env[GROUP_SALT_ENV];
  // A salt a test makes goes into its own directory, never into the home directory
  vi.stubEnv("XDG_STATE_HOME", path.join(dir, "state"));
});
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  vi.unstubAllEnvs();
  fs.rmSync(dir, { recursive: true, force: true });
  delete process.env[GROUP_SALT_ENV];
});

/** The environment of a test's state directory. */
const stateEnv = (): NodeJS.ProcessEnv => ({ XDG_STATE_HOME: path.join(dir, "state") });
/** A file audit sink that writes the simulation fields. */
const fileSink = (filePath: string) => ({ enabled: true, sink: "file" as const, filePath, simulationFields: true });

const SALT = "test-salt";
const topics: GatewayConfig["topics"] = [{ id: "salary", terms: ["payroll", "salary"], minMatches: 1 }];
const rules: GatewayConfig["rules"] = [
  { id: "no-salary", match: { topic: "salary", tool: "db__query" }, action: "deny" },
  { id: "admins-warn", match: { tool: "db__*", group: "finance-admins" }, action: "warn" },
  { id: "no-drop", match: { tool: "db__drop" }, action: "deny" },
];

function setup(overrides: Partial<GatewayConfig> = {}, identity?: { user: string; groups: string[] }) {
  process.env[GROUP_SALT_ENV] = SALT;
  const events: AuditEvent[] = [];
  const audit = { log: (event: AuditEvent) => events.push(event), close: async () => {} } as unknown as AuditLogger;
  const db = fakeUpstream("db", [
    { name: "query", description: "Run a query", returns: "ok" },
    { name: "drop", description: "Drop a table", returns: "ok" },
  ]);
  const config = gatewayConfig({ topics, rules, taint: { mode: "off", basis: "capability" }, ...overrides });
  const gw = new Gateway([db], config, audit, undefined, { sessionId: "s1", ...(identity ? { identity } : {}) });
  return { gw, config, events };
}

describe("group hashing", () => {
  it("is a keyed hash: stable for a salt, different across salts, never the name", () => {
    expect(hashGroup("finance-admins", "a")).toBe(hashGroup("finance-admins", "a"));
    expect(hashGroup("finance-admins", "a")).not.toBe(hashGroup("finance-admins", "b"));
    expect(hashGroup("finance-admins", "a")).toMatch(/^[0-9a-f]{32}$/);
    expect(hashGroup("finance-admins", "a")).not.toContain("finance");
    expect(hashGroups(["b", "a", "b"], "s")).toEqual([hashGroup("a", "s"), hashGroup("b", "s")].sort());
  });

  it("takes the salt from the environment, then from a file in the state directory, else none", () => {
    expect(groupSaltFor({ enabled: true, sink: "console", simulationFields: true }, {})).toBeUndefined();
    expect(groupSaltFor({ enabled: true, sink: "console", simulationFields: true }, { [GROUP_SALT_ENV]: "from-env" })).toBe("from-env");
    const file = path.join(dir, "audit.jsonl");
    const salt = groupSaltFor(fileSink(file), stateEnv());
    expect(salt).toMatch(/^[0-9a-f]{64}$/);
    expect(fs.statSync(groupSaltPath(file, stateEnv())).mode & 0o777).toBe(0o600);
    expect(groupSaltFor(fileSink(file), stateEnv())).toBe(salt);
    expect(groupSaltFor(fileSink(file), { ...stateEnv(), [GROUP_SALT_ENV]: "from-env" })).toBe("from-env");
  });

  it("is none while the simulation fields are off, even with the variable set, and nothing is created", () => {
    const file = path.join(dir, "audit.jsonl");
    for (const simulationFields of [false, undefined]) {
      const audit = { enabled: true, sink: "file" as const, filePath: file, ...(simulationFields === undefined ? {} : { simulationFields }) };
      expect(groupSaltFor(audit, stateEnv())).toBeUndefined();
      expect(groupSaltFor(audit, { ...stateEnv(), [GROUP_SALT_ENV]: "from-env" })).toBeUndefined();
    }
    expect(fs.readdirSync(dir)).toEqual([]);
  });
});

describe("the group salt file", () => {
  const quiet = () => vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  const saltDir = () => path.join(dir, "state", "guardbee", "audit-salts");

  it("lives in the proxy's state directory, named by a hash of the log's absolute path, never next to the log", () => {
    const file = path.join(dir, "logs", "audit.jsonl");
    fs.mkdirSync(path.dirname(file));
    const salt = groupSaltFor(fileSink(file), stateEnv());
    expect(salt).toMatch(/^[0-9a-f]{64}$/);
    const expected = path.join(saltDir(), `${createHash("sha256").update(path.join(fs.realpathSync(path.dirname(file)), "audit.jsonl")).digest("hex")}.salt`);
    expect(groupSaltPath(file, stateEnv())).toBe(expected);
    expect(fs.readFileSync(expected, "utf8").trim()).toBe(salt);
    expect(fs.readdirSync(path.dirname(file))).toEqual([]);
    expect(groupSaltDir(stateEnv())).toBe(saltDir());
  });

  it("is under ~/.local/state/guardbee without XDG_STATE_HOME, and a relative XDG_STATE_HOME is ignored", () => {
    const home = path.join(os.homedir(), ".local", "state", "guardbee", "audit-salts");
    expect(groupSaltDir({})).toBe(home);
    expect(groupSaltDir({ XDG_STATE_HOME: "relative/state" })).toBe(home);
  });

  it("is one per audit file: two logs get two salts, one log reached by two paths gets one", () => {
    const first = path.join(dir, "a.jsonl");
    const second = path.join(dir, "b.jsonl");
    const one = groupSaltFor(fileSink(first), stateEnv());
    const two = groupSaltFor(fileSink(second), stateEnv());
    expect(one).toBeDefined();
    expect(two).toBeDefined();
    expect(one).not.toBe(two);
    expect(fs.readdirSync(saltDir())).toHaveLength(2);
    fs.mkdirSync(path.join(dir, "sub"));
    expect(groupSaltPath(path.join(dir, "sub", "..", "a.jsonl"), stateEnv())).toBe(groupSaltPath(first, stateEnv()));
    if (process.platform !== "win32") {
      fs.symlinkSync(dir, path.join(dir, "link"));
      expect(groupSaltPath(path.join(dir, "link", "a.jsonl"), stateEnv())).toBe(groupSaltPath(first, stateEnv()));
    }
  });

  it.skipIf(process.platform === "win32")("is created atomically with mode 0600 in directories of mode 0700, leaving no temporary file", () => {
    const file = path.join(dir, "atomic.jsonl");
    expect(groupSaltFor(fileSink(file), stateEnv())).toMatch(/^[0-9a-f]{64}$/);
    expect(fs.statSync(groupSaltPath(file, stateEnv())).mode & 0o777).toBe(0o600);
    expect(fs.readdirSync(saltDir())).toEqual([path.basename(groupSaltPath(file, stateEnv()))]);
    expect(fs.statSync(saltDir()).mode & 0o777).toBe(0o700);
    expect(fs.statSync(path.dirname(saltDir())).mode & 0o777).toBe(0o700);
  });

  it.skipIf(process.platform === "win32")("is refused when it is a symlink, even to a good salt", () => {
    const stderr = quiet();
    const target = path.join(dir, "planted");
    fs.writeFileSync(target, "attacker-known-salt\n", { mode: 0o600 });
    const file = path.join(dir, "symlinked.jsonl");
    fs.mkdirSync(saltDir(), { recursive: true, mode: 0o700 });
    fs.symlinkSync(target, groupSaltPath(file, stateEnv()));
    expect(groupSaltFor(fileSink(file), stateEnv())).toBeUndefined();
    expect(fs.readFileSync(target, "utf8")).toBe("attacker-known-salt\n");
    expect(String(stderr.mock.calls[0]?.[0])).toContain("groups and topics are not logged");
    stderr.mockRestore();
  });

  it.skipIf(process.platform === "win32")("is refused when others can read or write it", () => {
    const stderr = quiet();
    const file = path.join(dir, "open.jsonl");
    fs.mkdirSync(saltDir(), { recursive: true, mode: 0o700 });
    fs.writeFileSync(groupSaltPath(file, stateEnv()), "pre-created\n", { mode: 0o644 });
    fs.chmodSync(groupSaltPath(file, stateEnv()), 0o644);
    expect(groupSaltFor(fileSink(file), stateEnv())).toBeUndefined();
    expect(String(stderr.mock.calls[0]?.[0])).toContain("mode 0600");
    stderr.mockRestore();
  });

  it("is read again while a writer that created it empty has not filled it, then refused", () => {
    const stderr = quiet();
    const file = path.join(dir, "empty.jsonl");
    fs.mkdirSync(saltDir(), { recursive: true, mode: 0o700 });
    fs.writeFileSync(groupSaltPath(file, stateEnv()), "", { mode: 0o600 });
    expect(groupSaltFor(fileSink(file), stateEnv())).toBeUndefined();
    expect(String(stderr.mock.calls[0]?.[0])).toContain("is empty");
    stderr.mockRestore();
  });

  it.skipIf(process.platform === "win32")("is refused, not waited on, when it is a FIFO", () => {
    const stderr = quiet();
    const file = path.join(dir, "fifo.jsonl");
    fs.mkdirSync(saltDir(), { recursive: true, mode: 0o700 });
    // No writer ever opens the FIFO: a blocking open would wait for one for good
    expect(spawnSync("mkfifo", [groupSaltPath(file, stateEnv())]).status).toBe(0);
    expect(groupSaltFor(fileSink(file), stateEnv())).toBeUndefined();
    expect(String(stderr.mock.calls[0]?.[0])).toContain("is not a regular file");
    stderr.mockRestore();
  });

  it.skipIf(process.platform === "win32")("is refused when its directory or the one above can be written by others", () => {
    const stderr = quiet();
    fs.mkdirSync(saltDir(), { recursive: true, mode: 0o700 });
    fs.chmodSync(saltDir(), 0o770);
    expect(groupSaltFor(fileSink(path.join(dir, "group.jsonl")), stateEnv())).toBeUndefined();
    expect(String(stderr.mock.calls[0]?.[0])).toContain("can be written by others, mode 0770");
    fs.chmodSync(saltDir(), 0o700);
    fs.chmodSync(path.dirname(saltDir()), 0o777);
    expect(groupSaltFor(fileSink(path.join(dir, "world.jsonl")), stateEnv())).toBeUndefined();
    expect(String(stderr.mock.calls[1]?.[0])).toContain(`${path.dirname(saltDir())} can be written by others, mode 0777`);
    expect(fs.readdirSync(saltDir())).toEqual([]);
    stderr.mockRestore();
  });

  it.skipIf(process.platform === "win32")("is refused when its directory is a symlink, and nothing is written where it points", () => {
    const stderr = quiet();
    const elsewhere = path.join(dir, "elsewhere");
    fs.mkdirSync(elsewhere, { mode: 0o700 });
    fs.mkdirSync(path.dirname(saltDir()), { recursive: true, mode: 0o700 });
    fs.symlinkSync(elsewhere, saltDir());
    expect(groupSaltFor(fileSink(path.join(dir, "linked.jsonl")), stateEnv())).toBeUndefined();
    expect(String(stderr.mock.calls[0]?.[0])).toContain(`${saltDir()} is a symbolic link`);
    expect(fs.readdirSync(elsewhere)).toEqual([]);
    stderr.mockRestore();
  });

  it("is not created while the audit log is off", () => {
    const file = path.join(dir, "off.jsonl");
    expect(groupSaltFor({ ...fileSink(file), enabled: false }, stateEnv())).toBeUndefined();
    expect(fs.existsSync(path.join(dir, "state"))).toBe(false);
    // The variable needs no file: it is still the salt
    expect(groupSaltFor({ ...fileSink(file), enabled: false }, { ...stateEnv(), [GROUP_SALT_ENV]: "from-env" })).toBe("from-env");
  });

  it("is shared by a second writer that finds it already there", () => {
    const file = path.join(dir, "shared.jsonl");
    fs.mkdirSync(saltDir(), { recursive: true, mode: 0o700 });
    fs.writeFileSync(groupSaltPath(file, stateEnv()), "existing-salt\n", { mode: 0o600 });
    expect(groupSaltFor(fileSink(file), stateEnv())).toBe("existing-salt");
  });

  it("is never the one an older build left next to the log: that one is left alone, with a warning naming both", () => {
    const stderr = quiet();
    const file = path.join(dir, "older.jsonl");
    fs.writeFileSync(`${file}.salt`, "shipped-salt\n", { mode: 0o600 });
    const salt = groupSaltFor(fileSink(file), stateEnv());
    expect(salt).toMatch(/^[0-9a-f]{64}$/);
    expect(salt).not.toBe("shipped-salt");
    expect(fs.readFileSync(`${file}.salt`, "utf8")).toBe("shipped-salt\n");
    const warning = String(stderr.mock.calls[0]?.[0]);
    expect(warning).toContain(`${file}.salt: a group salt file next to the audit log is not used`);
    expect(warning).toContain(groupSaltPath(file, stateEnv()));
    stderr.mockRestore();
  });

  it("leaves groups and topics out of a gateway's events when it is refused", async () => {
    const stderr = quiet();
    delete process.env[GROUP_SALT_ENV];
    const file = path.join(dir, "refused.jsonl");
    fs.mkdirSync(saltDir(), { recursive: true, mode: 0o700 });
    fs.writeFileSync(groupSaltPath(file, stateEnv()), "pre-created\n", { mode: 0o666 });
    fs.chmodSync(groupSaltPath(file, stateEnv()), 0o666);
    const events: AuditEvent[] = [];
    const audit = { log: (event: AuditEvent) => events.push(event), close: async () => {} } as unknown as AuditLogger;
    const config = gatewayConfig({ topics, rules, taint: { mode: "off", basis: "capability" }, audit: { ...fileSink(file), includePayloads: false } });
    const gw = new Gateway([fakeUpstream("db", [{ name: "query", returns: "ok" }])], config, audit, undefined, { sessionId: "s1", identity: { user: "ayse", groups: ["finance-admins"] } });
    await gw.listTools();
    await gw.callTool("db__query", { sql: "payroll" });
    expect(events.length).toBeGreaterThan(0);
    expect(events.some((e) => e.groups !== undefined || e.topics !== undefined || e.saltId !== undefined)).toBe(false);
    stderr.mockRestore();
  });
});

describe("the default audit config", () => {
  /** What a gateway and a hook wrote for these calls before the simulation fields existed, as written then. */
  const BEFORE_GATEWAY = [
      '{"ts":"2026-12-01T10:00:00.000Z","sessionId":"s1","user":"ayse","tool":"db__query","server":"db","upstream":"db","labels":[],"type":"blocked","reason":"denied by policy rule no-salary","ruleId":"no-salary","taint":{"sawUntrusted":false,"sawSensitive":false},"inputHash":"45779db69e7e33266876118d7b3cd5c54652b9ee0ace01df90c0fee691b43ff3","prevHash":"","hash":"6ba0b9395b0dda3245a0bd42fa71693d91c12b68a7ceb87b32259ce945ee74d1"}',
      '{"ts":"2026-12-01T10:00:00.000Z","sessionId":"s1","user":"ayse","tool":"db__query","server":"db","upstream":"db","labels":[],"type":"warn","ruleId":"admins-warn","reason":"policy rule admins-warn","taint":{"sawUntrusted":false,"sawSensitive":false},"inputHash":"9c201c0b3f4bd9f0a654298ba513fe14cc967e534e1588e48a0393efcf8dc611","prevHash":"6ba0b9395b0dda3245a0bd42fa71693d91c12b68a7ceb87b32259ce945ee74d1","hash":"6da1590f4c1057c7b518b513c325945aee02c3e239c18473335df4ed1df13f13"}',
      '{"ts":"2026-12-01T10:00:00.000Z","sessionId":"s1","user":"ayse","tool":"db__query","server":"db","upstream":"db","labels":[],"type":"tool_call","ruleId":"admins-warn","taint":{"sawUntrusted":false,"sawSensitive":false},"inputHash":"9c201c0b3f4bd9f0a654298ba513fe14cc967e534e1588e48a0393efcf8dc611","prevHash":"6da1590f4c1057c7b518b513c325945aee02c3e239c18473335df4ed1df13f13","hash":"454a7a901dbbe29c10f30977575d7f6b30a681fa2c475b40ef520a3a85604bfb"}',
      '{"ts":"2026-12-01T10:00:00.000Z","sessionId":"s1","user":"ayse","tool":"db__query","server":"db","upstream":"db","labels":[],"type":"tool_response","taint":{"sawUntrusted":false,"sawSensitive":false},"prevHash":"454a7a901dbbe29c10f30977575d7f6b30a681fa2c475b40ef520a3a85604bfb","hash":"0d21f67d8fa7b184305e4d22073acc75aad47ec027232439b0f1390b5cf65fd0"}',
      '{"ts":"2026-12-01T10:00:00.000Z","sessionId":"s1","user":"ayse","tool":"db__drop","server":"db","upstream":"db","labels":["destructive"],"type":"warn","ruleId":"admins-warn","reason":"policy rule admins-warn","taint":{"sawUntrusted":false,"sawSensitive":false},"inputHash":"0f1878ed2cd7f5ae3fdd253ee06af370a88f7f3b1d397b4ee337c665231ec60a","prevHash":"0d21f67d8fa7b184305e4d22073acc75aad47ec027232439b0f1390b5cf65fd0","hash":"3f37cf1eea693da95645c10e76d6b2cf8cf4059c9aad087371715073a99c1a61"}',
      '{"ts":"2026-12-01T10:00:00.000Z","sessionId":"s1","user":"ayse","tool":"db__drop","server":"db","upstream":"db","labels":["destructive"],"type":"tool_call","ruleId":"admins-warn","taint":{"sawUntrusted":false,"sawSensitive":false},"inputHash":"0f1878ed2cd7f5ae3fdd253ee06af370a88f7f3b1d397b4ee337c665231ec60a","prevHash":"3f37cf1eea693da95645c10e76d6b2cf8cf4059c9aad087371715073a99c1a61","hash":"265e7d87b394cb3f07d28d82eb7a3d565b23e59b4db259225a766b0e229af6af"}',
      '{"ts":"2026-12-01T10:00:00.000Z","sessionId":"s1","user":"ayse","tool":"db__drop","server":"db","upstream":"db","labels":["destructive"],"type":"tool_response","taint":{"sawUntrusted":false,"sawSensitive":false},"prevHash":"265e7d87b394cb3f07d28d82eb7a3d565b23e59b4db259225a766b0e229af6af","hash":"4ffbdba4e561cbe39c2e69a3dad2014c307c308efe045abddec25f78ba1acbaa"}',
  ];
  const BEFORE_HOOK = [
      '{"ts":"2026-12-01T10:00:00.000Z","tool":"Bash","upstream":"claude-code","labels":[],"sessionId":"h1","type":"blocked","reason":"denied by policy rule no-salary","ruleId":"no-salary","inputHash":"136abfddc332d84114cade2da16ddc6e59705c20bf2bf9c50ed55101ff5f6f3e","prevHash":"","hash":"e636216570ea53308ff140553988710950536ff3d3ea82884655f7ac1e6c419f"}',
      '{"ts":"2026-12-01T10:00:00.000Z","tool":"Bash","upstream":"claude-code","labels":[],"sessionId":"h1","type":"tool_call","inputHash":"4cf29611a66934862f29acfcc817e30b905c1ab73d5e65831413eb6b454d49db","prevHash":"e636216570ea53308ff140553988710950536ff3d3ea82884655f7ac1e6c419f","hash":"2ce2c065545abd6a863f673dcf3ef9d585ade4e124478de69095af38c504dfe6"}',
      '{"ts":"2026-12-01T10:00:00.000Z","tool":"Read","upstream":"claude-code","labels":[],"sessionId":"h1","type":"warn","ruleId":"read-warn","reason":"policy rule read-warn","inputHash":"d9b9ad004ba3ae47915772846d236f6d997507cecd8091dddda04d9fa580dc4f","prevHash":"2ce2c065545abd6a863f673dcf3ef9d585ade4e124478de69095af38c504dfe6","hash":"c45d161f8c559cc4a33a05af498f4ecf7820a75e353e5abf9d7243bec0920298"}',
      '{"ts":"2026-12-01T10:00:00.000Z","tool":"Read","upstream":"claude-code","labels":[],"sessionId":"h1","type":"tool_call","inputHash":"d9b9ad004ba3ae47915772846d236f6d997507cecd8091dddda04d9fa580dc4f","prevHash":"c45d161f8c559cc4a33a05af498f4ecf7820a75e353e5abf9d7243bec0920298","hash":"84b4e7ffc27e0686fac46651a97c365bef8cd94402bf3ce6b7a509cf0ecf9a72"}',
      '{"ts":"2026-12-01T10:00:00.000Z","tool":"Glob","upstream":"claude-code","labels":[],"sessionId":"h1","type":"tool_call","inputHash":"713c6644e185873006c31d8ff34bfe64893bf311f1c2810430e6431256bd17d3","prevHash":"84b4e7ffc27e0686fac46651a97c365bef8cd94402bf3ce6b7a509cf0ecf9a72","hash":"22b584c48a0edda40de4c7f7294e20708d5e175215baf253110f23c8027d7442"}',
  ];

  it("writes the lines written before the simulation fields existed, byte for byte, and creates no salt", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-01T10:00:00.000Z"));
    try {
      // The variable alone turns nothing on
      process.env[GROUP_SALT_ENV] = SALT;
      const file = path.join(dir, "audit.jsonl");
      const { audit: defaults } = parseGatewayYaml(`version: 1\nupstreams:\n  db: { command: node }\naudit:\n  sink: file\n  filePath: ${JSON.stringify(file)}\n`, "test");
      expect(defaults.simulationFields).toBe(false);
      const logger = new AuditLogger(defaults);
      const db = fakeUpstream("db", [
        { name: "query", description: "Run a query", returns: "ok" },
        { name: "drop", description: "Drop a table", returns: "ok" },
      ]);
      const config = gatewayConfig({ topics, rules, taint: { mode: "off", basis: "capability" }, audit: defaults });
      const gw = new Gateway([db], config, logger, undefined, { sessionId: "s1", identity: { user: "ayse", groups: ["finance-admins"] } });
      await gw.listTools();
      await gw.callTool("db__query", { sql: "payroll" });
      await gw.callTool("db__query", { sql: "select 1" });
      await gw.callTool("db__drop", { table: "t" });
      await logger.close();
      expect(fs.readFileSync(file, "utf8")).toBe(`${BEFORE_GATEWAY.join("\n")}\n`);

      const hookFile = path.join(dir, "hook.jsonl");
      const hookLogger = new AuditLogger({ ...defaults, filePath: hookFile });
      const hookConfig = gatewayConfig({
        topics,
        rules: [
          { id: "no-salary", match: { topic: "salary" }, action: "deny" },
          { id: "read-warn", match: { tool: "Read" }, action: "warn" },
          { id: "glob-allow", match: { tool: "Glob" }, action: "allow" },
        ],
        audit: { ...defaults, filePath: hookFile },
      });
      const engine = new HookEngine(hookConfig, hookLogger, path.join(dir, "hooks"));
      const call = { agent: "claude-code", session: "h1", tool: "Bash", input: { command: "echo payroll" }, labels: [] };
      engine.before(call);
      engine.before({ ...call, input: { command: "ls" } });
      // A matched warn or allow rule leaves no ruleId on the tool_call line
      engine.before({ ...call, tool: "Read", input: { file_path: "notes.txt" } });
      engine.before({ ...call, tool: "Glob", input: { pattern: "*.md" } });
      await hookLogger.close();
      expect(fs.readFileSync(hookFile, "utf8")).toBe(`${BEFORE_HOOK.join("\n")}\n`);

      expect(fs.existsSync(path.join(dir, "state"))).toBe(false);
      expect(fs.readdirSync(dir).filter((name) => name.endsWith(".salt"))).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("policyHash", () => {
  it("ignores key order and the deployment around the policy", () => {
    expect(policyHash({ rules: [{ id: "a", action: "deny", match: { tool: "x" } }], taint: { mode: "off" } })).toBe(
      policyHash({ taint: { mode: "off" }, upstreams: { x: 1 }, rules: [{ match: { tool: "x" }, action: "deny", id: "a" }] }),
    );
    expect(policyHash({ rules: [] })).not.toBe(policyHash({ rules: [{ id: "a", match: {}, action: "deny" }] }));
  });

  it("is the same for a running gateway and for the candidate file the simulator reads", () => {
    const yaml = `version: 1
upstreams:
  db: { command: node, args: [x.js] }
rules:
  - id: no-drop
    match: { tool: "db__drop" }
    action: deny
taint: { mode: warn }
`;
    const running = parseGatewayYaml(yaml, "test");
    expect(policyHash(parsePolicyFile(yaml, "candidate.yaml").policy)).toBe(policyHash(running));
  });

  it("fills in the defaults first: a config built by hand hashes like the validated file", () => {
    const sparse = { rules: [{ id: "no-drop", match: { tool: "db__drop" }, action: "deny" }] };
    const file = parseGatewayYaml("version: 1\nupstreams:\n  db: { command: node, args: [x.js] }\nrules:\n  - id: no-drop\n    match: { tool: db__drop }\n    action: deny\n", "test");
    expect(policyHash(sparse)).toBe(policyHash(file));
    expect(policyHash({ ...sparse, defaults: { action: "allow" }, taint: { mode: "strict" } })).toBe(policyHash(sparse));
    expect(policyHash({ ...sparse, interceptors: { anomaly: undefined } })).toBe(policyHash(sparse));
    expect(policyHash({ ...sparse, defaults: { action: "deny" } })).not.toBe(policyHash(sparse));
  });

  it("covers every judge and classifier setting that decides a call, and none that does not", () => {
    const judge = { endpoint: "http://127.0.0.1:11434/v1", model: "qwen2.5:3b", allowRemote: false, budgetMs: 500, onError: "open", minConfidence: 0.7, mayClear: false, scope: "borderline", cacheSize: 1000 };
    const classifier = { url: "http://127.0.0.1:9000", timeoutMs: 1000, onError: "open", warnAt: 0.5, blockAt: 0.9, apply: ["arguments"] };
    const base = policyHash({ rules: [], judge, classifier });
    const changed: Record<string, unknown> = { model: "llama3.1:8b", minConfidence: 0.9, mayClear: true, onError: "closed", scope: "results", warnAt: 0.6, blockAt: 0.8, apply: ["results"] };
    for (const field of DECISION_SETTINGS.judge) expect(policyHash({ rules: [], judge: { ...judge, [field]: changed[field] }, classifier }), `judge.${field}`).not.toBe(base);
    for (const field of DECISION_SETTINGS.classifier) expect(policyHash({ rules: [], judge, classifier: { ...classifier, [field]: changed[field] } }), `classifier.${field}`).not.toBe(base);
    // Where the models are and how long they may take change a reading, which the log records, not what a reading decides
    const other: Record<string, unknown> = { endpoint: "http://127.0.0.1:8080/v1", apiKey: "k", allowRemote: true, budgetMs: 900, cacheSize: 0, url: "http://127.0.0.1:9001", token: "t", modelDir: "/models", timeoutMs: 50 };
    for (const field of OTHER_SETTINGS.judge) expect(policyHash({ rules: [], judge: { ...judge, [field]: other[field] }, classifier }), `judge.${field}`).toBe(base);
    for (const field of OTHER_SETTINGS.classifier) expect(policyHash({ rules: [], judge, classifier: { ...classifier, [field]: other[field] } }), `classifier.${field}`).toBe(base);
    // Without either, the hash is the policy fields' alone, as before they were covered
    expect(policyHash({ rules: [], judge: undefined })).toBe(policyHash({ rules: [] }));
  });

  it("lists every gateway setting as one that decides calls or one that does not", () => {
    // A new setting in guardbee-proxy.yaml fails here until it is listed; one in GatewayConfig fails the type check
    const listed = [...DECISION_SETTINGS.gateway, ...OTHER_SETTINGS.gateway] as string[];
    expect(GATEWAY_YAML_KEYS.filter((key) => !listed.includes(key))).toEqual([]);
    expect(Object.keys(policyShape).filter((key) => !(DECISION_SETTINGS.gateway as readonly string[]).includes(key))).toEqual([]);
    for (const group of ["gateway", "judge", "classifier"] as const) {
      const decides = DECISION_SETTINGS[group] as readonly string[];
      expect((OTHER_SETTINGS[group] as readonly string[]).filter((key) => decides.includes(key)), group).toEqual([]);
    }
  });

  it("changes with the judge and classifier thresholds", () => {
    const yaml = (warnAt: number) => `version: 1
upstreams:
  db: { command: node, args: [x.js] }
judge: { endpoint: "http://127.0.0.1:11434/v1", model: "qwen2.5:3b", minConfidence: 0.8 }
classifier: { url: "http://127.0.0.1:9000", warnAt: ${warnAt} }
`;
    expect(policyHash(parseGatewayYaml(yaml(0.5), "test"))).toBe(policyHash(parseGatewayYaml(yaml(0.5), "test")));
    expect(policyHash(parseGatewayYaml(yaml(0.7), "test"))).not.toBe(policyHash(parseGatewayYaml(yaml(0.5), "test")));
  });

  it("is the hash a gateway with a hand-built config writes, and the one its validated file gives", async () => {
    // The quota leaves out `per`, which the gateway reads as "user" and the schema fills in
    const quotas = [{ id: "q", match: { tool: "db__*" }, limit: 5, windowSeconds: 60 }] as unknown as GatewayConfig["quotas"];
    const { gw, events } = setup({ topics: [], quotas, rules: [{ id: "no-drop", match: { tool: "db__drop" }, action: "deny" }] });
    await gw.callTool("db__drop", { table: "t" });
    const yaml = "version: 1\nupstreams:\n  db: { command: node, args: [x.js] }\nrules:\n  - id: no-drop\n    match: { tool: db__drop }\n    action: deny\nquotas:\n  - { id: q, match: { tool: db__* }, limit: 5, windowSeconds: 60 }\ntaint: { mode: off }\n";
    expect(events[0]!.policyHash).toBe(policyHash(parseGatewayYaml(yaml, "test")));
  });

  it("is the same for a gateway and its file with a judge and a classifier, and changes with their thresholds", () => {
    const yaml = (warnAt: number) => `version: 1
upstreams:
  db: { command: node, args: [x.js] }
judge: { endpoint: "http://127.0.0.1:11434/v1", model: "qwen2.5:3b", minConfidence: 0.8 }
classifier: { url: "http://127.0.0.1:9000", warnAt: ${warnAt} }
`;
    const file = parsePolicyFile(yaml(0.5), "candidate.yaml");
    const simulated = policyHash({ ...file.policy, judge: file.judge, classifier: file.classifier });
    expect(simulated).toBe(policyHash(parseGatewayYaml(yaml(0.5), "test")));
    expect(policyHash(parseGatewayYaml(yaml(0.7), "test"))).not.toBe(simulated);
  });

  it("is the hash the simulator gives the policy file of a gateway with a hand-built config", async () => {
    // The quota leaves out `per`, which the gateway reads as "user" and the schema fills in
    const quotas = [{ id: "q", match: { tool: "db__*" }, limit: 5, windowSeconds: 60 }] as unknown as GatewayConfig["quotas"];
    const { gw, events } = setup({ topics: [], quotas, rules: [{ id: "no-drop", match: { tool: "db__drop" }, action: "deny" }] });
    await gw.callTool("db__drop", { table: "t" });
    const file = path.join(dir, "candidate.yaml");
    const yaml = "rules:\n  - id: no-drop\n    match: { tool: db__drop }\n    action: deny\nquotas:\n  - { id: q, match: { tool: db__* }, limit: 5, windowSeconds: 60 }\ntaint: { mode: off }\n";
    fs.writeFileSync(file, yaml);
    const logged = events[0]!.policyHash;
    expect(logged).toBe(policyHash(parsePolicyFile(fs.readFileSync(file, "utf8"), "candidate.yaml").policy));
    const log = await readAuditLog(Readable.from(events.map((event) => `${JSON.stringify(event)}\n`)));
    const report = await simulate({ log, baseline: loadPolicyFile(file), candidate: loadPolicyFile(file), options: { now: "2026-12-09T00:00:00.000Z" } });
    expect(report.policies.baseline).toMatchObject({ policyHash: logged });
    expect(report.notes.some((note) => note.includes("policyHash is not in the log"))).toBe(false);
  });
});

describe("gateway events", () => {
  it("stamps every event with the policy hash and ties the events of a call by callId", async () => {
    const { gw, config, events } = setup();
    await gw.listTools();
    await gw.callTool("db__query", { sql: "select 1" });
    await gw.callTool("db__drop", { table: "t" });
    const hash = policyHash(config);
    expect(events.length).toBeGreaterThanOrEqual(2);
    expect(events.every((event) => event.policyHash === hash)).toBe(true);
    const [allowed, denied] = [events.filter((e) => e.tool === "db__query"), events.filter((e) => e.tool === "db__drop")];
    expect(allowed.every((e) => typeof e.callId === "string")).toBe(true);
    expect(new Set([...allowed, ...denied].map((e) => e.callId)).size).toBe(2);
    expect(allowed.find((e) => e.type === "tool_call")).toMatchObject({ action: "forward" });
    expect(allowed.find((e) => e.type === "tool_response")?.callId).toBe(allowed.find((e) => e.type === "tool_call")?.callId);
    expect(denied[0]).toMatchObject({ type: "blocked", stage: "policy", action: "block", ruleId: "no-drop" });
  });

  it("changes the policy hash when the policy is reloaded, and carries the dashboard version", async () => {
    const { gw, config, events } = setup();
    await gw.listTools();
    await gw.callTool("db__query", { sql: "select 1" });
    const before = events[0]!.policyHash;
    expect(events[0]!.policyVersion).toBeUndefined();

    const dashboard = { url: "https://dash.test/api/v1/gateway/events", apiKey: "k", source: "t" };
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ data: { version: 7, policy: { rules: [{ id: "x", match: { tool: "db__query" }, action: "deny" }] } } }), { status: 200 })) as unknown as typeof fetch;
    await new PolicySync(config, dashboard, 60, fetchImpl, () => {}).refresh();
    events.length = 0;
    await gw.callTool("db__query", { sql: "select 1" });
    expect(events[0]!.policyHash).toBe(policyHash(config));
    expect(events[0]!.policyHash).not.toBe(before);
    expect(events[0]).toMatchObject({ policyVersion: 7, stage: "policy", action: "block" });
  });

  it("writes group names only as keyed hashes", async () => {
    const { gw, events } = setup({}, { user: "ayse", groups: ["finance-admins", "staff"] });
    await gw.listTools();
    await gw.callTool("db__query", { sql: "select 1" });
    expect(events.length).toBeGreaterThan(0);
    for (const event of events) expect(event.groups).toEqual(hashGroups(["finance-admins", "staff"], SALT));
    expect(JSON.stringify(events)).not.toContain("finance-admins");
    // The warn rule that matched on the group names is the one the simulator must be able to match again
    expect(events.find((e) => e.type === "warn")).toMatchObject({ ruleId: "admins-warn", stage: "policy", action: "warn" });
  });

  it("writes no groups when there is no salt to key them", async () => {
    const { gw, events } = setup({}, { user: "ayse", groups: ["staff"] });
    delete process.env[GROUP_SALT_ENV];
    await gw.listTools();
    await gw.callTool("db__query", { sql: "select 1" });
    expect(events.some((e) => e.groups !== undefined)).toBe(false);
  });

  it("writes topics only as keyed hashes, never the id or what the topic was found in", async () => {
    const { gw, events } = setup();
    await gw.listTools();
    const secret = "payroll of Ayse Yilmaz, TC 10000000146";
    const result = await gw.callTool("db__query", { sql: secret });
    expect(result.isError).toBe(true);
    const blocked = events.find((e) => e.type === "blocked" && e.ruleId === "no-salary");
    expect(blocked).toMatchObject({ topics: [hashTopic("salary", SALT)], saltId: saltId(SALT), stage: "policy", action: "block" });
    expect(hashTopic("salary", SALT)).not.toBe(hashGroup("salary", SALT));
    for (const event of events) {
      const added = { policyHash: event.policyHash, callId: event.callId, stage: event.stage, action: event.action, groups: event.groups, topics: event.topics, saltId: event.saltId };
      expect(JSON.stringify(added)).not.toMatch(/Ayse|Yilmaz|10000000146|payroll|salary/);
    }
  });

  it("writes no topics and no salt id without a salt", async () => {
    const { gw, events } = setup();
    delete process.env[GROUP_SALT_ENV];
    await gw.listTools();
    await gw.callTool("db__query", { sql: "payroll" });
    expect(events.find((e) => e.type === "blocked")).toMatchObject({ ruleId: "no-salary" });
    expect(events.some((e) => e.topics !== undefined || e.saltId !== undefined)).toBe(false);
  });

  it("detects the topics of a call's arguments once", async () => {
    const core = await import("@guardbee/guard-core");
    const detect = vi.spyOn(core, "detectTopics");
    const { gw } = setup();
    await gw.listTools();
    detect.mockClear();
    await gw.callTool("db__query", { sql: "select 1" });
    // Once for the arguments, once for the result
    expect(detect).toHaveBeenCalledTimes(2);
    detect.mockRestore();
  });

  it("writes none of the simulation fields with audit.simulationFields: false, and decides the same", async () => {
    const identity = { user: "ayse", groups: ["finance-admins"] };
    const on = setup({}, identity);
    const off = setup({ audit: { enabled: true, sink: "console", simulationFields: false } }, identity);
    for (const { gw } of [on, off]) {
      await gw.listTools();
      await gw.callTool("db__query", { sql: "payroll" });
      await gw.callTool("db__query", { sql: "select 1" });
    }
    expect(on.events.some((e) => SIMULATION_FIELDS.some((field) => e[field] !== undefined))).toBe(true);
    expect(off.events.filter((e) => SIMULATION_FIELDS.some((field) => e[field] !== undefined))).toEqual([]);
    const decisions = (events: AuditEvent[]) => events.map((e) => [e.type, e.tool, e.ruleId, e.reason]);
    expect(decisions(off.events)).toEqual(decisions(on.events));
    // The same event, shorter
    const length = (events: AuditEvent[]) => events.reduce((sum, e) => sum + JSON.stringify({ ...e, ts: "" }).length, 0);
    expect(length(off.events)).toBeLessThan(length(on.events));
  });

  it("hashes a caller's groups and a call's topics once, not once per event", async () => {
    const { gw, events } = setup({}, { user: "ayse", groups: ["finance-admins", "staff"] });
    await gw.listTools();
    await gw.callTool("db__query", { sql: "payroll" });
    await gw.callTool("db__query", { sql: "select 1" });
    const groups = events.map((e) => e.groups).filter((hashes) => hashes !== undefined);
    expect(groups.length).toBeGreaterThan(1);
    expect(groups.every((hashes) => hashes === groups[0])).toBe(true);
  });

  it("leaves topics out when no rule names a topic", async () => {
    const { gw, events } = setup({ rules: [] });
    await gw.listTools();
    await gw.callTool("db__query", { sql: "payroll" });
    expect(events.some((e) => e.topics !== undefined)).toBe(false);
  });
});

describe("hook events", () => {
  it("carry the policy hash, stage, action, taint and hashed topics, and no callId", () => {
    process.env[GROUP_SALT_ENV] = SALT;
    const events: AuditEvent[] = [];
    const audit = { log: (e: AuditEvent) => events.push(e), close: async () => {} } as unknown as AuditLogger;
    const config = gatewayConfig({ topics, rules: [{ id: "no-salary", match: { topic: "salary" }, action: "deny" }] });
    const engine = new HookEngine(config, audit, path.join(dir, "state"));
    const call = { agent: "claude-code", session: "h1", tool: "Bash", input: { command: "echo payroll" }, labels: [] };
    expect(engine.before(call).action).toBe("deny");
    expect(engine.before({ ...call, input: { command: "ls" } }).action).toBe("allow");
    expect(events[0]).toMatchObject({ type: "blocked", stage: "policy", action: "block", topics: hashTopics(["salary"], SALT), saltId: saltId(SALT), policyHash: policyHash(config) });
    expect(events[1]).toMatchObject({ type: "tool_call", action: "forward", policyHash: policyHash(config), taint: { sawUntrusted: false, sawSensitive: false } });
    expect(events.some((e) => e.callId !== undefined || e.groups !== undefined)).toBe(false);
  });

  it("carry none of the simulation fields with audit.simulationFields: false", () => {
    process.env[GROUP_SALT_ENV] = SALT;
    const events: AuditEvent[] = [];
    const audit = { log: (e: AuditEvent) => events.push(e), close: async () => {} } as unknown as AuditLogger;
    const config = gatewayConfig({ topics, rules: [{ id: "no-salary", match: { topic: "salary" }, action: "deny" }], audit: { enabled: true, sink: "console", simulationFields: false } });
    const engine = new HookEngine(config, audit, path.join(dir, "state"));
    expect(engine.before({ agent: "claude-code", session: "h1", tool: "Bash", input: { command: "echo payroll" }, labels: [] }).action).toBe("deny");
    expect(events[0]).toMatchObject({ type: "blocked", ruleId: "no-salary", tool: "Bash" });
    expect(events.filter((e) => SIMULATION_FIELDS.some((field) => e[field] !== undefined))).toEqual([]);
  });
});

describe("old and new logs", () => {
  async function newLog(file: string) {
    process.env[GROUP_SALT_ENV] = SALT;
    const audit = new AuditLogger({ enabled: true, sink: "file", filePath: file, includePayloads: true });
    const db = fakeUpstream("db", [{ name: "query", returns: "ok" }]);
    const gw = new Gateway([db], gatewayConfig({ topics, rules }), audit, undefined, { sessionId: "s1", identity: { user: "ayse", groups: ["finance-admins"] } });
    await gw.listTools();
    await gw.callTool("db__query", { sql: "select 1" });
    await gw.callTool("db__query", { sql: "payroll" });
    await audit.close();
  }

  it("keeps the hash chain valid with the new fields, also on a log that started without them", async () => {
    const file = path.join(dir, "audit.jsonl");
    const old = new AuditLogger({ enabled: true, sink: "file", filePath: file, includePayloads: true });
    old.log({ ts: "2026-01-01T00:00:00.000Z", type: "warn", reason: "written by an older gateway" });
    await old.close();
    await newLog(file);
    const text = fs.readFileSync(file, "utf8");
    expect(text).toContain("policyHash");
    expect(verifyAuditChain(text)).toMatchObject({ ok: true });
    // An edit of a new field breaks the chain like any other
    const tampered = text.replace(/"action":"forward"/, '"action":"allow"');
    expect(verifyAuditChain(tampered)).toMatchObject({ ok: false });
    expect(verifyAuditChain(text.replace(/"policyHash":"[0-9a-f]{64}"/, `"policyHash":"${"0".repeat(64)}"`))).toMatchObject({ ok: false });
  });

  it("is read by the simulator's reader, paired by callId, with its groups and policy", async () => {
    const file = path.join(dir, "audit.jsonl");
    await newLog(file);
    const log = await readAuditLog(file);
    expect(log.chain.status).toBe("intact");
    expect(log.policyHashes).toHaveLength(1);
    const calls = log.sessions[0]!.calls;
    expect(calls.map((c) => [c.pairing, c.outcome])).toEqual([
      ["callId", "answered"],
      ["callId", "refused"],
    ]);
    expect(calls[1]).toMatchObject({ topics: [hashTopic("salary", SALT)], groups: hashGroups(["finance-admins"], SALT) });
  });

  it("still reads a log with none of the new fields", async () => {
    const file = path.join(dir, "old.jsonl");
    const audit = new AuditLogger({ enabled: true, sink: "file", filePath: file, includePayloads: true });
    audit.log({ ts: "2026-01-01T00:00:00.000Z", type: "tool_call", tool: "db__query", labels: [], sessionId: "s", input: { a: 1 } });
    audit.log({ ts: "2026-01-01T00:00:01.000Z", type: "tool_response", tool: "db__query", labels: [], sessionId: "s", output: "ok" });
    await audit.close();
    const log = await readAuditLog(file);
    expect(log.chain.status).toBe("intact");
    expect(log.policyHashes).toEqual([]);
    expect(log.sessions[0]!.calls).toMatchObject([{ pairing: "sequence", outcome: "answered" }]);
  });
});

describe("sinks that receive the new fields", () => {
  const event: AuditEvent = {
    ts: "2026-10-14T12:00:00.000Z",
    type: "blocked",
    tool: "db__query",
    ruleId: "no-salary",
    labels: [],
    policyHash: "a".repeat(64),
    policyVersion: 7,
    callId: "c-1",
    stage: "policy",
    action: "block",
    groups: ["0f".repeat(16)],
    topics: ["salary"],
    hash: "h1",
  };

  it("formats CEF and syslog the same, on one line", () => {
    const plain = { ...event } as Partial<AuditEvent>;
    for (const key of ["policyHash", "policyVersion", "callId", "stage", "action", "groups", "topics"] as const) delete plain[key];
    expect(toCef(event, "1")).toBe(toCef(plain as AuditEvent, "1"));
    const syslog = toSyslog(event, { type: "syslog", host: "x", port: 514, protocol: "udp", format: "json", facility: 13 }, "1");
    expect(syslog).not.toContain("\n");
    expect(syslog).toContain('"policyHash"');
  });

  it("sends them to Splunk, Elasticsearch and the dashboard as extra JSON fields", async () => {
    // One fake fetch answers all three sinks; the dashboard and the exporters share it
    const sent: Record<string, string> = {};
    const fetchImpl = vi.fn(async (url: unknown, init?: RequestInit) => {
      sent[new URL(String(url)).host] = String(init?.body);
      return new Response('{"errors":false,"items":[]}', { status: 200, headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
    const url = "https://es.test";
    const audit = new AuditLogger(
      {
        enabled: true,
        sink: "console",
        includePayloads: true,
        dashboard: { url: "https://dash.test/api/v1/gateway/events", apiKey: "k", source: "t" },
        exporters: [
          { type: "splunk", url: "https://splunk.test/services/collector/event", token: "t" },
          { type: "elastic", url, index: "gb" },
        ],
      },
      fetchImpl,
    );
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const { hash: _hash, ...bare } = event;
    audit.log(bare);
    await audit.close();
    stderr.mockRestore();
    expect(Object.keys(sent).sort()).toEqual(["dash.test", "es.test", "splunk.test"]);
    for (const body of Object.values(sent)) {
      expect(body).toContain('"policyHash":"' + "a".repeat(64) + '"');
      expect(body).toContain('"topics":["salary"]');
    }
    expect((JSON.parse(sent["dash.test"]!) as { events: AuditEvent[] }).events[0]).toMatchObject({ policyVersion: 7, callId: "c-1", stage: "policy", action: "block" });
  });

  it("leaves the OpenTelemetry span events as they were", async () => {
    const { gw } = setup();
    await gw.listTools();
    await gw.callTool("db__drop", { table: "t" });
    const span = spanExporter.getFinishedSpans().find((s) => s.name === "tools/call db__drop")!;
    const blocked = span.events.find((e) => e.name === "guardbee.blocked")!;
    expect(Object.keys(blocked.attributes ?? {}).sort()).toEqual(["gen_ai.tool.name", "guardbee.rule_id"].concat("guardbee.reason").sort());
  });
});
