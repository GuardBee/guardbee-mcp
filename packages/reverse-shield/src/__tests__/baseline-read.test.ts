import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { afterEach, describe, expect, it } from "vitest";
import type { McpServer } from "@modelcontextprotocol/server";
import { readBaseline } from "../baseline.js";
import { registerTools } from "../server.js";

// GHSA-qh6j-h84h-v4qp: scan_artifact read any path as a baseline and returned the JSON engine's message, which quotes the file
const SECRET = "root:x:0:0:root:/root:/bin/bash";
const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
const scratch = () => {
  const dir = mkdtempSync(join(tmpdir(), "gb-rs-baseline-"));
  dirs.push(dir);
  return dir;
};

type Handler = (args: Record<string, unknown>) => Promise<{ isError?: boolean; content: { text: string }[] }>;
function tool(name: string): Handler {
  const handlers = new Map<string, Handler>();
  registerTools({ registerTool: (n: string, _schema: unknown, handler: Handler) => handlers.set(n, handler) } as unknown as McpServer);
  return handlers.get(name)!;
}

describe("a baseline that is not one", () => {
  it("names the path and never what the file holds", () => {
    const dir = scratch();
    for (const text of [SECRET, `{"tool": "${SECRET}" x}`, "null", "[1,2]", '{"tool":"other"}']) {
      const file = join(dir, "baseline.json");
      writeFileSync(file, text);
      expect(() => readBaseline(file)).toThrow(/is not a reverse-shield baseline \((not valid JSON|not written by reverse-shield)\)$/);
      try {
        readBaseline(file);
      } catch (err) {
        expect((err as Error).message).not.toMatch(/root:x|x:0:0/);
      }
    }
    expect(() => readBaseline(join(dir, "missing.json"))).toThrow(/baseline not found$/);
    mkdirSync(join(dir, "dir.json"));
    expect(() => readBaseline(join(dir, "dir.json"))).toThrow(/not a regular file/);
  });

  it("scan_artifact opens only a .json baseline and leaks nothing of another file", async () => {
    const dir = scratch();
    const target = join(dir, "app.js");
    writeFileSync(target, "console.log(1)\n");
    const passwd = join(dir, "passwd");
    writeFileSync(passwd, SECRET);
    const scan = tool("scan_artifact");
    for (const baseline of [passwd, join(dir, "sub", "..", "passwd")]) {
      const out = await scan({ path: target, baseline });
      expect(out.isError).toBe(true);
      expect(out.content[0]!.text).toMatch(/a baseline is the \.json file written by/);
      expect(out.content[0]!.text).not.toMatch(/root:x|x:0:0/);
    }
    const json = join(dir, "passwd.json");
    writeFileSync(json, SECRET);
    const out = await scan({ path: target, baseline: json });
    expect(out.content[0]!.text).toBe(`${json} is not a reverse-shield baseline (not valid JSON)`);
  });
});
