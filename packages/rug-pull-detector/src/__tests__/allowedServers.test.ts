import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import { createServer, type Server } from "http";
import type { AddressInfo } from "net";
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

describe("URLs sent to the MCP tools", () => {
  let server: Server;
  let port: number;
  let requests = 0;

  beforeAll(async () => {
    server = createServer((_req, res) => {
      requests++;
      res.writeHead(404).end();
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => new Promise((done) => server.close(done)));

  for (const name of ["check_server", "baseline_server"]) {
    it(`${name} does not contact a private address that is not configured`, async () => {
      vi.stubEnv(ALLOWED_CONFIG_ENV, config);
      requests = 0;
      for (const host of ["127.0.0.1", "localhost", "[::ffff:127.0.0.1]", "2130706433"]) {
        await expect(tools[name]!({ url: `http://${host}:${port}/mcp` }), host).rejects.toThrow("blockPrivate");
      }
      expect(requests).toBe(0);
    }, 20000);
  }

  it("contacts a private address whose URL is configured, and only that URL", async () => {
    const url = `http://127.0.0.1:${port}/mcp`;
    const file = join(dir, "local-url.json");
    writeFileSync(file, JSON.stringify({ mcpServers: { local: { url } } }));
    vi.stubEnv(ALLOWED_CONFIG_ENV, file);
    requests = 0;
    await expect(tools["check_server"]!({ url })).rejects.toThrow();
    expect(requests).toBeGreaterThan(0);
    requests = 0;
    await expect(tools["check_server"]!({ url: `${url}/admin` })).rejects.toThrow("blockPrivate");
    expect(requests).toBe(0);
  }, 20000);

  it("refuses the cloud metadata address even when it is configured", async () => {
    const url = "http://169.254.169.254/latest/meta-data/";
    const file = join(dir, "metadata.json");
    writeFileSync(file, JSON.stringify({ mcpServers: { metadata: { url } } }));
    vi.stubEnv(ALLOWED_CONFIG_ENV, file);
    await expect(tools["check_server"]!({ url })).rejects.toThrow("link-local");
  }, 20000);
});
