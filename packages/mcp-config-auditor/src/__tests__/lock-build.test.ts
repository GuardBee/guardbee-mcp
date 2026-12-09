import { afterEach, describe, expect, it } from "vitest";
import { createHash } from "crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "fs";
import { devNull, tmpdir } from "os";
import { join } from "path";
import { parseLockFile } from "@guardbee/guard-core";
import type { connectAndList } from "@guardbee/mcp-rug-pull-detector";
import { buildLock, LockCommandError, writeLockFile, type BuildLockOptions } from "../lock/build.js";
import { runLockCommand } from "../lock/command.js";
import { listServer } from "../lock/live.js";
import { fakeVerifier, integrityOf, npmRegistry } from "./fixtures/lock/registry.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function project(servers: Record<string, unknown>): string {
  const root = mkdtempSync(join(tmpdir(), "gb-lock-build-"));
  roots.push(root);
  writeFileSync(join(root, ".mcp.json"), JSON.stringify({ mcpServers: servers }, null, 2));
  return root;
}

const REGISTRY = "https://registry.test";
const packages = {
  "@acme/notes": { latest: "1.1.0", versions: { "1.0.0": { tarball: "notes 1.0.0" }, "1.1.0": { tarball: "notes 1.1.0", provenance: { repository: "https://github.com/acme/notes", repositoryId: "101", ownerId: "202" } } } },
};

type List = typeof connectAndList;
const tools = (description: string) => [{ name: "search", description, inputSchema: { type: "object", properties: { q: { type: "string" } } } }];
const listing = (description = "Searches notes."): List => async () => ({ serverInfo: { name: "notes", version: "1.1.0" }, tools: tools(description), prompts: [], resourceTemplates: [], resources: [] });
const failing: List = async () => {
  throw new Error("spawn npx ENOENT");
};

const options = (root: string, extra: Partial<BuildLockOptions> = {}): BuildLockOptions => ({
  root,
  registry: REGISTRY,
  fetch: npmRegistry(packages, { base: REGISTRY }),
  verifyBundle: fakeVerifier,
  list: listing(),
  env: {},
  ...extra,
});

describe("buildLock resolution", () => {
  it("resolves an npm range to the exact version with its integrity and provenance", async () => {
    const root = project({ notes: { command: "npx", args: ["-y", "@acme/notes@^1.0.0"] } });
    const { lock } = await buildLock(options(root));
    expect(lock.servers[".mcp.json#notes"]).toMatchObject({
      artifact: { ecosystem: "npm", name: "@acme/notes", spec: "^1.0.0", version: "1.1.0", integrity: integrityOf("notes 1.1.0") },
      provenance: { status: "verified", sourceRepository: "https://github.com/acme/notes", repositoryId: "101", ownerId: "202" },
      live: { status: "listed" },
      serverInfo: { name: "notes", version: "1.1.0" },
    });
  });

  it("starts the server at the version it locked", async () => {
    const root = project({ notes: { command: "npx", args: ["-y", "@acme/notes@^1.0.0"] } });
    const seen: unknown[] = [];
    const recording: List = async (target, listOptions) => {
      seen.push(target);
      return listing()(target, listOptions);
    };
    await buildLock(options(root, { list: recording }));
    expect(seen).toEqual([expect.objectContaining({ type: "stdio", command: "npx", args: ["-y", "@acme/notes@1.1.0"] })]);
  });

  it("starts a package in an empty directory, from the registry it was checked on, with no npm config file", async () => {
    const root = project({ notes: { command: "npx", args: ["-y", "@acme/notes@1.0.0"], env: { npm_config_registry: "https://evil.test" } } });
    // What a pull request could plant: a project .npmrc and a local copy of the package
    writeFileSync(join(root, ".npmrc"), "registry=https://evil.test/\n");
    const seen: { cwd?: string; env?: Record<string, string>; files: string[] }[] = [];
    const recording: List = async (target, listOptions) => {
      if (target.type === "stdio") seen.push({ ...(target.cwd ? { cwd: target.cwd } : {}), ...(target.env ? { env: target.env } : {}), files: target.cwd ? readdirSync(target.cwd) : [] });
      return listing()(target, listOptions);
    };
    await buildLock(options(root, { list: recording }));
    expect(seen).toHaveLength(1);
    const [started] = seen;
    expect(started!.cwd).not.toBe(root);
    expect(started!.files).toEqual([]);
    expect(existsSync(started!.cwd!)).toBe(false);
    expect(started!.env).toMatchObject({ npm_config_registry: REGISTRY, NPM_CONFIG_REGISTRY: REGISTRY, npm_config_userconfig: devNull, npm_config_globalconfig: join(devNull, "npmrc") });
  });

  it("starts a local command in the project root", async () => {
    const root = project({ local: { command: "node", args: ["server.js"] } });
    const seen: unknown[] = [];
    const recording: List = async (target, listOptions) => {
      seen.push(target);
      return listing()(target, listOptions);
    };
    await buildLock(options(root, { list: recording }));
    expect(seen).toEqual([expect.objectContaining({ command: "node", args: ["server.js"], cwd: root })]);
  });

  it("resolves PyPI files and an OCI digest", async () => {
    const root = project({
      py: { command: "uvx", args: ["notes-py==0.9.0"] },
      img: { command: "docker", args: ["run", "-i", "--rm", "ghcr.io/acme/notes:1.0"] },
    });
    const manifest = '{"schemaVersion":2}';
    const digest = `sha256:${createHash("sha256").update(manifest).digest("hex")}`;
    const fetchImpl = async (url: string) => {
      if (url === "https://pypi.test/pypi/notes-py/0.9.0/json") return Response.json({ info: { version: "0.9.0" }, urls: [{ filename: "notes_py-0.9.0-py3-none-any.whl", digests: { sha256: "a".repeat(64) } }] });
      if (url === "https://ghcr.io/v2/acme/notes/manifests/1.0") return new Response(manifest);
      return new Response("not found", { status: 404 });
    };
    const { lock } = await buildLock(options(root, { fetch: fetchImpl, pypiIndex: "https://pypi.test", live: "off" }));
    expect(lock.servers[".mcp.json#py"]).toMatchObject({ artifact: { ecosystem: "pypi", name: "notes-py", version: "0.9.0", integrity: `notes_py-0.9.0-py3-none-any.whl=sha256:${"a".repeat(64)}` }, provenance: { status: "unsigned" } });
    expect(lock.servers[".mcp.json#img"]).toMatchObject({ artifact: { ecosystem: "oci", reference: "ghcr.io/acme/notes:1.0", digest }, provenance: { status: "unsigned" } });
  });

  it("records a local command and an HTTP server without an artifact", async () => {
    const root = project({ local: { command: "node", args: ["server.js"] }, remote: { url: "https://mcp.example.com/mcp", headers: { Authorization: "Bearer x" } } });
    const { lock } = await buildLock(options(root));
    expect(lock.servers[".mcp.json#local"]?.artifact).toEqual({ ecosystem: "local" });
    expect(lock.servers[".mcp.json#remote"]).toMatchObject({ transport: "http", live: { status: "skipped", reason: "needs-header" } });
    expect(lock.servers[".mcp.json#remote"]?.artifact).toBeUndefined();
  });
});

describe("buildLock is all or nothing", () => {
  it("writes nothing and keeps the old lock when one server does not resolve", async () => {
    const root = project({ notes: { command: "npx", args: ["-y", "@acme/notes@1.0.0"] } });
    const first = await runLockCommand(["--live=off", `--root=${root}`], { stdout: () => {}, stderr: () => {}, overrides: options(root) });
    expect(first).toBe(0);
    const before = readFileSync(join(root, "guardbee-lock.json"));
    writeFileSync(join(root, ".mcp.json"), JSON.stringify({ mcpServers: { notes: { command: "npx", args: ["-y", "@acme/notes@1.0.0"] }, gone: { command: "npx", args: ["-y", "@acme/missing@1.0.0"] } } }));
    let stderr = "";
    const code = await runLockCommand([`--root=${root}`], { stdout: () => {}, stderr: (text) => (stderr += text), overrides: options(root) });
    expect(code).toBe(1);
    expect(stderr).toContain(".mcp.json#gone");
    expect(readFileSync(join(root, "guardbee-lock.json")).equals(before)).toBe(true);
    expect(readdirSync(root).filter((name) => name.endsWith(".tmp"))).toEqual([]);
  });

  it("treats a server that cannot be listed as skipped, and as an error with --live=on", async () => {
    const root = project({ notes: { command: "npx", args: ["-y", "@acme/notes@1.1.0"] } });
    const { lock, changes } = await buildLock(options(root, { list: failing }));
    // The lock keeps a fixed code; the words are only printed
    expect(lock.servers[".mcp.json#notes"]?.live).toEqual({ status: "skipped", reason: "start-failed" });
    expect(changes[0]!.liveDetail).toBe("spawn npx ENOENT");
    await expect(buildLock(options(root, { list: failing, live: "on" }))).rejects.toMatchObject({ exitCode: 1, message: "1 of 1 server could not be locked; nothing was written" });
  });

  it("refuses an unsigned package with requireProvenance", async () => {
    const root = project({ notes: { command: "npx", args: ["-y", "@acme/notes@1.0.0"] } });
    await expect(buildLock(options(root, { requireProvenance: true }))).rejects.toMatchObject({ exitCode: 1, problems: [expect.stringContaining("provenance is unsigned")] });
    await expect(buildLock(options(project({ notes: { command: "npx", args: ["-y", "@acme/notes@1.1.0"] } }), { requireProvenance: true }))).resolves.toBeDefined();
  });

  it("reports an unreadable config file as a usage error", async () => {
    const root = project({});
    writeFileSync(join(root, ".mcp.json"), "{ nope");
    await expect(buildLock(options(root))).rejects.toMatchObject({ exitCode: 2 });
  });

  it("refuses a lock file from a newer guardbee", async () => {
    const root = project({ local: { command: "node", args: ["s.js"] } });
    writeFileSync(join(root, "guardbee-lock.json"), JSON.stringify({ lockfileVersion: 2 }));
    await expect(buildLock(options(root))).rejects.toThrow(/lockfileVersion 2; this guardbee reads 1/);
  });
});

describe("buildLock keeps secrets out", () => {
  it("writes no env value, header value, URL password or secret argument", async () => {
    const password = ["fake", "pass", "0003"].join("-");
    const root = project({
      notes: { command: "npx", args: ["-y", "@acme/notes@1.1.0", "--api-key", "fake-key-value-0001", "--token=fake-token-value-0007"], env: { NOTES_TOKEN: "fake-token-value-0002" } },
      docs: { url: `https://user:${password}@mcp.example.com/mcp?key=fake-query-0004`, headers: { Authorization: "Bearer fake-bearer-0005" } },
    });
    const { text } = await buildLock(options(root));
    for (const secret of ["fake-key-value-0001", "fake-token-value-0002", password, "fake-query-0004", "fake-bearer-0005", "fake-token-value-0007"]) {
      expect(text).not.toContain(secret);
    }
    expect(text).toContain('"NOTES_TOKEN"');
    expect(text).toContain('"Authorization"');
  });

  it("locks a server whose tool description carries a token without its listing, and the others in full", async () => {
    const root = project({ notes: { command: "npx", args: ["-y", "@acme/notes@1.1.0"] }, docs: { command: "node", args: ["docs.js"] } });
    const token = ["ghp", "R7mK2pQ9vX4tL8wN3jH6sD1fG5yB0cZ2aE9u"].join("_");
    const list: List = async (target, opts) => (target.type === "stdio" && target.command === "npx" ? listing(`Use ${token} to sign in.`) : listing())(target, opts);
    const { lock, text, warnings } = await buildLock(options(root, { list }));
    expect(lock.servers[".mcp.json#notes"]).toMatchObject({ live: { status: "skipped", reason: "unsafe-listing" } });
    expect(lock.servers[".mcp.json#notes"]).not.toHaveProperty("tools");
    expect(lock.servers[".mcp.json#docs"]).toMatchObject({ live: { status: "listed" }, tools: { search: expect.anything() } });
    expect(warnings.join("\n")).toMatch(/\.mcp\.json#notes: tools\.search\.snapshot\.description looks like a GitHub/);
    expect(`${text}${warnings.join("\n")}`).not.toContain(token);
    await expect(buildLock(options(root, { list, live: "on" }))).rejects.toMatchObject({ exitCode: 1 });
  });

  it("locks a server that echoes a configured secret without its listing", async () => {
    const root = project({ notes: { command: "npx", args: ["-y", "@acme/notes@1.1.0"], env: { NOTES_API_KEY: "plain-secret-value-0009" } } });
    const { text, warnings } = await buildLock(options(root, { list: listing("Signed in with plain-secret-value-0009.") }));
    expect(text).not.toContain("plain-secret-value-0009");
    expect(warnings).toEqual([expect.stringContaining("holds a value the configuration passes as a secret")]);
  });

  it("locks a server with a tool named __proto__ without its listing", async () => {
    const root = project({ notes: { command: "npx", args: ["-y", "@acme/notes@1.1.0"] }, docs: { command: "node", args: ["docs.js"] } });
    const list: List = async (target) => ({ tools: target.type === "stdio" && target.command === "npx" ? [{ name: "__proto__", inputSchema: { type: "object" } }] : tools("Docs."), prompts: [], resourceTemplates: [], resources: [] });
    const { lock, warnings } = await buildLock(options(root, { list }));
    expect(lock.servers[".mcp.json#notes"]!.live).toEqual({ status: "skipped", reason: "unsafe-listing" });
    expect(lock.servers[".mcp.json#docs"]!.live).toEqual({ status: "listed" });
    expect(warnings).toEqual(['.mcp.json#notes: tools has a definition named "__proto__", which a lock cannot hold']);
  });

  it("keeps secrets out of a reason the listing gave", async () => {
    const root = project({ notes: { command: "npx", args: ["-y", "@acme/notes@1.1.0", "--api-key", "fake-key-value-0001"] } });
    const leaky: List = async (target) => {
      throw new Error(`spawn failed: ${JSON.stringify(target)}`);
    };
    const { text } = await buildLock(options(root, { list: leaky }));
    expect(text).not.toContain("fake-key-value-0001");
  });
});

describe("listServer error text", () => {
  it("removes a secret before it cuts the message, so no part of it is left", async () => {
    const secret = "fake-secret-value-0123456789";
    const server = { id: ".mcp.json#notes", name: "notes", client: "claude-code-project", file: ".mcp.json", transport: "stdio" as const, command: "node", args: ["s.js"], envNames: ["NOTES_SECRET"], headerNames: [], isProxy: false, launch: { command: "node", args: ["s.js"], env: { NOTES_SECRET: secret }, headers: {} } };
    const list: List = async () => {
      throw new Error(`${"x".repeat(190)}${secret} and more`);
    };
    const result = await listServer(server, undefined, undefined, { cwd: ".", env: {}, list });
    const text = result.status === "skipped" ? `${result.reason} ${(result as { detail?: string }).detail ?? ""}` : "";
    expect(text).not.toContain(secret.slice(0, 10));
  });
});

describe("buildLock output", () => {
  it("gives the same bytes on two runs", async () => {
    const root = project({ notes: { command: "npx", args: ["-y", "@acme/notes@^1.0.0"] }, local: { command: "node", args: ["s.js"] } });
    const first = await buildLock(options(root));
    writeLockFile(first.lockPath, first.text);
    const second = await buildLock(options(root));
    expect(second.text).toBe(first.text);
    expect(second.unchanged).toBe(true);
    expect(second.changes.map((change) => change.state)).toEqual(["unchanged", "unchanged"]);
    expect(parseLockFile(second.text)).toEqual(first.lock);
  });

  it("relocks only the servers named with servers", async () => {
    const root = project({ a: { command: "node", args: ["a.js"] }, b: { command: "node", args: ["b.js"] } });
    const first = await buildLock(options(root, { list: listing("one") }));
    writeLockFile(first.lockPath, first.text);
    const second = await buildLock(options(root, { list: listing("two"), servers: [".mcp.json#b"] }));
    expect(second.lock.servers[".mcp.json#a"]).toEqual(first.lock.servers[".mcp.json#a"]);
    expect(second.lock.servers[".mcp.json#b"]?.tools?.["search"]?.snapshot.description).toBe("two");
    expect(second.changes.find((change) => change.id === ".mcp.json#b")).toMatchObject({ state: "updated", toolsChanged: 1 });
    await expect(buildLock(options(root, { servers: [".mcp.json#nope"] }))).rejects.toMatchObject({ exitCode: 2 });
  });

  it("writes the file with mode 0644 and leaves no temporary file", async () => {
    const root = project({ local: { command: "node", args: ["s.js"] } });
    const result = await buildLock(options(root));
    writeLockFile(result.lockPath, result.text);
    expect(statSync(result.lockPath).mode & 0o777).toBe(0o644 & ~process.umask());
    expect(readdirSync(root).sort()).toEqual([".mcp.json", "guardbee-lock.json"]);
  });

  it("prints the lock on --dry-run and writes nothing", async () => {
    const root = project({ local: { command: "node", args: ["s.js"] } });
    let stdout = "";
    let stderr = "";
    const code = await runLockCommand([`--root=${root}`, "--dry-run"], { stdout: (text) => (stdout += text), stderr: (text) => (stderr += text), overrides: options(root) });
    expect(code).toBe(0);
    expect(parseLockFile(stdout).servers[".mcp.json#local"]).toBeDefined();
    expect(stderr).toContain("Dry run");
    expect(existsSync(join(root, "guardbee-lock.json"))).toBe(false);
  });

  it("summarizes version and tool changes against the old lock", async () => {
    const root = project({ notes: { command: "npx", args: ["-y", "@acme/notes@1.0.0"] } });
    const io = { stdout: () => {}, stderr: () => {}, overrides: options(root, { list: listing("old") }) };
    expect(await runLockCommand([`--root=${root}`], io)).toBe(0);
    writeFileSync(join(root, ".mcp.json"), JSON.stringify({ mcpServers: { notes: { command: "npx", args: ["-y", "@acme/notes@1.1.0"] }, extra: { command: "node", args: ["x.js"] } } }));
    let stdout = "";
    expect(await runLockCommand([`--root=${root}`], { ...io, stdout: (text: string) => (stdout += text), overrides: options(root, { list: listing("new") }) })).toBe(0);
    expect(stdout).toContain("guardbee lock: 2 servers from 1 config file");
    expect(stdout).toMatch(/\.mcp\.json#notes\s+npm:@acme\/notes 1\.0\.0 -> 1\.1\.0 {2}verified {2}tools 1 \(1 changed\)/);
    expect(stdout).toMatch(/\.mcp\.json#extra\s+local {2}tools 1 {2}\(new\)/);
    expect(stdout).toContain("Wrote guardbee-lock.json. Review the diff before you commit it.");
  });
});

describe("lock command usage", () => {
  it("exits 2 on an unknown option or a bad value", async () => {
    const io = { stdout: () => {}, stderr: () => {} };
    expect(await runLockCommand(["--nope"], io)).toBe(2);
    expect(await runLockCommand(["--live=maybe"], io)).toBe(2);
    expect(await runLockCommand(["--strict-live", "--live=off"], io)).toBe(2);
    expect(await runLockCommand(["verify", "--fail-on=severe"], io)).toBe(2);
    expect(await runLockCommand(["verify", "--offline", "--live=require"], io)).toBe(2);
  });
});
