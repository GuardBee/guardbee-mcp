import fs from "fs";
import os from "os";
import path from "path";
import { Readable } from "stream";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AuditLogger } from "../audit/logger.js";
import { AuditLogReader, readAuditLog, type CallRecord, type LoggedEvent } from "../simulate/reader.js";
import { Gateway } from "../gateway/gateway.js";
import type { AuditEvent } from "../types.js";
import { fakeUpstream, gatewayConfig } from "./fakes.js";
import { writeHook, writeInterleaved, writeRepeatedBlocks, writeStdio, writeTwoSessions } from "./simulate-fixtures.js";

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "gb-sim-reader-"));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const summary = (call: CallRecord) => ({ tool: call.tool, outcome: call.outcome, rule: call.refusal?.event.ruleId ?? call.call?.event.ruleId, approval: call.approval });

/** Rewrite a log through AuditLogger, so an edited event still has a valid chain. */
async function rechain(file: string, edit: (event: LoggedEvent, index: number) => LoggedEvent): Promise<string> {
  const events = fs
    .readFileSync(file, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as LoggedEvent);
  const out = file.replace(/\.jsonl$/, "-rechained.jsonl");
  const audit = new AuditLogger({ enabled: true, sink: "file", filePath: out, includePayloads: true });
  for (const [index, { hash: _hash, prevHash: _prev, ...event }] of events.entries()) audit.log(edit(event as LoggedEvent, index) as AuditEvent);
  await audit.close();
  return out;
}

/** A gateway log as an older gateway wrote it: without the fields the simulator schema added. */
const legacy = (file: string) =>
  rechain(file, (event) => {
    const { policyHash: _h, policyVersion: _v, callId: _c, stage: _s, action: _a, groups: _g, topics: _t, saltId: _salt, processId: _p, ...old } = event;
    return old;
  });

describe("readAuditLog: gateway logs", () => {
  it("groups calls per session with payloads on", async () => {
    const log = await readAuditLog(await writeTwoSessions(dir, true));
    expect(log.chain).toMatchObject({ status: "intact", events: 15 });
    expect(log.malformed.count).toBe(0);
    expect(log.events).toBe(15);
    expect(log.sessions.map((s) => s.sessionId)).toEqual(["s-alice", "s-bob"]);

    const [alice, bob] = log.sessions;
    expect(alice!.calls.map(summary)).toEqual([
      { tool: "github__get_issue", outcome: "answered", rule: undefined, approval: undefined },
      { tool: "mail__send", outcome: "answered", rule: "ask-before-mail", approval: "approved" },
      { tool: "github__get_file_contents", outcome: "answered", rule: undefined, approval: undefined },
      { tool: "github__create_pull_request", outcome: "refused", rule: undefined, approval: undefined },
      { tool: "mail__send", outcome: "refused", rule: "no-rival-mail", approval: undefined },
    ]);
    expect(bob!.calls.map(summary)).toEqual([
      { tool: "db__query", outcome: "answered", rule: "watch-db", approval: undefined },
      { tool: "db__query", outcome: "answered", rule: "salaries-masked", approval: undefined },
      { tool: "mail__send", outcome: "refused", rule: "ask-before-mail", approval: "declined" },
    ]);

    const pr = alice!.calls[3]!;
    expect(pr.refusal!.event.type).toBe("toxic_flow");
    expect(pr.refusedAfterCall).toBe(false);
    expect(pr.taint).toEqual({ sawUntrusted: true, sawSensitive: true });
    expect(pr.args).toEqual({ owner: "acme", repo: "site", title: "roadmap" });
    expect(pr.labels).toEqual(["egress"]);
    expect(pr.user).toBe("alice");

    // Taint before the call, not after: the first read starts clean
    expect(alice!.calls[0]!.taint).toEqual({ sawUntrusted: false, sawSensitive: false });
    const salaries = bob!.calls[1]!;
    expect(salaries.args).toEqual({ table: "salaries" });
    expect(salaries.output).toBeDefined();
    expect(salaries.events.map((e) => e.event.type)).toEqual(["tool_call", "tool_response"]);
    expect(log.payloads).toEqual({ input: 10, inputHash: 0, output: 5 });
  });

  it("reads the same traffic with payloads off, paired by the same argument hashes", async () => {
    const on = await readAuditLog(await writeTwoSessions(dir, true));
    const off = await readAuditLog(await writeTwoSessions(dir, false));
    expect(off.chain.status).toBe("intact");
    expect(off.payloads).toEqual({ input: 0, inputHash: 10, output: 0 });
    const calls = (log: typeof on) => log.sessions.flatMap((s) => s.calls);
    expect(calls(off).map(summary)).toEqual(calls(on).map(summary));
    expect(calls(off).every((call) => call.args === undefined && call.output === undefined)).toBe(true);
    // The hash the reader computes from logged arguments is the one AuditLogger writes without them
    expect(calls(off).map((call) => call.inputHash)).toEqual(calls(on).map((call) => call.inputHash));
    expect(calls(off).every((call) => /^[0-9a-f]{64}$/.test(call.inputHash!))).toBe(true);
  });

  it("treats a stdio log as one session", async () => {
    const log = await readAuditLog(await legacy(await writeStdio(dir)));
    expect(log.sessions).toHaveLength(1);
    expect(log.sessions[0]!.sessionId).toBeUndefined();
    expect(log.sessions[0]!.calls.map((call) => [call.id, call.tool, call.outcome])).toEqual([
      ["stdio#1", "db__query", "answered"],
      ["stdio#2", "github__get_issue", "answered"],
    ]);
  });

  it("keeps overlapping calls of one tool apart by their arguments", async () => {
    const log = await readAuditLog(await writeInterleaved(dir, "fifo"));
    const calls = log.sessions[0]!.calls;
    expect(calls).toHaveLength(2);
    expect(calls.map((call) => call.args)).toEqual([{ table: "orders" }, { table: "invoices" }]);
    expect(calls.map((call) => call.events.map((e) => e.event.type))).toEqual([
      ["warn", "tool_call", "tool_response"],
      ["warn", "tool_call", "tool_response"],
    ]);
    expect(calls.map((call) => JSON.stringify(call.output))).toEqual([expect.stringContaining("orders"), expect.stringContaining("invoices")]);
  });

  it("can only pair answers in order without callId, and pairs them exactly with it", async () => {
    const file = await legacy(await writeInterleaved(dir, "lifo"));
    const sequenced = (await readAuditLog(file)).sessions[0]!.calls;
    expect(sequenced.every((call) => call.pairing === "sequence" && call.outcome === "answered")).toBe(true);
    // The second call answered first: in order, its answer lands on the first call
    expect(JSON.stringify(sequenced[0]!.output)).toContain("invoices");

    // The same log as a gateway that writes callId would have written it
    const table = (event: LoggedEvent) => JSON.stringify(event.input ?? event.output ?? "").match(/orders|invoices/)?.[0];
    const withIds = await rechain(file, (event) => ({ ...event, callId: `call-${table(event)}` }));
    const exact = (await readAuditLog(withIds)).sessions[0]!.calls;
    expect(exact.map((call) => [call.id, call.pairing])).toEqual([
      ["call-orders", "callId"],
      ["call-invoices", "callId"],
    ]);
    expect(JSON.stringify(exact[0]!.output)).toContain("orders");
    expect(JSON.stringify(exact[1]!.output)).toContain("invoices");
  });

  it("does not turn an anomaly follow-up or a resource read into a call", async () => {
    const log = await readAuditLog(await writeRepeatedBlocks(dir));
    const session = log.sessions[0]!;
    expect(session.calls.map((call) => [call.outcome, call.events.map((e) => e.event.ruleId)])).toEqual([
      ["refused", ["no-deletes"]],
      ["refused", ["no-deletes", "anomaly:repeated_blocks"]],
      ["refused", ["no-deletes"]],
    ]);
    expect(session.other.map((e) => e.event.type)).toEqual(["resource_read"]);
  });
});

describe("readAuditLog: guardbee-hook logs", () => {
  it("reads hook events like gateway events", async () => {
    const log = await readAuditLog(await writeHook(dir));
    expect(log.sessions.map((s) => s.sessionId)).toEqual(["cc-1"]);
    const calls = log.sessions[0]!.calls;
    expect(calls.map((call) => [call.tool, call.outcome, call.approval])).toEqual([
      ["Bash", "answered", "asked"],
      ["WebFetch", "answered", undefined],
      ["Read", "answered", undefined],
      ["Bash", "refused", undefined],
    ]);
    // The person allowed the push in Claude Code: no tool_call, the result follows the question
    expect(calls[0]!.events.map((e) => e.event.type)).toEqual(["approval", "tool_response"]);
    expect(calls[0]!.args).toEqual({ command: "git push origin main" });
    expect(calls[3]!.refusal!.event.type).toBe("toxic_flow");
  });
});

describe("readAuditLog: damaged logs", () => {
  it("counts and skips broken lines, and reports where the chain broke", async () => {
    const file = await writeTwoSessions(dir, false);
    const lines = fs.readFileSync(file, "utf8").split("\n");
    lines.splice(3, 0, '{"ts": "2026-12-01T00:00:00Z", "type": "tool_c');
    lines.splice(6, 0, "[1, 2]");
    fs.writeFileSync(file, lines.join("\n"));

    const log = await readAuditLog(file);
    expect(log.malformed).toEqual({ count: 2, lines: [4, 7] });
    expect(log.events).toBe(15);
    expect(log.chain).toMatchObject({ status: "broken", line: 4, reason: "not valid JSON" });
    expect(log.sessions.flatMap((s) => s.calls)).toHaveLength(8);
  });

  it("notices an edited line and still reads it", async () => {
    const file = await writeTwoSessions(dir, false);
    const lines = fs.readFileSync(file, "utf8").split("\n");
    lines[13] = lines[13]!.replaceAll("no-rival-mail", "allow-all");
    fs.writeFileSync(file, lines.join("\n"));
    const log = await readAuditLog(file);
    expect(log.chain).toMatchObject({ status: "broken", line: 14, reason: expect.stringContaining("edited") });
    expect(log.sessions[0]!.calls[4]!.refusal!.event.ruleId).toBe("allow-all");
  });

  it("drops events without a timestamp or a known type", () => {
    const reader = new AuditLogReader();
    reader.push(JSON.stringify({ type: "tool_call", tool: "a__b", labels: [] }));
    reader.push(JSON.stringify({ ts: "2026-12-01T00:00:00Z", type: "mystery" }));
    reader.push(JSON.stringify({ ts: "2026-12-01T00:00:00Z", type: "tool_call", tool: "a__b", labels: [] }));
    const log = reader.finish();
    expect(log.malformed).toEqual({ count: 2, lines: [1, 2] });
    expect(log.events).toBe(1);
  });

  it("reports a log without hashes as having no chain", () => {
    const reader = new AuditLogReader();
    reader.push(JSON.stringify({ ts: "2026-12-01T00:00:00Z", type: "tool_call", tool: "a__b", labels: [] }));
    expect(reader.finish().chain).toEqual({ status: "absent" });
  });
});

describe("readAuditLog: hostile lines", () => {
  const ok = { ts: "2026-12-01T00:00:00Z", type: "tool_call", tool: "a__b", labels: [] };

  it("counts a field of the wrong type as malformed and reads on", () => {
    const reader = new AuditLogReader();
    for (const bad of [{ ruleId: 42 }, { labels: "egress" }, { taint: { sawUntrusted: "yes", sawSensitive: false } }, { piiHits: { email: "3" } }, { judge: { model: 1 } }, { classifier: { model: "m", score: "high" } }, { ts: "not a time" }, { sessionId: {} }, { seq: "1" }]) {
      reader.push(JSON.stringify({ ...ok, ...bad }));
    }
    reader.push(JSON.stringify(ok));
    const log = reader.finish();
    expect(log.malformed.count).toBe(9);
    expect(log.events).toBe(1);
    expect(log.sessions[0]!.calls).toHaveLength(1);
  });

  it("skips a line longer than the limit as it streams past, without holding it in memory", async () => {
    const ok = { ts: "2026-12-01T00:00:00Z", type: "tool_call", tool: "a__b", labels: [] };
    // 256 MiB without a newline, from one reused buffer: read whole, it would need more memory than the test allows
    const mebibyte = Buffer.alloc(1024 * 1024, "x");
    async function* source() {
      yield `${JSON.stringify(ok)}\n{"ts":"`;
      for (let i = 0; i < 256; i++) yield mebibyte;
      yield `"}\r\n${JSON.stringify(ok)}\r\n`;
    }
    const before = process.memoryUsage().arrayBuffers + process.memoryUsage().heapUsed;
    const log = await readAuditLog(Readable.from(source()), { maxLineLength: 64 * 1024 });
    const grown = process.memoryUsage().arrayBuffers + process.memoryUsage().heapUsed - before;
    expect(log.malformed).toEqual({ count: 1, lines: [2] });
    expect(log.events).toBe(2);
    expect(grown).toBeLessThan(64 * 1024 * 1024);
  });

  it("counts a line nested too deeply or too long as malformed, without overflowing the stack", () => {
    const reader = new AuditLogReader({ maxLineLength: 10_000 });
    reader.push(`{"ts":"2026-12-01T00:00:00Z","type":"tool_call","tool":"a__b","labels":[],"input":${"[".repeat(20_000)}${"]".repeat(20_000)}}`);
    reader.push(JSON.stringify({ ...ok, input: { text: "x".repeat(20_000) } }));
    // Brackets inside strings do not count
    reader.push(JSON.stringify({ ...ok, input: { text: "[".repeat(1000) } }));
    const log = reader.finish();
    expect(log.malformed).toEqual({ count: 2, lines: [1, 2] });
    expect(log.events).toBe(1);
  });
});

describe("readAuditLog: chains, processes and periods", () => {
  it("calls a log broken when events without a hash follow chained ones", async () => {
    const file = await writeStdio(dir);
    const lines = fs.readFileSync(file, "utf8").trim().split("\n");
    const stripped = lines.map((line, index) => {
      if (index < 2) return line;
      const { hash: _hash, prevHash: _prev, ...event } = JSON.parse(line) as Record<string, unknown>;
      return JSON.stringify(event);
    });
    fs.writeFileSync(file, stripped.join("\n"));
    expect((await readAuditLog(file)).chain).toMatchObject({ status: "broken", line: 3 });
    // With every hash gone it is a log without a chain: --require-chain is what refuses that
    fs.writeFileSync(file, lines.map((line) => JSON.stringify({ ...JSON.parse(line), hash: undefined, prevHash: undefined })).join("\n"));
    expect((await readAuditLog(file)).chain).toEqual({ status: "absent" });
  });

  it("keeps stdio processes apart by processId and knows which sessions the log holds from their start", async () => {
    const file = path.join(dir, "processes.jsonl");
    const first = new AuditLogger({ enabled: true, sink: "file", filePath: file, includePayloads: false });
    const gw1 = new Gateway([fakeUpstream("db", [{ name: "query" }])], gatewayConfig(), first);
    await gw1.callTool("db__query", { table: "a" });
    await first.close();
    // The second process starts a moment later, never in the same millisecond, so a period can start between them
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = new AuditLogger({ enabled: true, sink: "file", filePath: file, includePayloads: false });
    const gw2 = new Gateway([fakeUpstream("db", [{ name: "query" }])], gatewayConfig(), second);
    await gw2.callTool("db__query", { table: "b" });
    await second.close();
    const log = await readAuditLog(file);
    expect(log.sessions.map((session) => [session.sessionId, session.calls.length, session.oneProcess, session.complete])).toEqual([
      [undefined, 1, true, true],
      [undefined, 1, true, true],
    ]);
    expect(log.processes).toEqual({ count: 2, known: true, fromStart: true });
    // A period that starts after the first process: its answer is history, not a call
    const later = await readAuditLog(file, { from: new Date(Date.parse(log.sessions[1]!.calls[0]!.ts)) });
    expect(later.sessions).toHaveLength(1);
    expect(later.processes).toEqual({ count: 1, known: true, fromStart: true });
    // Without process ids, how many processes wrote the log is not known
    const old = await rechain(file, ({ processId: _process, seq: _seq, ...event }) => event);
    expect((await readAuditLog(old)).processes).toEqual({ count: 0, known: false, fromStart: false });
  });

  it("does not take the server's sampling inside a call for the call", async () => {
    const reader = new AuditLogReader();
    const base = { ts: "2026-12-01T00:00:00Z", sessionId: "s", processId: "p", callId: "c1", labels: [], server: "db", upstream: "db" };
    reader.push(JSON.stringify({ ...base, seq: 1, type: "tool_call", tool: "db__query", action: "forward" }));
    reader.push(JSON.stringify({ ...base, seq: 2, type: "tool_call", tool: "sampling:db__query", reason: "sampling" }));
    reader.push(JSON.stringify({ ...base, seq: 3, type: "tool_response", tool: "sampling:db__query", piiHits: { secret: 1 } }));
    reader.push(JSON.stringify({ ...base, seq: 4, type: "tool_response", tool: "db__query" }));
    const [call] = reader.finish().sessions[0]!.calls;
    expect(call!.response!.event.tool).toBe("db__query");
    expect(call!.events.map((entry) => entry.event.tool)).toEqual(["db__query", "db__query"]);
  });
});

describe("readAuditLog: a result the PII check withheld", () => {
  it("keeps a masking or name detection failure in its call, though those events carry no labels", async () => {
    const file = path.join(dir, "ner-failed.jsonl");
    const audit = new AuditLogger({ enabled: true, sink: "file", filePath: file, includePayloads: true });
    const db = fakeUpstream("db", [{ name: "query", returns: "Ayşe Yılmaz called" }]);
    // A name detector nobody answers: the gateway withholds the result
    const gw = new Gateway([db], gatewayConfig({ ner: { url: "http://127.0.0.1:9", timeoutMs: 2000 } }), audit, undefined, { sessionId: "s1" });
    await gw.listTools();
    await expect(gw.callTool("db__query", { table: "people" })).rejects.toThrow(/Result withheld/);
    await audit.close();
    const failed = fs.readFileSync(file, "utf8").trim().split("\n").map((line) => JSON.parse(line) as AuditEvent).find((event) => event.ruleId === "pii:ner-failed");
    expect(failed).toMatchObject({ type: "blocked", tool: "db__query" });
    expect(failed?.callId).toBeDefined();
    expect(failed?.labels).toBeUndefined();
    const log = await readAuditLog(file);
    const [session] = log.sessions;
    expect(session!.other).toEqual([]);
    const [call] = session!.calls;
    expect(call!.outcome).toBe("refused");
    expect(call!.refusedAfterCall).toBe(true);
    expect(call!.refusal!.event.ruleId).toBe("pii:ner-failed");
  });
});

describe("readAuditLog: options and newer fields", () => {
  it("reads a stream as it reads a file, CRLF included", async () => {
    const file = await writeStdio(dir);
    const text = fs.readFileSync(file, "utf8");
    const fromFile = await readAuditLog(file);
    const fromStream = await readAuditLog(Readable.from([text.replace(/\n/g, "\r\n")]));
    expect(fromStream).toEqual(fromFile);
  });

  it("groups only the events in the period, and checks the chain over all of them", async () => {
    const file = await rechain(await writeStdio(dir), (event, index) => ({ ...event, ts: `2026-11-0${index + 1}T10:00:00.000Z` }));
    const log = await readAuditLog(file, { from: new Date("2026-11-04T00:00:00Z"), to: new Date("2026-11-05T00:00:00Z") });
    expect(log.events).toBe(5);
    expect(log.inPeriod).toBe(1);
    expect(log.chain).toMatchObject({ status: "intact", events: 5 });
    expect(log.period).toEqual({ from: "2026-11-04T10:00:00.000Z", to: "2026-11-04T10:00:00.000Z" });
    expect(log.sessions[0]!.calls.map((call) => call.tool)).toEqual(["github__get_issue"]);
  });

  it("reads policyHash, groups, topics, stage and action when a gateway writes them", async () => {
    const file = await rechain(await writeStdio(dir), (event, index) => ({
      ...event,
      callId: undefined,
      processId: undefined,
      policyHash: index < 3 ? "a".repeat(64) : "b".repeat(64),
      policyVersion: index < 3 ? 1 : 2,
      stage: event.type === "warn" ? "policy" : "forward",
      action: event.type === "warn" ? "warn" : "allow",
      groups: ["sha256:0f1e"],
      topics: index === 0 ? ["salaries"] : [],
    }));
    const log = await readAuditLog(file);
    expect(log.malformed.count).toBe(0);
    expect(log.policyHashes).toEqual(["a".repeat(64), "b".repeat(64)]);
    // Where the policy in force changed: the start of the period, then the reload
    expect(log.policies).toEqual([
      { line: 1, ts: expect.any(String), policyHash: "a".repeat(64), policyVersion: 1 },
      { line: 4, ts: expect.any(String), policyHash: "b".repeat(64), policyVersion: 2 },
    ]);
    expect(log.policyChanges).toBe(1);
    const [query, issue] = log.sessions[0]!.calls;
    expect(query).toMatchObject({ policyHash: "a".repeat(64), policyVersion: 1, groups: ["sha256:0f1e"], topics: ["salaries"], pairing: "sequence" });
    expect(query!.events[0]!.event).toMatchObject({ stage: "policy", action: "warn" });
    expect(issue).toMatchObject({ policyHash: "b".repeat(64), policyVersion: 2, pairing: "sequence" });
    expect(issue!.events[0]!.event.callId).toBeUndefined();
  });
});
