import fs from "fs";
import os from "os";
import path from "path";
import { describe, expect, it } from "vitest";
import { parse as parseYaml } from "yaml";
import { parseGatewayYaml } from "../gateway/config.js";
import { CLIENTS, clientConfigPath, defaultSandboxRuntime, planInit, planUndo, runInit, runUndo } from "../init.js";

const desktop = {
  globalShortcut: "Ctrl+Space",
  mcpServers: {
    github: { command: "npx", args: ["-y", "@modelcontextprotocol/server-github"], env: { GITHUB_TOKEN: "ghp_x" } },
    "my db!": { command: "node", args: ["db.js"] },
    remote: { url: "https://mcp.example.com/mcp", headers: { Authorization: "Bearer r" } },
    legacy: { type: "sse", url: "https://sse.example.com/sse" },
    old: { command: "node", args: ["old.js"], disabled: true },
  },
};

describe("planInit", () => {
  const plan = planInit(JSON.stringify(desktop), "/home/u/.guardbee/p.yaml", "/home/u/.guardbee/audit.jsonl");

  it("moves stdio and Streamable HTTP servers into a YAML the proxy accepts", () => {
    expect(plan.migrated).toEqual({ github: "github", "my db!": "my-db", remote: "remote", legacy: "legacy" });
    const cfg = parseGatewayYaml(plan.yaml);
    expect(cfg.upstreams["github"]).toEqual({
      command: "npx",
      args: ["-y", "@modelcontextprotocol/server-github"],
      env: { GITHUB_TOKEN: "ghp_x" },
    });
    expect(cfg.upstreams["remote"]).toEqual({ url: "https://mcp.example.com/mcp", headers: { Authorization: "Bearer r" } });
    expect(cfg.upstreams["legacy"]).toEqual({ url: "https://sse.example.com/sse", transport: "sse" });
    expect(cfg.taint.mode).toBe("strict");
    expect(cfg.audit).toMatchObject({ sink: "file", filePath: "/home/u/.guardbee/audit.jsonl" });
  });

  it("moves an SSE server given only by a /sse URL, and keeps a /mcp URL on Streamable HTTP", () => {
    const cfg = parseGatewayYaml(
      planInit(JSON.stringify({ mcpServers: { cf: { url: "https://x.example/sse" }, mcp: { url: "https://y.example/mcp" } } }), "/p.yaml", "/a.jsonl").yaml,
    );
    expect(cfg.upstreams["cf"]).toEqual({ url: "https://x.example/sse", transport: "sse" });
    expect(cfg.upstreams["mcp"]).toEqual({ url: "https://y.example/mcp" });
  });

  it("keeps disabled servers, other settings, and adds the proxy entry", () => {
    const client = JSON.parse(plan.clientConfig);
    expect(client.globalShortcut).toBe("Ctrl+Space");
    expect(Object.keys(client.mcpServers)).toEqual(["old", "guardbee"]);
    expect(client.mcpServers.guardbee).toEqual({
      command: "npx",
      args: ["-y", "@guardbee/mcp-security-proxy@^1", "--config", "/home/u/.guardbee/p.yaml"],
    });
    expect(plan.kept).toEqual([{ name: "old", reason: "disabled" }]);
  });

  it("leaves an existing proxy entry alone and refuses when nothing is left to move", () => {
    const proxied = { mcpServers: { guardbee: { command: "npx", args: ["-y", "@guardbee/mcp-security-proxy", "--config", "x"] } } };
    expect(() => planInit(JSON.stringify(proxied), "/p.yaml", "/a.jsonl")).toThrow("No MCP servers");
  });

  it("does not collide with a server already called guardbee", () => {
    const cfg = { mcpServers: { guardbee: { command: "my-own-guardbee", disabled: true }, a: { command: "node" } } };
    const client = JSON.parse(planInit(JSON.stringify(cfg), "/p.yaml", "/a.jsonl").clientConfig);
    expect(Object.keys(client.mcpServers)).toEqual(["guardbee", "guardbee-gateway"]);
  });
});

describe("runInit", () => {
  function setup() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gb-init-"));
    const client = path.join(dir, "claude_desktop_config.json");
    fs.writeFileSync(client, JSON.stringify(desktop, null, 2));
    return { dir, client, yaml: path.join(dir, "guardbee", "guardbee-proxy.yaml") };
  }

  it("writes the YAML with 0600, backs up and rewrites the client config", () => {
    const { client, yaml } = setup();
    const original = fs.readFileSync(client, "utf8");
    const result = runInit({ clientConfigPath: client, yamlPath: yaml, now: new Date("2026-09-30T12:00:00Z") });

    expect(fs.readFileSync(result.backupPath!, "utf8")).toBe(original);
    expect(result.backupPath).toContain("guardbee-backup-2026-09-30T12-00-00-000Z");
    expect(fs.statSync(yaml).mode & 0o777).toBe(0o600);
    expect(fs.statSync(result.backupPath!).mode & 0o777).toBe(0o600);
    expect(parseYaml(fs.readFileSync(yaml, "utf8")).upstreams.github.command).toBe("npx");
    expect(JSON.parse(fs.readFileSync(client, "utf8")).mcpServers.guardbee.args).toContain(yaml);
  });

  it("dry run touches nothing", () => {
    const { client, yaml } = setup();
    const before = fs.readFileSync(client, "utf8");
    runInit({ clientConfigPath: client, yamlPath: yaml, dryRun: true });
    expect(fs.readFileSync(client, "utf8")).toBe(before);
    expect(fs.existsSync(yaml)).toBe(false);
  });

  it("will not overwrite an existing YAML without force; with force it also tightens the mode", () => {
    const { client, yaml } = setup();
    fs.mkdirSync(path.dirname(yaml), { recursive: true });
    fs.writeFileSync(yaml, "version: 1\n", { mode: 0o644 });
    expect(() => runInit({ clientConfigPath: client, yamlPath: yaml })).toThrow("--force");
    runInit({ clientConfigPath: client, yamlPath: yaml, force: true });
    expect(fs.statSync(yaml).mode & 0o777).toBe(0o600);
  });
});

describe("clientConfigPath", () => {
  it("knows each client's user config location", () => {
    expect(clientConfigPath("claude-desktop", "darwin", "/Users/a")).toBe(
      "/Users/a/Library/Application Support/Claude/claude_desktop_config.json",
    );
    expect(clientConfigPath("claude-desktop", "linux", "/home/a")).toBe("/home/a/.config/Claude/claude_desktop_config.json");
    expect(clientConfigPath("cursor", "linux", "/home/a")).toBe("/home/a/.cursor/mcp.json");
    expect(clientConfigPath("claude-code", "linux", "/home/a")).toBe("/home/a/.claude.json");
  });
});

describe("init --sandbox", () => {
  it("puts stdio servers in the sandbox, with their directory arguments writable, and leaves containers and HTTP servers alone", () => {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guardbee-init-sandbox-")));
    const cfg = {
      mcpServers: {
        files: { command: "npx", args: ["-y", "@modelcontextprotocol/server-filesystem", dir, "/does/not/exist"] },
        github: { command: "docker", args: ["run", "-i", "--rm", "ghcr.io/github/github-mcp-server"] },
        remote: { url: "https://mcp.example.com/mcp" },
      },
    };
    const plan = planInit(JSON.stringify(cfg), path.join(dir, "p.yaml"), path.join(dir, "a.jsonl"), { sandbox: "docker", home: os.homedir() });
    const config = parseGatewayYaml(plan.yaml);
    expect(config.upstreams["files"]).toMatchObject({ sandbox: { runtime: "docker", fs: { readWrite: [dir] }, network: "open" } });
    expect(config.upstreams["github"]).not.toHaveProperty("sandbox");
    expect(config.upstreams["remote"]).not.toHaveProperty("sandbox");
    expect(plan.yaml).toContain("docker sandbox");
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("picks the runtime the OS has", () => {
    expect(defaultSandboxRuntime("darwin")).toBe("sandbox-exec");
    expect(defaultSandboxRuntime("win32")).toBe("docker");
    expect(defaultSandboxRuntime("linux", "")).toBe("docker");
  });
});

describe("init with MCP Index grades", () => {
  const index = {
    format: 1 as const,
    rubricVersion: "2026-11",
    generatedAt: "2026-11-01T00:00:00Z",
    servers: [
      { name: "io.github.a/good", version: "1", packages: [{ ecosystem: "npm" as const, identifier: "good-mcp" }], remote: false, grade: "A" as const, score: 95, reasons: [], scannedAt: "2026-11-01T00:00:00Z" },
      { name: "io.github.b/bad", version: "1", packages: [{ ecosystem: "npm" as const, identifier: "bad-mcp" }], remote: false, grade: "D" as const, score: 64, reasons: [], scannedAt: "2026-11-01T00:00:00Z" },
    ],
  };
  const config = JSON.stringify({ mcpServers: { good: { command: "npx", args: ["-y", "good-mcp"] }, bad: { command: "npx", args: ["-y", "bad-mcp"] }, local: { command: "node", args: ["s.js"] } } });

  it("shows each server's grade and leaves out the ones below --min-grade", () => {
    const plan = planInit(config, "/p.yaml", "/a.jsonl", { grades: { index, minGrade: "C" } });
    expect(plan.graded.map((g) => [g.name, g.grade])).toEqual([
      ["good", "A"],
      ["bad", "D"],
      ["local", null],
    ]);
    expect(plan.blocked).toEqual([{ name: "bad", reason: expect.stringContaining("grade D is below --min-grade C") }]);
    expect(Object.keys(plan.migrated)).toEqual(["good", "local"]);
    // Neither behind the proxy nor still in the client config, where it would run unchecked
    expect(Object.keys(JSON.parse(plan.clientConfig).mcpServers)).toEqual(["guardbee"]);
    expect(plan.yaml).not.toContain("bad-mcp");
  });

  it("only shows grades without --min-grade", () => {
    const plan = planInit(config, "/p.yaml", "/a.jsonl", { grades: { index } });
    expect(plan.blocked).toEqual([]);
    expect(Object.keys(plan.migrated)).toEqual(["good", "bad", "local"]);
  });
});

describe("init for other clients", () => {
  const init = (config: unknown, client?: (typeof CLIENTS)[number]) => {
    const plan = planInit(JSON.stringify(config), "/p.yaml", "/a.jsonl", client ? { client } : {});
    return { ...plan, client: JSON.parse(plan.clientConfig), cfg: parseGatewayYaml(plan.yaml) };
  };

  it("has a config path for each", () => {
    for (const client of CLIENTS) expect(path.isAbsolute(clientConfigPath(client, "linux", "/home/a"))).toBe(true);
    expect(clientConfigPath("vscode", "darwin", "/Users/a")).toBe("/Users/a/Library/Application Support/Code/User/mcp.json");
  });

  it("reads and writes VS Code's `servers`, and leaves what only VS Code can start", () => {
    const { client, cfg, kept } = init({
      inputs: [{ id: "t" }],
      servers: {
        git: { type: "stdio", command: "uvx", args: ["mcp-server-git"] },
        gh: { type: "http", url: "https://mcp.example.com/mcp", headers: { Authorization: "Bearer ${input:t}" } },
        here: { command: "node", args: ["${workspaceFolder}/s.js"] },
        file: { command: "node", args: ["s.js"], envFile: ".env" },
      },
    });
    expect(Object.keys(cfg.upstreams)).toEqual(["git"]);
    expect(Object.keys(client.servers)).toEqual(["gh", "here", "file", "guardbee"]);
    expect(client.servers.guardbee.type).toBe("stdio");
    expect(client.inputs).toEqual([{ id: "t" }]);
    expect(client).not.toHaveProperty("mcpServers");
    expect(kept.map((k) => k.name)).toEqual(["gh", "here", "file"]);
  });

  it("keeps tools that were turned off turned off, and does not widen a list of allowed tools", () => {
    const { cfg, kept } = init({
      mcpServers: {
        "my fs": { command: "node", args: ["fs.js"], disabledTools: ["write_file"] },
        g: { httpUrl: "https://g.example/mcp", excludeTools: ["drop"] },
        only: { command: "node", args: ["o.js"], includeTools: ["read"] },
      },
    });
    expect(cfg.tools.hide).toEqual(["my-fs__write_file", "g__drop"]);
    expect(cfg.upstreams["g"]).toEqual({ url: "https://g.example/mcp" });
    expect(kept).toEqual([{ name: "only", reason: expect.stringContaining("only some of its tools") }]);
  });

  it("writes the fields Copilot CLI needs", () => {
    const { client, cfg } = init({ mcpServers: { a: { type: "local", command: "node", args: ["a.js"], tools: ["*"] } } }, "copilot-cli");
    expect(client.mcpServers.guardbee).toMatchObject({ type: "local", tools: ["*"], command: "npx" });
    expect(Object.keys(cfg.upstreams)).toEqual(["a"]);
  });

  it("refuses a file with comments without quoting it", () => {
    expect(() => planInit('{ // TOPSECRET\n"servers": {} }', "/p.yaml", "/a.jsonl")).toThrow(/comments/);
    expect(() => planInit('{ // TOPSECRET\n"servers": {} }', "/p.yaml", "/a.jsonl")).not.toThrow(/TOPSECRET/);
  });
});

describe("init --undo", () => {
  const setup = (config: unknown = desktop) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gb-undo-"));
    const client = path.join(dir, "mcp.json");
    fs.writeFileSync(client, JSON.stringify(config, null, 2));
    const read = () => JSON.parse(fs.readFileSync(client, "utf8"));
    return { dir, client, read, init: (out: string, now: string) => runInit({ clientConfigPath: client, yamlPath: path.join(dir, out), now: new Date(now) }) };
  };

  it("puts the servers back in their order and keeps what changed since", () => {
    const { client, read, init } = setup();
    init("p.yaml", "2026-10-01T00:00:00Z");
    const now = read();
    now.globalShortcut = "Ctrl+J";
    now.mcpServers.later = { command: "node", args: ["later.js"] };
    fs.writeFileSync(client, JSON.stringify(now));
    const result = runUndo({ clientConfigPath: client });
    expect(read()).toEqual({ globalShortcut: "Ctrl+J", mcpServers: { ...desktop.mcpServers, later: { command: "node", args: ["later.js"] } } });
    expect(Object.keys(read().mcpServers)).toEqual([...Object.keys(desktop.mcpServers), "later"]);
    expect(result.restored).toEqual(["github", "my db!", "remote", "legacy"]);
    expect(fs.existsSync(result.backupPath)).toBe(true);
    expect(() => runUndo({ clientConfigPath: client })).toThrow();
  });

  it("undoes one init at a time", () => {
    const { client, read, init } = setup({ mcpServers: { a: { command: "node", args: ["a.js"] } } });
    init("one.yaml", "2026-10-01T00:00:00Z");
    const now = read();
    now.mcpServers.b = { command: "node", args: ["b.js"] };
    fs.writeFileSync(client, JSON.stringify(now));
    init("two.yaml", "2026-10-02T00:00:00Z");
    runUndo({ clientConfigPath: client });
    expect(Object.keys(read().mcpServers)).toEqual(["guardbee", "b"]);
    runUndo({ clientConfigPath: client });
    expect(Object.keys(read().mcpServers)).toEqual(["a", "b"]);
  });

  it("gives back a server whose name the proxy took", () => {
    const before = JSON.stringify({ mcpServers: { guardbee: { command: "node", args: ["mine.js"] } } });
    const undone = planUndo(planInit(before, "/p.yaml", "/a.jsonl").clientConfig, before);
    expect(JSON.parse(undone.clientConfig)).toEqual(JSON.parse(before));
  });

  it("changes nothing on a dry run, without a backup, or without the proxy", () => {
    const { dir, client, init } = setup();
    expect(() => runUndo({ clientConfigPath: client })).toThrow("No backup");
    init("p.yaml", "2026-10-01T00:00:00Z");
    const before = fs.readFileSync(client, "utf8");
    const files = fs.readdirSync(dir);
    runUndo({ clientConfigPath: client, dryRun: true });
    expect(fs.readFileSync(client, "utf8")).toBe(before);
    expect(fs.readdirSync(dir)).toEqual(files);
    fs.writeFileSync(client, JSON.stringify({ mcpServers: {} }));
    expect(() => runUndo({ clientConfigPath: client })).toThrow("nothing to undo");
  });
});
