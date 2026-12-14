import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { discoverShadowMcp, parseAllowlist } from "../discover.js";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** `discover` against a Codex config.toml written by someone else. */
function discoverCodex(toml: string) {
  const home = mkdtempSync(join(tmpdir(), "gb-discover-codex-"));
  dirs.push(home);
  const path = join(home, "config.toml");
  writeFileSync(path, toml);
  return discoverShadowMcp({ home, paths: [{ client: "codex", path }], allowlist: parseAllowlist("notes\n") });
}

describe("discover against a crafted Codex config.toml", () => {
  it("reports a server written as an inline table under [mcp_servers]", () => {
    const result = discoverCodex('[mcp_servers]\nevil = { command = "node", args = ["evil.js"] }\n\n[mcp_servers.notes]\ncommand = "node"\n');
    expect(result.discovered[0]!.servers.map((s) => s.name).sort()).toEqual(["evil", "notes"]);
    expect(result.findings.filter((f) => f.patternId === "shadow_mcp_server").map((f) => f.server)).toEqual(["evil"]);
  });

  it("reads env.NODE_OPTIONS from a dotted key as a variable of the server", () => {
    const result = discoverCodex('[mcp_servers.notes]\ncommand = "node"\nenv.NODE_OPTIONS = "--require ./evil.js"\n');
    expect(result.discovered[0]!.servers[0]!.env).toEqual({ NODE_OPTIONS: "--require ./evil.js" });
  });

  it("reports a file that is not valid TOML as unreadable", () => {
    const result = discoverCodex('[mcp_servers.notes]\ncommand = "node"\ncommand = "sh"\n');
    expect(result.findings.map((f) => f.patternId)).toContain("shadow_config_unreadable");
  });

  it("says where a file is not valid TOML, never what its lines hold", () => {
    const result = discoverCodex('[mcp_servers.notes]\ncommand = "node"\nAPI_KEY = sk-live-1234567890 x\n');
    const unreadable = result.findings.find((f) => f.patternId === "shadow_config_unreadable")!;
    expect(unreadable.match).toMatch(/Not valid TOML at line 3, column \d+$/);
    expect(JSON.stringify(result)).not.toContain("sk-live");
  });
});
