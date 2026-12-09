import { spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CHANGE_KINDS, DEFAULT_FAIL_ON, REPORT_SCHEMA, SIMULATE_USAGE, parseFailOn, renderSimulationMarkdown, renderSimulationText, sanitize, simulateCommand, type SimulationReport } from "../simulate/index.js";
import { scenarioPolicy, writeScenarios } from "./simulate-fixtures.js";

// Runs the built CLI for the exit codes, as cli-bin.test.ts does: turbo builds before test
const cli = path.join(__dirname, "..", "..", "dist", "cli.js");
const NOW = "2026-12-09T00:00:00Z";

let dir: string;
let logOn: string;
let logOff: string;

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "gb-sim-cli-"));
  logOn = await writeScenarios(dir, { includePayloads: true });
  logOff = await writeScenarios(dir, { includePayloads: false });
  const scenario = scenarioPolicy();
  const base = scenario.policy;
  // The gateway's judge and classifier settings are part of what decides: the files carry them, as guardbee-proxy.yaml does
  const models = { version: 1, hooks: {}, judge: { endpoint: "http://127.0.0.1:11434/v1", ...scenario.judge }, classifier: { url: "http://127.0.0.1:9", ...scenario.classifier } };
  fs.writeFileSync(path.join(dir, "base.json"), JSON.stringify({ ...models, ...base }));
  // Both mail rules gone and the taint check off: the rival mail goes out
  const open = { ...models, ...base, rules: base.rules.filter((rule) => !rule.id.endsWith("mail")), taint: { mode: "off", basis: "capability" } };
  fs.writeFileSync(path.join(dir, "open.json"), JSON.stringify(open));
  fs.writeFileSync(path.join(dir, "broken.yaml"), "rules:\n  - id: x\n    action: explode\n");
  const lines = fs.readFileSync(logOn, "utf8").split("\n");
  lines[3] = lines[3]!.replace('"s-bob"', '"s-eve"');
  fs.writeFileSync(path.join(dir, "tampered.jsonl"), lines.join("\n"));
  // The same events with no hash on any of them: a log without a chain
  const unchained = fs
    .readFileSync(logOn, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const { hash: _hash, prevHash: _prev, ...rest } = JSON.parse(line) as Record<string, unknown>;
      return JSON.stringify(rest);
    });
  fs.writeFileSync(path.join(dir, "unchained.jsonl"), `${unchained.join("\n")}\n`);
  // As a gateway from before policyHash wrote it
  fs.writeFileSync(path.join(dir, "unhashed.jsonl"), `${unchained.map((line) => JSON.stringify({ ...JSON.parse(line), policyHash: undefined })).join("\n")}\n`);
  fs.writeFileSync(path.join(dir, "stale.json"), JSON.stringify({ ...models, ...base, rules: base.rules.filter((rule) => rule.id !== "no-rival-mail") }));
}, 60_000);

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

function run(...args: string[]) {
  return spawnSync(process.execPath, [cli, "simulate", ...args, "--now", NOW], { cwd: dir, encoding: "utf8", timeout: 30_000, env: { ...process.env, NO_COLOR: "1" } });
}

async function inProcess(args: string[], options: { env?: NodeJS.ProcessEnv; isTTY?: boolean } = {}) {
  let stdout = "";
  let stderr = "";
  const code = await simulateCommand([...args, "--now", NOW], { stdout: (text) => (stdout += text), stderr: (text) => (stderr += text), env: options.env ?? {}, isTTY: options.isTTY ?? false, cwd: dir });
  return { code, stdout, stderr };
}

describe("guardbee-proxy simulate: exit codes", () => {
  it("0: no change the gate fails on", () => {
    const result = run(logOn, "--policy", "base.json", "--baseline", "base.json");
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Policy simulation: base.json vs base.json");
    expect(result.stdout).toMatch(/Gate\s+passed/);
  });

  it("1: the candidate newly allows a call", () => {
    const result = run(logOn, "--policy", "open.json", "--baseline", "base.json");
    expect(result.status).toBe(1);
    expect(result.stdout).toMatch(/Gate\s+FAILED/);
    expect(result.stdout).toContain("mail__send");
  });

  it("0 again when the gate looks only at tightenings", () => {
    expect(run(logOn, "--policy", "open.json", "--baseline", "base.json", "--fail-on", "newly-blocked").status).toBe(0);
  });

  it.each([
    [["missing.jsonl", "--policy", "base.json", "--baseline", "base.json"], "audit log not found"],
    [["scenarios-on.jsonl", "--baseline", "base.json"], "missing --policy"],
    [["scenarios-on.jsonl", "--policy", "broken.yaml", "--baseline", "base.json"], "candidate policy: Invalid broken.yaml"],
    [["scenarios-on.jsonl", "--policy", "base.json", "--baseline", "base.json", "--fail-on", "everything"], "unknown --fail-on value: everything"],
    [["scenarios-on.jsonl", "--policy", "base.json", "--baseline", "base.json", "--frobnicate"], "unknown flag --frobnicate"],
    [["scenarios-on.jsonl", "--policy", "base.json", "--baseline", "base.json", "--min-coverage", "1.5"], "--min-coverage takes a ratio from 0 to 1"],
    [["scenarios-on.jsonl", "--policy", "base.json", "--baseline", "base.json", "--format", "html"], "--format is text, md, json"],
    [["scenarios-on.jsonl", "--policy", "base.json"], "no baseline policy"],
    [["tampered.jsonl", "--policy", "base.json", "--baseline", "base.json", "--require-chain"], "--require-chain: the hash chain is broken at line 4"],
    [["unchained.jsonl", "--policy", "base.json", "--baseline", "base.json", "--require-chain"], "--require-chain: the log has no hash chain"],
  ])("2: %j", (args, message) => {
    const result = run(...args);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain(message);
    expect(result.stdout).toBe("");
  });

  it("only warns about a broken chain without --require-chain", () => {
    const result = run("tampered.jsonl", "--policy", "base.json", "--baseline", "base.json");
    expect(result.status).toBe(0);
    expect(result.stderr).toContain("hash chain is broken at line 4");
    expect(result.stdout).toContain("hash chain BROKEN at line 4");
  });

  it("3: exact coverage below --min-coverage", () => {
    // Without the arguments, the rules the candidate changes cannot be decided for sure, so 30% of the calls are not exact.
    // The same policy on both sides would be exact whatever is missing, as the simulator reads the logged decision then.
    // open.json also has an exact loosening, which would fail the gate first, so the gate looks only at blocks.
    const result = run(logOff, "--policy", "open.json", "--baseline", "base.json", "--fail-on", "newly-blocked", "--min-coverage", "0.99");
    expect(result.status).toBe(3);
    expect(result.stdout).toMatch(/Gate\s+LOW COVERAGE/);
  });

  it("3: calls left undetermined cannot pass the gate", async () => {
    const { stdout } = await inProcess([logOn, "--policy", "base.json", "--baseline", "base.json", "--format", "json"]);
    const cut = JSON.parse(stdout) as SimulationReport;
    cut.gate.undetermined = 2;
    cut.gate.exitCode = 3;
    expect(renderSimulationText(cut)).toMatch(/Gate\s+UNDETERMINED\s+2 calls had more decision paths than were tried/);
    expect(renderSimulationMarkdown(cut)).toContain("**Gate: ❌ UNDETERMINED**");
    cut.gate.belowCoverage = true;
    cut.gate.minCoverage = 0.99;
    expect(renderSimulationText(cut)).toMatch(/Gate\s+LOW COVERAGE.*; 2 calls had more decision paths/);
  });

  it("1 wins over 3", () => {
    expect(run(logOn, "--policy", "open.json", "--baseline", "base.json", "--min-coverage", "1").status).toBe(1);
  });
});

describe("guardbee-proxy simulate: the group salt file", () => {
  const args = (salt: string) => [logOn, "--policy", "base.json", "--baseline", "base.json", "--group-salt-file", salt];

  it("reads a private salt file", async () => {
    fs.writeFileSync(path.join(dir, "salt-ok"), "the-salt\n", { mode: 0o600 });
    expect((await inProcess(args("salt-ok"))).code).toBe(0);
  });

  it.skipIf(process.platform === "win32")("refuses one others can read, a symlink and a FIFO, as the gateway does, without waiting on the FIFO", async () => {
    fs.writeFileSync(path.join(dir, "salt-open"), "the-salt\n", { mode: 0o644 });
    fs.chmodSync(path.join(dir, "salt-open"), 0o644);
    fs.symlinkSync(path.join(dir, "salt-ok"), path.join(dir, "salt-link"));
    expect(spawnSync("mkfifo", [path.join(dir, "salt-fifo")]).status).toBe(0);
    for (const [file, problem] of [
      ["salt-open", "can be read or written by others, mode 0644 instead of 0600"],
      ["salt-link", "is a symbolic link"],
      ["salt-fifo", "is not a regular file"],
    ]) {
      const { code, stderr } = await inProcess(args(path.join(dir, file!)));
      expect(code, file).toBe(2);
      expect(stderr).toContain(`${problem}; it must be a regular file owned by this user with mode 0600`);
    }
  });

  it.skipIf(process.platform === "win32")("leaves out the salt file next to the log with a warning when it is not private", async () => {
    const log = path.join(dir, "salted.jsonl");
    fs.copyFileSync(logOn, log);
    fs.writeFileSync(`${log}.salt`, "the-salt\n", { mode: 0o644 });
    fs.chmodSync(`${log}.salt`, 0o644);
    const { code, stderr } = await inProcess([log, "--policy", "base.json", "--baseline", "base.json"]);
    expect(code).toBe(0);
    expect(stderr).toContain("salted.jsonl.salt can be read or written by others, mode 0644 instead of 0600, so it is not used");
  });
});

describe("guardbee-proxy simulate: --fail-on", () => {
  it("takes its default from the code, in the usage text and in the guide", () => {
    const defaults = DEFAULT_FAIL_ON.join(",");
    expect(SIMULATE_USAGE).toContain(`default ${defaults}`);
    const guide = fs.readFileSync(path.join(__dirname, "..", "..", "..", "..", "docs", "policy-simulation.md"), "utf8");
    expect(guide).toContain(`\`${defaults}\``);
    const help = spawnSync(process.execPath, [cli, "--help"], { encoding: "utf8" });
    expect(help.stdout).toContain(`[--fail-on ${defaults}]`);
  });

  it("maps masking to both masking kinds, and any to every kind", () => {
    expect(parseFailOn("masking")).toEqual(["masking-removed", "mask-changed"]);
    expect(parseFailOn("any")).toEqual([...CHANGE_KINDS]);
    expect(parseFailOn("newly-blocked, masking")).toEqual(["newly-blocked", "masking-removed", "mask-changed"]);
  });
});

describe("guardbee-proxy simulate: output", () => {
  it("writes the JSON report with its schema, the same bytes twice", async () => {
    const once = await inProcess([logOn, "--policy", "open.json", "--baseline", "base.json", "--format", "json"]);
    const twice = await inProcess([logOn, "--policy", "open.json", "--baseline", "base.json", "--format", "json"]);
    expect(once.stdout).toBe(twice.stdout);
    const report = JSON.parse(once.stdout) as SimulationReport;
    expect(report.schema).toBe(REPORT_SCHEMA);
    expect(report.gate.exitCode).toBe(once.code);
    expect(report.source.file).toBe("scenarios-on.jsonl");
  });

  it("puts the summary first: period, log, baseline, coverage, then the totals", async () => {
    const { stdout } = await inProcess([logOff, "--policy", "open.json", "--baseline", "base.json"]);
    const order = ["Period", "Log", "Baseline", "Coverage", "newly blocked", "Newly allowed", "Notes", "Gate"].map((word) => stdout.indexOf(word));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(stdout).toContain("missing: arguments");
    expect(stdout).toMatch(/possible: .*arguments logged only as a hash/);
  });

  it("shows where the policy changed during the period, by dashboard version and hash", async () => {
    const { stdout } = await inProcess([logOn, "--policy", "base.json", "--baseline", "base.json", "--format", "json"]);
    const report = JSON.parse(stdout) as SimulationReport;
    expect(report.source).toMatchObject({ policyChanges: 0, policies: [expect.objectContaining({ line: 1 })] });
    expect(renderSimulationText(report)).not.toMatch(/^Policy {4}/m);
    report.source.policies = [
      { line: 1, ts: "2026-12-01T09:00:00.000Z", policyHash: "a".repeat(64), policyVersion: 12 },
      { line: 40, ts: "2026-12-01T10:00:00.000Z", policyHash: "b".repeat(64), policyVersion: "13\u001b[2J" },
    ];
    report.source.policyChanges = 1;
    expect(renderSimulationText(report)).toMatch(/^Policy {4}changed once: v12 aaaaaaaa from line 1 → v13� bbbbbbbb from line 40$/m);
    expect(renderSimulationMarkdown(report)).toContain("| Policy | changed once: v12 aaaaaaaa from line 1 → v13");
  });

  it("says how many gateway processes wrote the log", async () => {
    const { stdout } = await inProcess([logOn, "--policy", "base.json", "--baseline", "base.json", "--format", "json"]);
    const report = JSON.parse(stdout) as SimulationReport;
    expect(report.source.processes).toEqual({ count: expect.any(Number), known: true, fromStart: expect.any(Boolean) });
    expect(renderSimulationText(report)).toMatch(/\d+ gateway process/);
    report.source.processes = { count: 0, known: false, fromStart: false };
    expect(renderSimulationText(report)).toContain("writers not told apart");
  });

  it("colors a terminal, not a pipe, NO_COLOR or a file", async () => {
    const args = [logOn, "--policy", "open.json", "--baseline", "base.json"];
    expect((await inProcess(args, { isTTY: true })).stdout).toContain("\u001b[");
    expect((await inProcess(args)).stdout).not.toContain("\u001b[");
    expect((await inProcess(args, { isTTY: true, env: { NO_COLOR: "1" } })).stdout).not.toContain("\u001b[");
    expect((await inProcess([...args, "--color"])).stdout).toContain("\u001b[");
    const out = path.join(dir, "report.txt");
    const written = await inProcess([...args, "--out", out], { isTTY: true });
    expect(fs.readFileSync(out, "utf8")).not.toContain("\u001b[");
    expect(written.stdout).toMatch(/^Wrote .*report\.txt: \d+ changes? over \d+ calls?, gate FAILED\n$/);
  });

  it("picks Markdown from the --out extension", async () => {
    const out = path.join(dir, "summary.md");
    await inProcess([logOn, "--policy", "open.json", "--baseline", "base.json", "--out", out]);
    const md = fs.readFileSync(out, "utf8");
    expect(md).toMatch(/^## Policy simulation: `open\.json` vs `base\.json`/);
    expect(md).toContain("**Gate: ❌ FAILED**");
    expect(md).toContain("| Tool | Rule | Calls |");
  });

  it("lists baseline mismatches on request", async () => {
    // A log from before policyHash, and a baseline without no-rival-mail: the rival mail is decided otherwise than the gateway did
    const plain = await inProcess(["unhashed.jsonl", "--policy", "base.json", "--baseline", "stale.json"]);
    const listed = await inProcess(["unhashed.jsonl", "--policy", "base.json", "--baseline", "stale.json", "--show-mismatches"]);
    expect(plain.stdout).toContain("list them with --show-mismatches");
    expect(listed.stdout).toContain("Baseline mismatches");
  });

  it("reports only the calls the filters keep", async () => {
    const { stdout } = await inProcess([logOn, "--policy", "open.json", "--baseline", "base.json", "--user", "bob", "--format", "json"]);
    const report = JSON.parse(stdout) as SimulationReport;
    expect(report.changes.length).toBeGreaterThan(0);
    expect(report.changes.every((group) => group.examples.every((call) => call.user === "bob"))).toBe(true);
  });

  it("compares with the logged decisions under --baseline recorded", async () => {
    const { stdout, code } = await inProcess([logOn, "--policy", "open.json", "--baseline", "recorded"]);
    expect(stdout).toContain("vs the logged decisions");
    // The settings the log was written under are not known: the loosening is possible, and fails a strict gate
    expect(stdout).toMatch(/newly allowed\s+0\s+[1-9]/);
    expect(code).toBe(0);
    expect((await inProcess([logOn, "--policy", "open.json", "--baseline", "recorded", "--strict"])).code).toBe(1);
  });
});

describe("rendering text from the log", () => {
  async function report(): Promise<SimulationReport> {
    const { stdout } = await inProcess([logOn, "--policy", "open.json", "--baseline", "base.json", "--format", "json"]);
    return JSON.parse(stdout) as SimulationReport;
  }

  it("strips escape sequences and replaces controls and bidi overrides", () => {
    expect(sanitize("\u001b[2J\u001b[31mred\u001b[0m")).toBe("��red�");
    expect(sanitize("rule‮evil")).toBe("rule�evil");
    expect(sanitize("a\nb\tc​d")).toBe("a�b�c�d");
    expect(sanitize("\u001b]8;;https://evil.example\u0007link")).toBe("�link");
    expect([...sanitize("x".repeat(200))]).toHaveLength(80);
  });

  it("never prints a tool name, user or rule from the log as it is", async () => {
    const hostile = await report();
    const group = hostile.changes[0]!;
    group.tool = "mail__send\u001b[2J‮";
    group.before = { ...group.before, ruleId: "rule\u001b]0;pwned\u0007" };
    group.examples = group.examples.map((call) => ({ ...call, user: "bob\u001b[31m", sessionId: "s⁦x" }));
    for (const text of [renderSimulationText(hostile), renderSimulationMarkdown(hostile)]) {
      expect(text).not.toMatch(/[\u001b‮⁦\u0007]/);
      expect(text).toContain("mail__send");
    }
  });

  it("shows a change kind or coverage share from a newer report by its name", async () => {
    const newer = await report();
    const kind = "some-future-kind" as SimulationReport["changes"][number]["kind"];
    newer.changes = [{ ...newer.changes[0]!, kind, certainty: "possible" }];
    (newer.totals as Record<string, { exact: number; possible: number }>)[kind] = { exact: 2, possible: 0 };
    Object.assign(newer.coverage, { undetermined: 0.25 });
    newer.changes[0]!.unknownInputs = ["truncated" as never];
    for (const text of [renderSimulationText(newer), renderSimulationMarkdown(newer)]) {
      expect(text).toContain("some-future-kind");
      expect(text).toContain("25% undetermined");
      expect(text).toContain("truncated");
    }
  });

  it("cuts long lists short and says how many more", async () => {
    const many = await report();
    const group = many.changes[0]!;
    many.changes = Array.from({ length: 14 }, (_, i) => ({ ...group, tool: `tool_${i}`, calls: 2 }));
    expect(renderSimulationText(many)).toContain("… 4 more, 8 calls");
    expect(renderSimulationMarkdown(many)).toContain("… 4 more, 8 calls");
    many.changes = [{ ...group, calls: 9 }];
    expect(renderSimulationText(many)).toMatch(/… \d+ more calls/);
  });
});
