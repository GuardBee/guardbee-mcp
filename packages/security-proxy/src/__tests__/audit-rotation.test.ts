import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuditLogger, verifyAuditFiles } from "../audit/logger.js";
import { applyRetention, listRotated, rotatedName } from "../audit/rotation.js";
import { parseGatewayYaml } from "../gateway/config.js";

const dirs: string[] = [];
afterEach(() => {
  vi.useRealTimers();
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function logPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gb-rot-"));
  dirs.push(dir);
  return path.join(dir, "audit.jsonl");
}

const settle = (logger: AuditLogger) => logger.close();
const chainFiles = (file: string) => [...listRotated(file).map((r) => r.file), file].map((name) => ({ name, text: fs.readFileSync(name, "utf8") }));

describe("audit log rotation", () => {
  it("starts a new file at maxBytes and keeps one chain across the files", async () => {
    const file = logPath();
    const logger = new AuditLogger({ enabled: true, sink: "file", filePath: file, includePayloads: false, rotation: { maxBytes: 1200 } });
    for (let i = 0; i < 12; i++) logger.log({ ts: new Date(Date.UTC(2026, 11, 14, 10, 0, i)).toISOString(), type: "tool_call", tool: `tool_${i}`, reason: "x".repeat(150) });
    await settle(logger);
    const rotated = listRotated(file);
    expect(rotated.length).toBeGreaterThanOrEqual(2);
    for (const { file: f } of rotated) expect(fs.statSync(f).size).toBeLessThanOrEqual(1200);
    const result = verifyAuditFiles(chainFiles(file));
    expect(result).toEqual({ ok: true, events: 12 });
    // Without the rotated files the live one does not verify on its own, unless continued
    expect(verifyAuditFiles([{ name: file, text: fs.readFileSync(file, "utf8") }]).ok).toBe(false);
    const continued = verifyAuditFiles([{ name: file, text: fs.readFileSync(file, "utf8") }], { continued: true });
    expect(continued.ok && continued.startsAfter).toMatch(/^[0-9a-f]{64}$/);
  });

  it("starts a new file on a new UTC day", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-14T23:59:00Z"));
    const file = logPath();
    const logger = new AuditLogger({ enabled: true, sink: "file", filePath: file, includePayloads: false, rotation: { daily: true } });
    logger.log({ ts: new Date().toISOString(), type: "tool_call", tool: "before" });
    vi.setSystemTime(new Date("2026-12-15T00:00:05Z"));
    logger.log({ ts: new Date().toISOString(), type: "tool_call", tool: "after" });
    await settle(logger);
    const rotated = listRotated(file);
    expect(rotated.map((r) => path.basename(r.file))).toEqual(["audit.20261215T000005000Z.jsonl"]);
    expect(fs.readFileSync(rotated[0]!.file, "utf8")).toContain('"before"');
    expect(fs.readFileSync(file, "utf8")).toContain('"after"');
    expect(verifyAuditFiles(chainFiles(file))).toEqual({ ok: true, events: 2 });
  });

  it("deletes rotated files older than retainDays, never the live file or other files", () => {
    const file = logPath();
    const dir = path.dirname(file);
    fs.writeFileSync(file, "");
    const now = new Date("2026-12-14T12:00:00Z");
    const old = rotatedName(file, new Date("2026-11-01T00:00:00Z"));
    const recent = rotatedName(file, new Date("2026-12-10T00:00:00Z"));
    for (const f of [old, recent, path.join(dir, "audit.notes.jsonl"), path.join(dir, "other.20261101T000000000Z.jsonl")]) fs.writeFileSync(f, "");
    expect(applyRetention(file, 30, now)).toEqual([old]);
    expect(fs.existsSync(recent)).toBe(true);
    expect(fs.existsSync(file)).toBe(true);
    expect(fs.existsSync(path.join(dir, "audit.notes.jsonl"))).toBe(true);
    expect(fs.existsSync(path.join(dir, "other.20261101T000000000Z.jsonl"))).toBe(true);
  });

  it("continues the chain after a restart, from the rotated file when the live one is empty", async () => {
    const file = logPath();
    const first = new AuditLogger({ enabled: true, sink: "file", filePath: file, includePayloads: false, rotation: { maxBytes: 1_048_576 } });
    first.log({ ts: "2026-12-14T10:00:00.000Z", type: "tool_call", tool: "a" });
    await settle(first);
    fs.renameSync(file, rotatedName(file, new Date("2026-12-14T11:00:00Z")));
    const second = new AuditLogger({ enabled: true, sink: "file", filePath: file, includePayloads: false, rotation: { maxBytes: 1_048_576 } });
    second.log({ ts: "2026-12-14T12:00:00.000Z", type: "tool_call", tool: "b" });
    await settle(second);
    expect(verifyAuditFiles(chainFiles(file))).toEqual({ ok: true, events: 2 });
  });

  it("reads only the end of a large log to continue its chain", async () => {
    const file = logPath();
    const seed = new AuditLogger({ enabled: true, sink: "file", filePath: file, includePayloads: false });
    for (let i = 0; i < 6000; i++) seed.log({ ts: "2026-12-14T10:00:00.000Z", type: "tool_call", tool: `t${i}`, reason: "y".repeat(300) });
    await settle(seed);
    expect(fs.statSync(file).size).toBeGreaterThan(2 * 1_048_576);
    const read = vi.spyOn(fs, "readFileSync");
    const next = new AuditLogger({ enabled: true, sink: "file", filePath: file, includePayloads: false });
    expect(read.mock.calls.some(([target]) => target === file)).toBe(false);
    read.mockRestore();
    next.log({ ts: "2026-12-14T10:00:01.000Z", type: "tool_call", tool: "last" });
    await settle(next);
    expect(verifyAuditFiles([{ name: file, text: fs.readFileSync(file, "utf8") }])).toEqual({ ok: true, events: 6001 });
  });

  it("names the file and line where a chain over several files breaks", async () => {
    const file = logPath();
    const logger = new AuditLogger({ enabled: true, sink: "file", filePath: file, includePayloads: false, rotation: { maxBytes: 1_048_576 } });
    logger.log({ ts: "2026-12-14T10:00:00.000Z", type: "tool_call", tool: "a" });
    logger.log({ ts: "2026-12-14T10:00:01.000Z", type: "tool_call", tool: "b" });
    await settle(logger);
    const lines = fs.readFileSync(file, "utf8").trim().split("\n");
    fs.writeFileSync(file, `${lines[0]!.replace('"a"', '"z"')}\n${lines[1]}\n`);
    expect(verifyAuditFiles([{ name: file, text: fs.readFileSync(file, "utf8") }])).toMatchObject({ ok: false, file, line: 1 });
  });
});

describe("audit.rotation config", () => {
  const http = "version: 1\nupstreams: { a: { command: x } }\n";
  it("needs a file sink with a path, and at least one setting", () => {
    expect(parseGatewayYaml(`${http}audit: { sink: file, filePath: ./a.jsonl, rotation: { maxBytes: 104857600, daily: true, retainDays: 180 } }\n`).audit.rotation).toEqual({ maxBytes: 104857600, daily: true, retainDays: 180 });
    expect(() => parseGatewayYaml(`${http}audit: { sink: console, rotation: { daily: true } }\n`)).toThrow(/rotation applies to sink: file/);
    expect(() => parseGatewayYaml(`${http}audit: { sink: file, filePath: ./a.jsonl, rotation: {} }\n`)).toThrow(/maxBytes, daily or retainDays/);
    expect(() => parseGatewayYaml(`${http}audit: { sink: file, filePath: ./a.jsonl, rotation: { maxBytes: 1000 } }\n`)).toThrow(/at least 1 MiB/);
  });
});
