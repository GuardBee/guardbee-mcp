import { spawnSync } from "child_process";
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { describe, expect, it, vi } from "vitest";
import { applyFix, planFix } from "../fix.js";
import { auditServers } from "../rules.js";
import { parseMcpConfig } from "../parseConfig.js";

// The last test starts the command twice, which is slow on a busy CI machine
vi.setConfig({ testTimeout: 60_000 });

const asked: string[] = [];
const registry = async (url: string) => {
  asked.push(url);
  if (url.includes("missing")) return new Response("{}", { status: 404 });
  return Response.json(url.includes("/pypi/") ? { info: { version: "2026.1.5" } } : { version: "1.4.2" });
};
const plan = (servers: Record<string, unknown>) => planFix(JSON.stringify({ theme: "dark", mcpServers: servers }, null, 4) + "\n", { fetch: registry });

describe("fix", () => {
  it("pins npm and PyPI launches and keeps everything else, indentation included", async () => {
    const result = await plan({
      a: { command: "npx", args: ["-y", "@acme/notes-mcp", "--root", "."], env: { TOKEN: "x" } },
      b: { command: "npx", args: ["--package=notes-mcp@latest", "notes"] },
      c: { command: "uvx", args: ["mcp-server-git"] },
      d: { command: "uvx", args: ["--from", "mcp-server-git", "git-mcp"] },
      e: { command: "npx", args: ["notes-mcp@1.0.0"] },
      f: { command: "node", args: ["server.js"] },
    });
    const after = JSON.parse(result.text);
    expect(after.theme).toBe("dark");
    expect(after.mcpServers.a).toEqual({ command: "npx", args: ["-y", "@acme/notes-mcp@1.4.2", "--root", "."], env: { TOKEN: "x" } });
    expect(after.mcpServers.b.args).toEqual(["--package=notes-mcp@1.4.2", "notes"]);
    expect(after.mcpServers.c.args).toEqual(["mcp-server-git@2026.1.5"]);
    expect(after.mcpServers.d.args).toEqual(["--from", "mcp-server-git==2026.1.5", "git-mcp"]);
    expect(result.changes.map((c) => c.server)).toEqual(["a", "b", "c", "d"]);
    expect(result.text).toContain('\n    "theme"');
    expect(asked).toContain("https://registry.npmjs.org/%40acme%2Fnotes-mcp/latest");
    const left = auditServers(parseMcpConfig(result.text).servers, result.text).map((f) => f.patternId);
    expect(left).not.toContain("unpinned_package");
  });

  it("removes only the wildcard from auto-approve", async () => {
    const result = await plan({ a: { command: "node", args: [], autoApprove: ["*", "read"] }, b: { command: "node", args: [], alwaysAllow: true } });
    expect(JSON.parse(result.text).mcpServers).toMatchObject({ a: { autoApprove: ["read"] }, b: { alwaysAllow: [] } });
  });

  it("leaves ranges, extras and packages the registry does not know to a person", async () => {
    const result = await plan({
      range: { command: "npx", args: ["notes-mcp@^1.2.0"] },
      extras: { command: "uvx", args: ["--from", "mcp[cli]", "mcp"] },
      gone: { command: "npx", args: ["missing-mcp"] },
    });
    expect(result.changes).toEqual([]);
    expect(result.skipped.map((s) => s.server)).toEqual(expect.arrayContaining(["range", "gone"]));
    expect(JSON.parse(result.text).mcpServers.extras.args).toEqual(["--from", "mcp[cli]", "mcp"]);
  });

  it("refuses a file with comments and never quotes it", async () => {
    await expect(planFix('{ // TOPSECRET\n "mcpServers": {} }')).rejects.toThrow(/comments/);
    await expect(planFix('{ // TOPSECRET\n "mcpServers": {} }')).rejects.not.toThrow(/TOPSECRET/);
  });

  it("writes a private backup and keeps the file's mode; a changed file is not overwritten", async () => {
    const dir = mkdtempSync(join(tmpdir(), "gb-fix-"));
    const file = join(dir, "mcp.json");
    const original = JSON.stringify({ mcpServers: { a: { command: "npx", args: ["x-mcp"] } } });
    writeFileSync(file, original, { mode: 0o600 });
    const fixed = await planFix(original, { fetch: registry });
    const backup = applyFix(file, fixed, original);
    expect(readFileSync(backup, "utf8")).toBe(original);
    expect(readFileSync(file, "utf8")).toContain("x-mcp@1.4.2");
    if (process.platform !== "win32") for (const path of [file, backup]) expect(statSync(path).mode & 0o777).toBe(0o600);
    expect(readdirSync(dir)).toHaveLength(2);
    expect(() => applyFix(file, fixed, original)).toThrow("changed while");
  });

  it("changes nothing without --apply", () => {
    const dir = mkdtempSync(join(tmpdir(), "gb-fix-"));
    const file = join(dir, "mcp.json");
    const text = JSON.stringify({ mcpServers: { a: { command: "node", args: ["a.js"], autoApprove: ["*"] } } });
    writeFileSync(file, text);
    const cli = join(__dirname, "..", "..", "dist", "cli.js");
    const dry = spawnSync(process.execPath, [cli, "fix", file], { encoding: "utf8" });
    expect(dry.stdout).toContain("Nothing was changed");
    expect(readFileSync(file, "utf8")).toBe(text);
    expect(spawnSync(process.execPath, [cli, "fix", file, "--apply"], { encoding: "utf8" }).status).toBe(0);
    expect(JSON.parse(readFileSync(file, "utf8")).mcpServers.a.autoApprove).toEqual([]);
  });
});
