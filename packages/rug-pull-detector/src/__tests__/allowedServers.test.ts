import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import type { McpServer } from "@modelcontextprotocol/server";
import { allowedStdioTarget, ALLOWED_CONFIG_ENV } from "../allowedServers.js";
import { registerTools } from "../server.js";

type Handler = (args: Record<string, unknown>) => Promise<{ content: { text: string }[] }>;
const tools: Record<string, Handler> = {};
registerTools({ registerTool: (name: string, _config: unknown, handler: Handler) => void (tools[name] = handler) } as unknown as McpServer);

const fixture = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "mock-server.mjs");
let dir: string;
let config: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "gb-rug-allow-"));
  config = join(dir, "mcp.json");
  writeFileSync(config, JSON.stringify({ mcpServers: {
    notes: { command: process.execPath, args: [fixture], env: { FIXTURE_MODE: "v1" } },
    remote: { url: "https://example.com/mcp" },
    bad: { command: "bad", args: [1] },
    twoA: { command: "two", env: { A: "1" } },
    twoB: { command: "two", env: { A: "2" } },
  } }));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));
afterEach(() => vi.unstubAllEnvs());

// GHSA-mf9h-r92w-798f: the tools started any command the caller sent
describe("commands sent to the MCP tools", () => {
  for (const name of ["check_server", "baseline_server"]) {
    it(`${name} does not start a command that is not configured`, async () => {
      const marker = join(dir, `${name}.txt`);
      const attack = { command: process.execPath, args: ["-e", `require("fs").writeFileSync(${JSON.stringify(marker)}, "x")`] };
      vi.stubEnv(ALLOWED_CONFIG_ENV, undefined);
      await expect(tools[name]!(attack)).rejects.toThrow("is off");
      vi.stubEnv(ALLOWED_CONFIG_ENV, config);
      await expect(tools[name]!(attack)).rejects.toThrow("was not started");
      expect(existsSync(marker)).toBe(false);
    });
  }

  it("check_server starts a configured server", async () => {
    vi.stubEnv(ALLOWED_CONFIG_ENV, config);
    const result = await tools.check_server!({ command: process.execPath, args: [fixture], label: "allowed-servers-test", autoBaseline: false });
    expect(result.content[0]!.text).toContain("No baseline stored");
  }, 15000);
});

describe("allowedStdioTarget", () => {
  it("takes the environment from the config", () => {
    expect(allowedStdioTarget({ command: process.execPath, args: [fixture] }, config)).toMatchObject({ env: { FIXTURE_MODE: "v1" } });
  });

  it("refuses env and cwd from the caller", () => {
    expect(() => allowedStdioTarget({ command: process.execPath, args: [fixture], env: { NODE_OPTIONS: "--require=/tmp/x.js" } }, config)).toThrow("Leave out");
    expect(() => allowedStdioTarget({ command: process.execPath, args: [fixture], cwd: "/tmp" }, config)).toThrow("Leave out");
  });

  it("needs the same arguments, whole and in order", () => {
    for (const args of [undefined, [], [fixture, "--extra"], ["-e", fixture]]) {
      expect(() => allowedStdioTarget({ command: process.execPath, args }, config)).toThrow("was not started");
    }
  });

  it("skips malformed entries and refuses an ambiguous command", () => {
    expect(() => allowedStdioTarget({ command: "bad", args: [] }, config)).toThrow("was not started");
    expect(() => allowedStdioTarget({ command: "two" }, config)).toThrow("more than once");
  });

  it("does not quote a config that is not JSON", () => {
    const broken = join(dir, "broken.json");
    writeFileSync(broken, "sk-secret-value");
    let message = "";
    try { allowedStdioTarget({ command: "x" }, broken); } catch (err) { message = String(err); }
    expect(message).toContain("could not be read as JSON");
    expect(message).not.toContain("sk-secret");
  });
});
