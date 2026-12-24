import { afterEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { buildInventory, discoverHostMcp, discoverShadowMcp, parseAllowlist } from "../index.js";

const homes: string[] = [];
afterEach(() => {
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
});

/** discover on a home folder holding one client's config file. */
function discover(client: string, text: string, options: { allowlist?: string } = {}) {
  const home = mkdtempSync(join(tmpdir(), "gb-discover-checks-"));
  homes.push(home);
  const path = join(home, "config");
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return discoverHostMcp({ paths: [{ client, path }], ...(options.allowlist ? { allowlist: parseAllowlist(options.allowlist) } : {}) });
}
const found = (result: ReturnType<typeof discover>) => result.findings.map((f) => `${f.server}:${f.patternId}`).sort();

describe("discover checks how each server is set up", () => {
  const typo = "@modelcontextprotocol/server-filesytem@1.0.0";

  it.each([
    ["cursor", JSON.stringify({ mcpServers: { files: { command: "npx", args: ["-y", typo] } } })],
    ["codex", `[mcp_servers.files]\ncommand = "npx"\nargs = ["-y", "${typo}"]\n`],
    ["zed", `// settings\n{ "context_servers": { "files": { "command": { "path": "npx", "args": ["-y", "${typo}"] } } }, }`],
    ["opencode", JSON.stringify({ mcp: { files: { type: "local", command: ["npx", "-y", typo] } } })],
    ["claude-code", JSON.stringify({ projects: { "/work/app": { mcpServers: { files: { command: "npx", args: ["-y", typo] } } } } })],
    ["vscode", `{ // with a comment\n "servers": { "files": { "command": "npx", "args": ["-y", "${typo}"] } } }`],
  ])("in %s's own format", (client, text) => {
    expect(found(discover(client, text))).toEqual(["files:typosquat_package"]);
  });

  it("reports a server set up the same way in two Claude Code projects once", () => {
    const servers = { mcpServers: { files: { command: "npx", args: ["-y", typo] } } };
    expect(found(discover("claude-code", JSON.stringify({ projects: { "/a": servers, "/b": servers } })))).toEqual(["files:typosquat_package"]);
  });

  it("reports a name defined twice in one file", () => {
    const server = { command: "node", args: ["a.js"] };
    expect(found(discover("cursor", JSON.stringify({ mcpServers: { a: server }, servers: { a: server } })))).toContain("a:duplicate_server_name");
  });

  it("does not repeat a secret in the result", () => {
    const token = `ghp_${"a1B2c3D4e5F6".repeat(3)}`;
    const result = discover("codex", `[mcp_servers.gh]\ncommand = "node"\n[mcp_servers.gh.env]\nGITHUB_TOKEN = "${token}"\n`);
    expect(found(result)).toContain("gh:secret_in_env");
    expect(JSON.stringify(result.findings)).not.toContain(token);
  });
});

describe("discover without an allowlist", () => {
  const clean = JSON.stringify({ mcpServers: { files: { command: "npx", args: ["-y", "@modelcontextprotocol/server-filesystem@0.6.2"] } } });

  it("has no findings for a server that is set up well, and keeps the unreviewed servers as notes", () => {
    const result = discover("cursor", clean);
    expect(result.findings).toEqual([]);
    expect(result.notes?.map((f) => f.patternId)).toEqual(["allowlist_not_configured", "unreviewed_mcp_server"]);
  });

  it.each(["vscode", "codex", "claude-code"])("has no findings for an empty %s file", (client) => {
    expect(discover(client, "\n").findings).toEqual([]);
  });

  it("still counts unreviewed servers in the inventory", () => {
    const inventory = buildInventory(discover("cursor", clean), { includeUser: false });
    expect(inventory.summary.unreviewed).toBe(1);
    expect(inventory.servers[0]!.findings).toContain("unreviewed_mcp_server");
  });

  it("reports an unapproved server as a finding when there is an allowlist", () => {
    const result = discover("cursor", clean, { allowlist: "name:other" });
    expect(found(result)).toEqual(["files:shadow_mcp_server"]);
    expect(result.notes).toEqual([]);
  });

  it("leaves discoverShadowMcp as it was for its other callers", () => {
    const home = mkdtempSync(join(tmpdir(), "gb-discover-checks-"));
    homes.push(home);
    const path = join(home, "mcp.json");
    writeFileSync(path, clean.replace("@0.6.2", ""));
    expect(discoverShadowMcp({ paths: [{ client: "cursor", path }] }).findings.map((f) => f.patternId)).toEqual(["allowlist_not_configured", "unreviewed_mcp_server"]);
  });
});
