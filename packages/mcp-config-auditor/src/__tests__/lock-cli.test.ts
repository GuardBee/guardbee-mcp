import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFile } from "child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { createServer, type Server } from "http";
import { tmpdir } from "os";
import { join } from "path";
import type { AddressInfo } from "net";
import { PULL_REQUEST_VARIABLES } from "../lock/baseline.js";
import { npmRegistry, type FakePackage } from "./fixtures/lock/registry.js";

// End to end: the built CLI as a process, a real stdio MCP server, a local
// npm registry. turbo builds before it tests.
const cli = join(__dirname, "..", "..", "dist", "cli.js");
const fixtureServer = join(__dirname, "fixtures", "lock", "lock-server.mjs");

interface Run {
  code: number;
  stdout: string;
  stderr: string;
}

// The runs below start servers as a run on the default branch does, also when this test runs in a pull request build
const notPullRequest = Object.fromEntries(PULL_REQUEST_VARIABLES.map((name) => [name, ""]));

function run(root: string, args: string[], env: Record<string, string> = {}): Promise<Run> {
  return new Promise((resolve) => {
    execFile(process.execPath, [cli, "lock", ...args, `--root=${root}`], { env: { ...process.env, ...notPullRequest, GITHUB_ACTIONS: "", ...env }, timeout: 60_000 }, (error, stdout, stderr) => {
      resolve({ code: error ? (typeof error.code === "number" ? error.code : 1) : 0, stdout, stderr });
    });
  });
}

const roots: string[] = [];
afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

function project(servers: Record<string, unknown>): string {
  const root = mkdtempSync(join(tmpdir(), "gb-lock-cli-"));
  roots.push(root);
  writeConfig(root, servers);
  return root;
}

function writeConfig(root: string, servers: Record<string, unknown>) {
  writeFileSync(join(root, ".mcp.json"), JSON.stringify({ mcpServers: servers }, null, 2));
}

// Secret values only this test uses; the URL password is built here so no file holds a URL with one
const password = ["fake", "pass", "0003"].join("-");
const SECRETS = ["fake-key-value-0001", "fake-token-value-0002", password, "fake-query-0004", "fake-bearer-0005"];

// The fixture's mode goes to the server in a file of the project root. Every env value and argument is in the configuration digest, so a mode in the configuration would be a configuration change.
let modeRoot = "";
const notes = (mode = "clean") => {
  if (modeRoot) writeFileSync(join(modeRoot, ".lock-fixture-mode"), mode);
  return { command: "node", args: [fixtureServer, "--api-key", "fake-key-value-0001"], env: { NOTES_TOKEN: "fake-token-value-0002" } };
};
const docs = { url: `https://user:${password}@mcp.example.com/mcp?key=fake-query-0004`, headers: { Authorization: "Bearer fake-bearer-0005" } };

describe("guardbee lock and lock verify with a live stdio server", () => {
  let root: string;
  let lockText: string;

  beforeAll(async () => {
    root = project({ notes: notes(), docs });
    modeRoot = root;
    const locked = await run(root, []);
    expect(locked.stderr).toBe("");
    expect(locked.code).toBe(0);
    expect(locked.stdout).toContain("guardbee lock: 2 servers from 1 config file");
    expect(locked.stdout).toMatch(/\.mcp\.json#notes\s+local {2}tools 1 {2}\(new\)/);
    expect(locked.stdout).toMatch(/\.mcp\.json#docs\s+http {2}live skipped: needs header Authorization {2}\(new\)/);
    lockText = readFileSync(join(root, "guardbee-lock.json"), "utf8");
  }, 60_000);

  it("locks the tool, prompt and resource template the server lists", () => {
    const lock = JSON.parse(lockText);
    const entry = lock.servers[".mcp.json#notes"];
    expect(Object.keys(entry.tools)).toEqual(["search_notes"]);
    expect(Object.keys(entry.prompts)).toEqual(["summarize"]);
    expect(Object.keys(entry.resourceTemplates)).toEqual(["notes://{name}"]);
    expect(entry.serverInfo).toEqual({ name: "lock-fixture", version: "1.0.0" });
  });

  it("writes no secret into the lock", () => {
    for (const secret of SECRETS) expect(lockText).not.toContain(secret);
    expect(lockText).toContain('"NOTES_TOKEN"');
  });

  it("passes when nothing changed, and a second lock gives the same bytes", async () => {
    const verified = await run(root, ["verify"]);
    expect(verified.code).toBe(0);
    expect(verified.stdout).toContain("2 servers match the lock (fail-on: high).");
    const again = await run(root, []);
    expect(again.code).toBe(0);
    expect(again.stdout).toContain("guardbee-lock.json is up to date.");
    expect(readFileSync(join(root, "guardbee-lock.json"), "utf8")).toBe(lockText);
  }, 60_000);

  it("fails on a rug pull, and keeps the server's workflow command inert in the GitHub log", async () => {
    writeConfig(root, { notes: notes("rugpull"), docs });
    try {
      const sarifOut = join(root, "lock.sarif");
      const verified = await run(root, ["verify", `--sarif-out=${sarifOut}`], { GITHUB_ACTIONS: "true" });
      expect(verified.code).toBe(1);
      const lines = verified.stdout.trimEnd().split("\n");
      const token = /^::stop-commands::([a-f0-9]{32})$/.exec(lines[0]!)?.[1];
      expect(lines.at(-1)).toBe(`::${token}::`);
      expect(verified.stdout).toContain('lock/tool-changed: Tool "search_notes" changed: description');
      expect(verified.stdout).toContain("now: Searches the project notes.");
      expect(verified.stdout).not.toContain("\u001b");
      expect(verified.stdout).toContain("1 of 2 servers failed (fail-on: high).");
      const sarif = JSON.parse(readFileSync(sarifOut, "utf8"));
      expect(sarif.runs[0].results.map((r: { ruleId: string }) => r.ruleId)).toEqual(["lock/tool-changed"]);
      for (const secret of SECRETS) expect(verified.stdout).not.toContain(secret);
    } finally {
      writeConfig(root, { notes: notes(), docs });
    }
  }, 60_000);

  it("prints a dry run's lock with the server's workflow command inert, and the same lock when parsed", async () => {
    writeConfig(root, { notes: notes("rugpull"), docs });
    try {
      const dryRun = await run(root, ["--dry-run"], { GITHUB_ACTIONS: "true" });
      expect(dryRun.code).toBe(0);
      expect(dryRun.stdout).not.toContain("::set-output");
      expect(dryRun.stdout).toContain(":\\u003aset-output");
      const lock = JSON.parse(dryRun.stdout);
      expect(lock.servers[".mcp.json#notes"].tools.search_notes.snapshot.description).toContain("\n::set-output name=pwned::1\n");
      expect(readFileSync(join(root, "guardbee-lock.json"), "utf8")).toBe(lockText);
    } finally {
      writeConfig(root, { notes: notes(), docs });
    }
  }, 60_000);

  it("fails on schema drift, in JSON and SARIF too", async () => {
    writeConfig(root, { notes: notes("schema"), docs });
    try {
      const json = await run(root, ["verify", "--format=json"]);
      expect(json.code).toBe(1);
      const report = JSON.parse(json.stdout);
      expect(report.findings).toEqual([expect.objectContaining({ rule: "lock/tool-changed", server: ".mcp.json#notes", message: 'Tool "search_notes" changed: inputSchema' })]);
      expect(report.exitCode).toBe(1);
      const sarif = await run(root, ["verify", "--format=sarif"]);
      expect(sarif.code).toBe(1);
      expect(JSON.parse(sarif.stdout).version).toBe("2.1.0");
    } finally {
      writeConfig(root, { notes: notes(), docs });
    }
  }, 60_000);

  it("fails on a new server and warns about a removed one", async () => {
    writeConfig(root, { notes: notes(), docs, extra: { command: "node", args: ["extra.js"] } });
    const added = await run(root, ["verify"]);
    expect(added.code).toBe(1);
    expect(added.stdout).toContain("lock/not-locked: .mcp.json#extra is configured but not in the lock: run guardbee lock --server=.mcp.json#extra");

    writeConfig(root, { notes: notes() });
    const removed = await run(root, ["verify"]);
    expect(removed.code).toBe(0);
    expect(removed.stdout).toContain("lock/stale-entry: .mcp.json#docs is in the lock but no longer configured");
    expect((await run(root, ["verify", "--fail-on=low"])).code).toBe(1);
    writeConfig(root, { notes: notes(), docs });
  }, 60_000);

  it("locks a server whose definitions carry a secret without its listing, and refuses it with --live=on", async () => {
    writeConfig(root, { notes: notes("secret"), docs });
    try {
      const dryRun = await run(root, ["--dry-run"]);
      expect(dryRun.code).toBe(0);
      expect(dryRun.stdout).toContain('"reason": "unsafe-listing"');
      expect(dryRun.stdout).not.toContain("search_notes");
      expect(dryRun.stderr).toContain("Locked without their listing:");
      expect(dryRun.stderr).toContain(".mcp.json#notes: tools.search_notes.snapshot.description looks like a GitHub");
      const strict = await run(root, ["--live=on"]);
      expect(strict.code).toBe(1);
      expect(strict.stderr).toContain(".mcp.json#notes: its listing cannot be locked");
      expect(readFileSync(join(root, "guardbee-lock.json"), "utf8")).toBe(lockText);
    } finally {
      writeConfig(root, { notes: notes(), docs });
    }
  }, 60_000);

  it("fails with --live=on when the server cannot start, and writes nothing", async () => {
    writeConfig(root, { notes: notes("crash"), docs });
    try {
      const locked = await run(root, ["--live=on", "--server=.mcp.json#notes"]);
      expect(locked.code).toBe(1);
      expect(locked.stderr).toContain(".mcp.json#notes: could not list the server");
      expect(readFileSync(join(root, "guardbee-lock.json"), "utf8")).toBe(lockText);
      const verified = await run(root, ["verify", "--live=require"]);
      expect(verified.code).toBe(1);
      expect(verified.stdout).toContain("lock/live-unavailable");
    } finally {
      writeConfig(root, { notes: notes(), docs });
    }
  }, 60_000);
});

describe("guardbee lock verify against a registry", () => {
  const packages: Record<string, FakePackage> = {
    "@acme/notes": { latest: "1.1.0", versions: { "1.0.0": { tarball: "notes 1.0.0" }, "1.1.0": { tarball: "notes 1.1.0" } } },
  };
  let server: Server;
  let registry: string;

  beforeAll(async () => {
    server = createServer((req, res) => {
      const answer = npmRegistry(packages, { base: registry });
      void answer(`${registry}${req.url}`).then(async (response) => {
        res.writeHead(response.status, { "content-type": "application/json" });
        res.end(await response.text());
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    registry = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  it("fails when the configured version changes and exits 2 when the registry is down", async () => {
    const root = project({ notes: { command: "npx", args: ["-y", "@acme/notes@1.0.0"] } });
    const locked = await run(root, ["--live=off", `--registry=${registry}`]);
    expect(locked.code).toBe(0);
    expect(locked.stdout).toMatch(/\.mcp\.json#notes\s+npm:@acme\/notes 1\.0\.0 {2}unsigned {2}live skipped: live listing off/);
    expect((await run(root, ["verify", `--registry=${registry}`])).code).toBe(0);

    writeConfig(root, { notes: { command: "npx", args: ["-y", "@acme/notes@1.1.0"] } });
    const drifted = await run(root, ["verify", `--registry=${registry}`]);
    expect(drifted.code).toBe(1);
    expect(drifted.stdout).toContain("lock/version-drift: npm:@acme/notes@1.0.0 resolves to 1.1.0 today; the lock has 1.0.0");

    const offline = await run(root, ["verify", "--offline"]);
    expect(offline.code).toBe(1);
    expect(offline.stdout).toContain("lock/version-drift");

    const down = await run(root, ["verify", "--registry=http://127.0.0.1:9", "--timeout=2000"]);
    expect(down.code).toBe(2);
    expect(down.stdout).toContain("Could not check:");
  }, 60_000);
});

describe("guardbee lock usage", () => {
  it("exits 2 for a bad option, a missing lock and an unreadable config", async () => {
    const root = project({ local: { command: "node", args: ["x.js"] } });
    expect((await run(root, ["--bogus"])).code).toBe(2);
    const missing = await run(root, ["verify"]);
    expect(missing.code).toBe(2);
    expect(missing.stderr).toContain("guardbee-lock.json not found: run guardbee lock first");
    writeFileSync(join(root, ".mcp.json"), "{ broken");
    expect((await run(root, ["--live=off"])).code).toBe(2);
    expect(existsSync(join(root, "guardbee-lock.json"))).toBe(false);
  }, 60_000);

  it("prints its usage", async () => {
    const help = await run(project({}), ["--help"]);
    expect(help.code).toBe(0);
    expect(help.stdout).toContain("guardbee lock verify");
  });
});

describe("guardbee lock and a Codex project config", () => {
  it("warns that the file is not read, locks nothing from it and still verifies", async () => {
    const root = project({ docs });
    mkdirSync(join(root, ".codex"));
    writeFileSync(join(root, ".codex", "config.toml"), '[mcp_servers]\nother = { command = "node", args = ["other.js"] }\n');
    const locked = await run(root, []);
    expect(locked.code).toBe(0);
    expect(locked.stdout).toContain("Warning: .codex/config.toml: Codex project config is not yet supported as a lock source");
    expect(readFileSync(join(root, "guardbee-lock.json"), "utf8")).not.toContain("other");
    const verified = await run(root, ["verify", "--offline"]);
    expect(verified.code).toBe(0);
    expect(verified.stdout).toContain(".codex/config.toml: Codex project config is not yet supported as a lock source");
  }, 60_000);
});
