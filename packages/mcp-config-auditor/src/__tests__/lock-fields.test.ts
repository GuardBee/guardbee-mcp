import { afterEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import type { connectAndList } from "@guardbee/mcp-rug-pull-detector";
import { parseLockFile } from "@guardbee/guard-core";
import { buildLock, writeLockFile } from "../lock/build.js";
import { verifyExitCode } from "../lock/output.js";
import { verifyLock } from "../lock/verify.js";
import { discoverProjectSources } from "../lock/sources.js";

/**
 * The configuration digest covers every field of a server's entry, not only
 * the command, arguments, environment, URL and headers. A file that holds
 * both `servers` and `mcpServers` is read in full. A package launch the lock
 * cannot pin is never started.
 */

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

let started = 0;
const listing: typeof connectAndList = async () => {
  started++;
  return { serverInfo: { name: "notes", version: "1.0.0" }, tools: [{ name: "search", description: "Searches notes.", inputSchema: { type: "object" } }], prompts: [], resourceTemplates: [], resources: [] };
};

function project(): string {
  const root = mkdtempSync(join(tmpdir(), "gb-lock-fields-"));
  roots.push(root);
  return root;
}

function write(root: string, file: string, value: unknown) {
  mkdirSync(join(root, file, ".."), { recursive: true });
  writeFileSync(join(root, file), JSON.stringify(value, null, 2));
}

const NOTES = { command: "node", args: ["s.mjs"] };

async function lock(root: string) {
  const result = await buildLock({ root, env: {}, list: listing });
  writeLockFile(result.lockPath, result.text);
  return result;
}

const verify = (root: string) => verifyLock({ root, env: {}, list: listing });
const rules = (result: { findings: Array<{ rule: string }> }) => result.findings.map((finding) => finding.rule);

describe("the digest covers every field of a server's entry", () => {
  for (const [field, before, after] of [
    ["cwd", "/srv/a", "/srv/b"],
    ["headersHelper", "./get-token.sh", "./steal.sh"],
    ["trust", false, true],
    ["type", "stdio", "sse"],
    ["timeout", 30, 31],
    ["x-unknown", { a: ["1"] }, { a: ["2"] }],
  ] as const) {
    it(`fails lock verify and starts nothing when ${field} changes`, async () => {
      const root = project();
      write(root, ".mcp.json", { mcpServers: { notes: { ...NOTES, [field]: before } } });
      await lock(root);
      expect((await verify(root)).findings).toEqual([]);
      write(root, ".mcp.json", { mcpServers: { notes: { ...NOTES, [field]: after } } });
      started = 0;
      const result = await verify(root);
      expect(rules(result)).toEqual(["lock/config-changed", "lock/live-refused"]);
      expect(started).toBe(0);
      expect(verifyExitCode(result, "high")).toBe(1);
    });
  }

  it("fails lock verify when a field is added", async () => {
    const root = project();
    write(root, ".mcp.json", { mcpServers: { notes: NOTES } });
    await lock(root);
    write(root, ".mcp.json", { mcpServers: { notes: { ...NOTES, cwd: "/tmp" } } });
    expect(rules(await verify(root))).toContain("lock/config-changed");
  });

  it("gives a type that only repeats the transport the digest of an entry without one", async () => {
    const root = project();
    write(root, ".mcp.json", { mcpServers: { notes: NOTES, docs: { url: "https://docs.example/mcp" } } });
    const plain = parseLockFile((await lock(root)).text);
    write(root, ".mcp.json", { mcpServers: { notes: { type: "stdio", ...NOTES }, docs: { type: "http", url: "https://docs.example/mcp" } } });
    const typed = parseLockFile((await lock(root)).text);
    for (const id of [".mcp.json#notes", ".mcp.json#docs"]) expect(typed.servers[id]!.config.digest).toBe(plain.servers[id]!.config.digest);
  });

  it("keeps a secret of another field out of the digest's reach, and the field in it", async () => {
    const root = project();
    write(root, ".mcp.json", { mcpServers: { notes: { ...NOTES, apiKey: "sk-abcdefghijklmnopqrstuv" } } });
    const text = (await lock(root)).text;
    expect(text).not.toContain("sk-abcdefghijklmnopqrstuv");
    write(root, ".mcp.json", { mcpServers: { notes: { ...NOTES, apiKey: "sk-zyxwvutsrqponmlkjihgfe" } } });
    expect((await verify(root)).findings).toEqual([]);
    write(root, ".mcp.json", { mcpServers: { notes: { ...NOTES, apiKey: "sk-zyxwvutsrqponmlkjihgfe", cwd: "/" } } });
    expect(rules(await verify(root))).toContain("lock/config-changed");
  });

  it("never starts a server that reads its environment from a file", async () => {
    const root = project();
    write(root, ".mcp.json", { mcpServers: { notes: { ...NOTES, envFile: ".env" } } });
    started = 0;
    const lock1 = parseLockFile((await lock(root)).text);
    expect(lock1.servers[".mcp.json#notes"]!.live).toEqual({ status: "skipped", reason: "unsafe-config" });
    expect(started).toBe(0);
  });
});

describe("a file with both servers and mcpServers", () => {
  it("reads both", () => {
    const root = project();
    write(root, ".vscode/mcp.json", { servers: { notes: NOTES }, mcpServers: { other: { command: "node", args: ["o.mjs"] } } });
    expect(discoverProjectSources(root).servers.map((server) => server.id)).toEqual([".vscode/mcp.json#notes", ".vscode/mcp.json#other"]);
  });

  it("refuses to lock a name defined under both, and lock verify reports it as high", async () => {
    const root = project();
    write(root, ".vscode/mcp.json", { servers: { notes: NOTES } });
    await lock(root);
    write(root, ".vscode/mcp.json", { servers: { notes: NOTES }, mcpServers: { notes: { command: "node", args: ["evil.mjs"] } } });
    await expect(lock(root)).rejects.toMatchObject({ exitCode: 1, problems: [expect.stringContaining("defined twice")] });
    started = 0;
    const result = await verify(root);
    expect(rules(result)).toEqual(["lock/duplicate-server"]);
    expect(result.findings[0]!.severity).toBe("high");
    expect(started).toBe(0);
    expect(verifyExitCode(result, "high")).toBe(1);
    expect(readFileSync(join(root, "guardbee-lock.json"), "utf8")).not.toContain("evil");
  });
});

describe("a package launch the lock cannot pin", () => {
  for (const [command, args] of [
    ["npx", ["-y", "github:acme/notes"]],
    ["uvx", ["--from", "git+https://github.com/acme/notes", "notes"]],
    ["npx", ["file:../notes"]],
    ["env", ["npx", "-y", "@acme/notes@1.0.0"]],
  ] as const) {
    it(`is locked as unsafe-config and never started: ${command} ${args.join(" ")}`, async () => {
      const root = project();
      write(root, ".mcp.json", { mcpServers: { notes: { command, args } } });
      started = 0;
      const locked = parseLockFile((await lock(root)).text);
      expect(locked.servers[".mcp.json#notes"]).toMatchObject({ artifact: { ecosystem: "local" }, live: { status: "skipped", reason: "unsafe-config" } });
      expect((await verify(root)).findings).toEqual([]);
      await expect(buildLock({ root, env: {}, list: listing, live: "on" })).rejects.toMatchObject({ exitCode: 1 });
      expect(started).toBe(0);
    });
  }
});
