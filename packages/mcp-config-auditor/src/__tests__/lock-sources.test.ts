import { describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { connectAndList } from "@guardbee/mcp-rug-pull-detector";
import { discoverProjectSources, PROJECT_SOURCES } from "../lock/sources.js";

const project = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "lock", "project");

/** A hand-rolled parser, to show the `parseYaml` option replaces the default. */
const stubYaml = () => ({ upstreams: { stubbed: { command: "node" } } });

describe("discoverProjectSources", () => {
  const found = discoverProjectSources(project, {});
  const ids = found.servers.map((s) => s.id);

  it("finds every default source that exists and nothing else", () => {
    expect(found.files.map((f) => f.file)).toEqual([
      ".mcp.json", ".cursor/mcp.json", ".vscode/mcp.json", ".gemini/settings.json", "guardbee-proxy.yaml", "config/gateway.yaml",
    ]);
    expect(found.errors).toEqual([]);
    expect(PROJECT_SOURCES.map((s) => s.path)).toContain("opencode.json");
  });

  it("reads Claude Code, Cursor, VS Code, Gemini and proxy servers", () => {
    expect(ids).toEqual(expect.arrayContaining([
      ".mcp.json#github", ".cursor/mcp.json#github", ".vscode/mcp.json#fetch", ".gemini/settings.json#search",
      "guardbee-proxy.yaml#files", "guardbee-proxy.yaml#remote", "config/gateway.yaml#inner",
    ]));
  });

  it("keeps the same name in two files as two identities", () => {
    expect(ids.filter((id) => id.endsWith("#github"))).toEqual([".cursor/mcp.json#github", ".mcp.json#github"]);
  });

  it("parses JSONC comments and trailing commas", () => {
    const cursor = found.servers.find((s) => s.id === ".cursor/mcp.json#github")!;
    expect(cursor.packageSpec).toBe("mcp-server-git==0.6.2");
  });

  it("sets the transport and the package spec", () => {
    expect(found.servers.find((s) => s.id === ".mcp.json#docs")).toMatchObject({ transport: "http" });
    expect(found.servers.find((s) => s.id === ".mcp.json#github")).toMatchObject({ transport: "stdio", packageSpec: "@modelcontextprotocol/server-github@1.2.0" });
  });

  it("skips disabled servers and lists them apart", () => {
    expect(ids).not.toContain(".mcp.json#old");
    expect(found.disabled.map((d) => d.id)).toEqual([".mcp.json#old"]);
  });

  it("does not read a Codex project config and says so", () => {
    expect(ids.some((id) => id.startsWith(".codex/"))).toBe(false);
    expect(found.unsupported).toEqual([{ file: ".codex/config.toml", message: "Codex project config is not yet supported as a lock source" }]);
    expect(PROJECT_SOURCES.map((s) => s.path)).not.toContain(".codex/config.toml");
  });

  it("does not read a TOML file that is named with --config either", () => {
    const named = discoverProjectSources(project, { configs: [".codex/config.toml", ".mcp.json"] });
    expect(named.errors).toEqual([]);
    expect(named.servers.some((s) => s.file.startsWith(".codex/"))).toBe(false);
    expect(named.unsupported.map((u) => u.file)).toEqual([".codex/config.toml"]);
  });

  it("follows the proxy entry's --config into the project and marks the entry as the proxy", () => {
    expect(found.servers.find((s) => s.id === ".mcp.json#gateway")?.isProxy).toBe(true);
    expect(found.servers.find((s) => s.id === ".mcp.json#github")?.isProxy).toBe(false);
  });

  it("keeps only the names of env variables and headers", () => {
    const github = found.servers.find((s) => s.id === ".mcp.json#github")!;
    expect(github.envNames).toEqual(["GITHUB_TOKEN", "LOG_LEVEL"]);
    expect(found.servers.find((s) => s.id === ".mcp.json#docs")!.headerNames).toEqual(["Authorization", "X-Team"]);
    expect(found.servers.find((s) => s.id === "guardbee-proxy.yaml#files")!.envNames).toEqual(["API_TOKEN"]);
  });

  it("carries no secret value anywhere in the result", () => {
    const text = JSON.stringify(found);
    for (const secret of ["fake-key-value-0001", "fake-token-value-0002", "fake-query-0004", "fake-bearer-0005", "fake-token-value-0006"]) {
      expect(text).not.toContain(secret);
    }
    expect(found.servers.find((s) => s.id === ".mcp.json#github")!.args).toEqual(["-y", "@modelcontextprotocol/server-github@1.2.0", "--api-key", "[redacted]"]);
    expect(found.servers.find((s) => s.id === ".mcp.json#docs")!.url).toBe("https://mcp.example.com/mcp?key=%E2%80%A6");
  });

  it("returns the launch spec only when asked", () => {
    expect(found.servers.every((s) => s.launch === undefined)).toBe(true);
    const withLaunch = discoverProjectSources(project, { keepLaunch: true });
    expect(withLaunch.servers.find((s) => s.id === ".mcp.json#github")!.launch?.env["GITHUB_TOKEN"]).toBe("fake-token-value-0002");
  });

  it("is deterministic", () => {
    expect(JSON.stringify(discoverProjectSources(project, {}))).toBe(JSON.stringify(found));
  });
});

describe("discoverProjectSources edge cases", () => {
  const temp = () => mkdtempSync(join(tmpdir(), "gb-lock-sources-"));

  it("does not read the home directory", () => {
    const home = temp();
    const root = temp();
    mkdirSync(join(home, ".cursor"));
    writeFileSync(join(home, ".cursor", "mcp.json"), JSON.stringify({ mcpServers: { homey: { command: "node" } } }));
    const saved = process.env["HOME"];
    process.env["HOME"] = home;
    try {
      const result = discoverProjectSources(root);
      expect(result.servers).toEqual([]);
      expect(result.files).toEqual([]);
    } finally {
      if (saved === undefined) delete process.env["HOME"];
      else process.env["HOME"] = saved;
      rmSync(home, { recursive: true, force: true });
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("returns nothing for an empty project without errors", () => {
    const root = temp();
    try {
      expect(discoverProjectSources(root)).toEqual({ servers: [], disabled: [], files: [], errors: [], unsupported: [] });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("reports a broken file and still reads the others", () => {
    const root = temp();
    try {
      writeFileSync(join(root, ".mcp.json"), "{ not json");
      mkdirSync(join(root, ".vscode"));
      writeFileSync(join(root, ".vscode", "mcp.json"), JSON.stringify({ servers: { a: { command: "node" } } }));
      const result = discoverProjectSources(root);
      expect(result.errors.map((e) => e.file)).toEqual([".mcp.json"]);
      expect(result.servers.map((s) => s.id)).toEqual([".vscode/mcp.json#a"]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("uses a parser passed in over the default", () => {
    const result = discoverProjectSources(project, { configs: ["guardbee-proxy.yaml"], parseYaml: stubYaml });
    expect(result.servers.map((s) => s.id)).toEqual(["guardbee-proxy.yaml#stubbed"]);
  });

  it("reports invalid YAML as an error", () => {
    const root = temp();
    try {
      writeFileSync(join(root, "guardbee-proxy.yaml"), "upstreams: [unclosed");
      expect(discoverProjectSources(root).errors.map((e) => e.file)).toEqual(["guardbee-proxy.yaml"]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("drops the user name and password of a server URL", () => {
    const root = temp();
    try {
      // Built here, so no file in the repository holds a URL with a password
      const credentials = ["user", "fake-pass-0003"].join(":");
      writeFileSync(join(root, ".mcp.json"), JSON.stringify({ mcpServers: { docs: { url: `https://${credentials}@mcp.example.com/mcp` } } }));
      const [server] = discoverProjectSources(root).servers;
      expect(server!.url).toBe("https://mcp.example.com/mcp");
      expect(JSON.stringify(server)).not.toContain("fake-pass-0003");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("reads Gemini httpUrl servers as HTTP", () => {
    const root = temp();
    try {
      mkdirSync(join(root, ".gemini"));
      writeFileSync(join(root, ".gemini", "settings.json"), JSON.stringify({ mcpServers: { remote: { httpUrl: "https://mcp.example.com/mcp?k=fake-0007", headers: { Authorization: "Bearer fake-0008" } } } }));
      const [server] = discoverProjectSources(root).servers;
      expect(server).toMatchObject({ transport: "http", url: "https://mcp.example.com/mcp?k=%E2%80%A6", headerNames: ["Authorization"] });
      expect(JSON.stringify(server)).not.toContain("fake-000");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("reads exactly the files named with configs, and reports a missing one", () => {
    const result = discoverProjectSources(project, { configs: [".vscode/mcp.json", "nope.json"] });
    expect(result.servers.map((s) => s.id)).toEqual([".vscode/mcp.json#fetch"]);
    expect(result.errors).toEqual([{ file: "nope.json", message: "File not found" }]);
  });

  it("does not follow a proxy --config that points outside the project", () => {
    const root = temp();
    try {
      writeFileSync(join(root, ".mcp.json"), JSON.stringify({ mcpServers: { gw: { command: "guardbee-proxy", args: ["--config", "../outside.yaml"] } } }));
      const result = discoverProjectSources(root, {});
      expect(result.errors).toEqual([]);
      expect(result.servers.map((s) => s.id)).toEqual([".mcp.json#gw"]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("live listing client", () => {
  it("is reachable from the config auditor", () => {
    expect(typeof connectAndList).toBe("function");
  });
});

describe("parseMcpConfig", () => {
  it("reads httpUrl as the server URL", async () => {
    const { parseMcpConfig } = await import("../parseConfig.js");
    expect(parseMcpConfig('{"mcpServers":{"a":{"httpUrl":"https://x.example/mcp"},"b":{"command":"node"}}}').servers.map((s) => s.url)).toEqual(["https://x.example/mcp", undefined]);
  });
});
