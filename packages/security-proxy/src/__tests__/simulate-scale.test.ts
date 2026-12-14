import { spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AuditLogger } from "../audit/logger.js";
import { GROUP_SALT_ENV, policyHash } from "../audit/simulation.js";
import { Gateway } from "../gateway/gateway.js";
import { readAuditLog } from "../simulate/reader.js";
import { simulate } from "../simulate/index.js";
import type { AuditConfig, AuditEvent } from "../types.js";
import { fakeUpstream, gatewayConfig } from "./fakes.js";
import { validated } from "./simulate-fixtures.js";

/**
 * The simulator over large logs: read line by line, replayed call by call.
 * The small logs run with every test run. With GUARDBEE_SIM_SCALE=1 the
 * measurements docs/policy-simulation.md quotes run too, as they take
 * seconds rather than milliseconds: the built CLI over logs of 100k and
 * 200k lines, with its time and peak memory, and what the simulation fields
 * cost the gateway per call and per audit line.
 *
 *   pnpm --filter @guardbee/mcp-security-proxy build
 *   GUARDBEE_SIM_SCALE=1 pnpm --filter @guardbee/mcp-security-proxy exec vitest run src/__tests__/simulate-scale.test.ts
 */
const SCALE = process.env["GUARDBEE_SIM_SCALE"] !== undefined;

const baseline = validated({
  labels: { db__query: ["sensitive"], web__fetch: ["untrusted"], mail__send: ["egress"] },
  rules: [
    { id: "no-drop", match: { tool: "db__query", args: { sql: "DROP*" } }, action: "deny" },
    { id: "watch-mail", match: { tool: "mail__send" }, action: "warn" },
  ],
  quotas: [{ id: "db-quota", match: { tool: "db__query" }, limit: 1000, windowSeconds: 60, per: "user" }],
  // The events below carry a fixed taint snapshot: a toxic-flow check would disagree with it
  taint: { mode: "off", basis: "capability" },
});
const candidate = validated({ ...baseline, rules: [{ id: "no-mail", match: { tool: "mail__send" }, action: "deny" }, ...baseline.rules] });

const TOOLS = ["db__query", "web__fetch", "mail__send", "docs__read"] as const;

/**
 * About `lines` events as the gateway writes them with payloads off: a
 * tool_call and a tool_response per call, over many sessions at once.
 */
async function writeLog(file: string, lines: number, options: { open?: boolean } = {}): Promise<void> {
  const audit = new AuditLogger({ enabled: true, sink: "file", filePath: file, includePayloads: false });
  const hash = policyHash(baseline);
  const start = Date.parse("2026-12-01T00:00:00.000Z");
  for (let call = 0; call < lines / 2; call++) {
    const session = `s-${call % 997}`;
    const tool = TOOLS[call % TOOLS.length]!;
    const labels = (baseline.labels[tool] ?? []) as string[];
    const ruleId = tool === "mail__send" ? "watch-mail" : undefined;
    // A call the log never ends: a check, then nothing, as when a gateway stops mid-call. No callId, as in an older log
    if (options.open && call % 2 === 1) {
      const { callId: _id, ...unpaired } = { sessionId: session, user: `user-${call % 97}`, tool, server: tool.split("__")[0], upstream: tool.split("__")[0], labels, policyHash: hash, callId: "", taint: { sawUntrusted: false, sawSensitive: false } };
      audit.log({ ...unpaired, ts: new Date(start + call * 50).toISOString(), type: "warn", stage: "anomaly", action: "warn", ruleId: "anomaly:call_burst", reason: "burst", input: { q: call } } as AuditEvent);
      continue;
    }
    const base = { sessionId: session, user: `user-${call % 97}`, tool, server: tool.split("__")[0], upstream: tool.split("__")[0], labels, policyHash: hash, callId: `c-${call}`, taint: { sawUntrusted: false, sawSensitive: false } };
    const ts = new Date(start + call * 50).toISOString();
    // A warn rule logs its warning before the call goes out
    if (ruleId) audit.log({ ...base, ts, type: "warn", stage: "policy", action: "warn", ruleId, reason: `policy rule ${ruleId}`, input: { sql: `SELECT ${call}`, q: call } } as AuditEvent);
    audit.log({ ...base, ts, type: "tool_call", action: "forward", ...(ruleId ? { ruleId } : {}), input: { sql: `SELECT ${call}`, q: call } } as AuditEvent);
    audit.log({ ...base, ts, type: "tool_response", output: "ok" } as AuditEvent);
  }
  await audit.close();
}

async function measure(lines: number, options: { open?: boolean } = {}) {
  const file = path.join(dir, `scale-${lines}${options.open ? "-open" : ""}.jsonl`);
  await writeLog(file, lines, options);
  const heapBefore = process.memoryUsage().heapUsed;
  const started = performance.now();
  const log = await readAuditLog(file);
  const report = await simulate({ log, baseline: { policy: baseline }, candidate: { policy: candidate }, options: { now: "2026-12-09T00:00:00.000Z" } });
  const ms = performance.now() - started;
  const heapMb = (process.memoryUsage().heapUsed - heapBefore) / 1024 / 1024;
  return { report, ms, heapMb };
}

let dir: string;
beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "gb-sim-scale-"));
});
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("simulate at scale", () => {
  it("replays a 10k-line log", async () => {
    const { report, ms } = await measure(10_000);
    expect(report.source.calls).toBe(5000);
    expect(report.fidelity).toMatchObject({ compared: 5000, mismatches: 0 });
    expect(report.totals["newly-blocked"].exact).toBe(1250);
    expect(ms).toBeLessThan(15_000);
  }, 30_000);

  it("stays linear when half the calls never end", async () => {
    const { report, ms } = await measure(20_000, { open: true });
    expect(report.source.calls).toBe(5000);
    expect(report.source.open).toBe(5000);
    expect(ms).toBeLessThan(15_000);
  }, 30_000);

  it.skipIf(!SCALE)("measures the CLI's time and peak memory over 100k and 200k lines", async () => {
    const cli = path.join(__dirname, "..", "..", "dist", "cli.js");
    fs.writeFileSync(path.join(dir, "baseline.json"), JSON.stringify(baseline));
    fs.writeFileSync(path.join(dir, "candidate.json"), JSON.stringify(candidate));
    // The CLI process reports its own peak resident set size as it exits
    const peak = 'data:text/javascript,process.on("exit",()=>process.stderr.write(`maxRSS ${process.resourceUsage().maxRSS}\\n`))';
    const rows: { lines: number; calls: number; open: number; seconds: number; rssMb: number }[] = [];
    for (const [lines, open] of [[100_000, false], [200_000, false], [100_000, true]] as const) {
      const file = path.join(dir, `cli-${lines}${open ? "-open" : ""}.jsonl`);
      await writeLog(file, lines, { open });
      const started = performance.now();
      const run = spawnSync(process.execPath, ["--import", peak, cli, "simulate", file, "--policy", "candidate.json", "--baseline", "baseline.json", "--format", "json", "--out", "report.json"], { cwd: dir, encoding: "utf8" });
      const seconds = (performance.now() - started) / 1000;
      expect(run.status, run.stderr).toBe(0);
      const report = JSON.parse(fs.readFileSync(path.join(dir, "report.json"), "utf8")) as { source: { calls: number; open: number } };
      const rssMb = Number(/maxRSS (\d+)/.exec(run.stderr)![1]) / 1024;
      const written = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).length;
      rows.push({ lines: written, calls: report.source.calls, open: report.source.open, seconds, rssMb });
    }
    const [small, large] = rows;
    const perCallKb = ((large!.rssMb - small!.rssMb) * 1024) / (large!.calls - small!.calls);
    // What the process holds before the first call: Node, the code, the read buffers
    const fixedMb = small!.rssMb - (perCallKb * small!.calls) / 1024;
    for (const row of rows) console.log(`simulate CLI: ${row.lines} lines, ${row.calls} calls, ${row.open} open, ${row.seconds.toFixed(1)} s, peak RSS ${Math.round(row.rssMb)} MB`);
    console.log(`simulate CLI: about ${perCallKb.toFixed(1)} KB per call on top of ${Math.round(fixedMb)} MB`);
    expect(large!.calls).toBe(100_000);
    expect(large!.seconds).toBeLessThan(120);
  }, 600_000);

  it.skipIf(!SCALE)("measures what the simulation fields cost the gateway per call and per line", async () => {
    process.env[GROUP_SALT_ENV] = "scale-salt";
    const cost = async (simulationFields: boolean) => {
      const file = path.join(dir, `fields-${simulationFields}.jsonl`);
      const audit: AuditConfig = { enabled: true, sink: "file", filePath: file, includePayloads: false, simulationFields };
      const logger = new AuditLogger(audit);
      const config = gatewayConfig({
        audit,
        labels: { db__query: ["sensitive"] },
        topics: [{ id: "salary", terms: ["payroll"], minMatches: 1 }],
        rules: [
          { id: "no-salary", match: { topic: "salary", tool: "db__query" }, action: "deny" },
          { id: "eng-watch", match: { group: "eng", tool: "db__*" }, action: "warn" },
        ],
      });
      const gw = new Gateway([fakeUpstream("db", [{ name: "query", returns: "ok" }])], config, logger, undefined, { sessionId: "s1", identity: { user: "ayse", groups: ["eng", "finance", "ops"] } });
      await gw.listTools();
      const calls = 20_000;
      // Warm up, then time
      for (let i = 0; i < 2000; i++) await gw.callTool("db__query", { table: `t${i}` });
      const started = performance.now();
      for (let i = 0; i < calls; i++) await gw.callTool("db__query", { table: `t${i}` });
      const usPerCall = ((performance.now() - started) * 1000) / calls;
      await logger.close();
      const lines = fs.readFileSync(file, "utf8").trim().split("\n");
      return { usPerCall, bytesPerLine: lines.reduce((sum, line) => sum + Buffer.byteLength(line) + 1, 0) / lines.length };
    };
    try {
      const rounds: { on: Awaited<ReturnType<typeof cost>>; off: Awaited<ReturnType<typeof cost>> }[] = [];
      for (let round = 0; round < 3; round++) rounds.push({ on: await cost(true), off: await cost(false) });
      const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
      const on = { us: median(rounds.map((r) => r.on.usPerCall)), bytes: rounds[0]!.on.bytesPerLine };
      const off = { us: median(rounds.map((r) => r.off.usPerCall)), bytes: rounds[0]!.off.bytesPerLine };
      console.log(`gateway: simulationFields on ${on.us.toFixed(0)} µs/call, ${Math.round(on.bytes)} B/line; off ${off.us.toFixed(0)} µs/call, ${Math.round(off.bytes)} B/line`);
      expect(on.bytes).toBeGreaterThan(off.bytes);
    } finally {
      delete process.env[GROUP_SALT_ENV];
    }
  }, 600_000);
});
