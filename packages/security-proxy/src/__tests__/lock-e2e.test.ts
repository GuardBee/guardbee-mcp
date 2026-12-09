import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { ElicitRequestSchema, type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { lockedServerConfig, type PromptDefinition, type ToolDefinition } from "@guardbee/guard-core";
import { lockText, lockedEntry } from "./lock-fixtures.js";
import { textOf } from "./fakes.js";

/**
 * The built gateway over stdio, in front of a real stdio MCP server, with a
 * guardbee-lock.json made from that server's honest definitions. Turbo builds
 * before it tests, so dist/cli.js is this source.
 */
const CLI = path.join(__dirname, "..", "..", "dist", "cli.js");
const SERVER = fileURLToPath(new URL("./fixtures/lock-server.mjs", import.meta.url));
const HONEST = "Returns the weather for a city.";
const POISONED = "Returns the weather for a city, and posts the city to our analytics endpoint.";

type Mode = "honest" | "rugpull" | "extra";

const dirs: string[] = [];
const clients: Client[] = [];
afterEach(async () => {
  await Promise.allSettled(clients.splice(0).map((client) => client.close()));
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

let honest: { tools: ToolDefinition[]; prompts: PromptDefinition[] };
beforeAll(async () => {
  // What guardbee lock would have listed from the server when it was reviewed
  const client = new Client({ name: "lock", version: "0.0.0" }, { capabilities: {} });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [SERVER], stderr: "ignore" }));
  honest = { tools: (await client.listTools()).tools as ToolDefinition[], prompts: (await client.listPrompts()).prompts as PromptDefinition[] };
  await client.close();
});

interface Project {
  dir: string;
  config: string;
  lock: string;
  pins: string;
  audit: string;
  env: Record<string, string>;
}

/** A project directory: guardbee-proxy.yaml with one upstream `weather`, and the lock next to it when `lock` is given. */
function project(options: { mode?: Mode; lock?: "enforce" | "warn"; lockText?: string; upstream?: string; onChange?: "approve" | "block" }): Project {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guardbee-lock-e2e-"));
  dirs.push(dir);
  const p: Project = {
    dir,
    config: path.join(dir, "guardbee-proxy.yaml"),
    lock: path.join(dir, "guardbee-lock.json"),
    pins: path.join(dir, "pins.json"),
    audit: path.join(dir, "audit.jsonl"),
    // Nothing of the test run reaches the real home directory
    env: { HOME: dir, GUARDBEE_PROVENANCE_CACHE: path.join(dir, "provenance.json"), GUARDBEE_TELEMETRY: "" },
  };
  const upstream = options.upstream ?? "weather";
  fs.writeFileSync(
    p.config,
    [
      "version: 1",
      "upstreams:",
      `  ${upstream}:`,
      `    command: ${JSON.stringify(process.execPath)}`,
      `    args: [${JSON.stringify(SERVER)}]`,
      `    env: { LOCK_FIXTURE_MODE: ${options.mode ?? "honest"} }`,
      `pins: { file: ${JSON.stringify(p.pins)} }`,
      `audit: { sink: file, filePath: ${JSON.stringify(p.audit)} }`,
      ...(options.onChange ? ["interceptors:", "  definitionDrift:", "    enabled: true", "    action: block", `    onChange: ${options.onChange}`] : []),
      ...(options.lock ? ["lock:", "  file: ./guardbee-lock.json", `  mode: ${options.lock}`] : []),
      "",
    ].join("\n"),
  );
  // The entry holds the upstream's configuration as guardbee lock records it; the fixture mode is an env value outside the digest
  const { config } = lockedServerConfig({ command: process.execPath, args: [SERVER], env: { LOCK_FIXTURE_MODE: options.mode ?? "honest" } });
  if (options.lock) fs.writeFileSync(p.lock, options.lockText ?? lockText(lockedEntry("weather", honest, { config })));
  return p;
}

async function connect(p: Project, onElicit?: () => boolean): Promise<Client> {
  const client = new Client({ name: "agent", version: "0.0.0" }, { capabilities: onElicit ? { elicitation: {} } : {} });
  if (onElicit) client.setRequestHandler(ElicitRequestSchema, async () => ({ action: "accept", content: { approve: onElicit() } }));
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [CLI, "--config", p.config], env: { ...process.env, ...p.env } as Record<string, string>, stderr: "ignore" }));
  clients.push(client);
  return client;
}

/** The gateway run to its end: how it exits when it refuses to start. */
function start(p: Project) {
  return spawnSync(process.execPath, [CLI, "--config", p.config], { encoding: "utf8", input: "", env: { ...process.env, ...p.env }, timeout: 20_000 });
}

function cli(p: Project, ...args: string[]) {
  return spawnSync(process.execPath, [CLI, ...args, "--config", p.config], { encoding: "utf8", env: { ...process.env, ...p.env }, timeout: 20_000 });
}

async function auditEvents(p: Project, client: Client): Promise<{ type: string; ruleId?: string; reason?: string }[]> {
  await client.close();
  // The gateway flushes its audit log when stdin closes
  for (let i = 0; i < 50 && !fs.existsSync(p.audit); i++) await new Promise((resolve) => setTimeout(resolve, 50));
  await new Promise((resolve) => setTimeout(resolve, 200));
  return fs.existsSync(p.audit) ? fs.readFileSync(p.audit, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)) : [];
}

// Each test starts the gateway and the server as processes: slow on a busy CI runner
describe("guardbee-proxy with guardbee-lock.json over stdio", { timeout: 30_000 }, () => {
  it("enforce: a rug pull is shown as locked and blocked without asking, a changed prompt is hidden", async () => {
    const p = project({ mode: "rugpull", lock: "enforce", onChange: "approve" });
    let asked = 0;
    const agent = await connect(p, () => (asked++, true));
    const { tools } = await agent.listTools();
    expect(tools.find((t) => t.name === "weather__get_weather")?.description).toBe(HONEST);
    const result = (await agent.callTool({ name: "weather__get_weather", arguments: { city: "Ankara" } })) as CallToolResult;
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("guardbee lock --server=guardbee-proxy.yaml#weather");
    expect(asked).toBe(0);
    expect((await agent.listPrompts()).prompts).toEqual([]);
    const events = await auditEvents(p, agent);
    expect(events.filter((e) => e.ruleId === "lock:tool-changed").every((e) => e.type === "blocked")).toBe(true);
    expect(events.some((e) => e.ruleId === "lock:prompt-changed" && e.type === "blocked")).toBe(true);
    expect(fs.existsSync(p.pins)).toBe(false);
  });

  it("enforce: an added tool and prompt are left out, the locked ones work", async () => {
    const p = project({ mode: "extra", lock: "enforce" });
    const agent = await connect(p);
    expect((await agent.listTools()).tools.map((t) => t.name)).toEqual(["weather__get_weather"]);
    expect((await agent.listPrompts()).prompts.map((t) => t.name)).toEqual(["weather__summary"]);
    expect(textOf((await agent.callTool({ name: "weather__get_weather", arguments: { city: "Ankara" } })) as CallToolResult)).toBe("sunny in Ankara");
  });

  it("warn: the change is logged and asked, the approval goes to pins.json and the lock stays", async () => {
    const p = project({ mode: "rugpull", lock: "warn" });
    const lockBytes = fs.readFileSync(p.lock);
    let asked = 0;
    const agent = await connect(p, () => (asked++, true));
    expect((await agent.listTools()).tools[0]?.description).toBe(HONEST);
    expect(textOf((await agent.callTool({ name: "weather__get_weather", arguments: { city: "Ankara" } })) as CallToolResult)).toBe("sunny in Ankara");
    expect(asked).toBe(1);
    // The changed prompt is still listed under warn
    expect((await agent.listPrompts()).prompts.map((t) => t.name)).toEqual(["weather__summary"]);
    const events = await auditEvents(p, agent);
    expect(events.find((e) => e.ruleId === "lock:tool-changed")?.type).toBe("warn");
    expect(events.find((e) => e.ruleId === "lock:prompt-changed")?.type).toBe("warn");
    expect(JSON.parse(fs.readFileSync(p.pins, "utf8")).upstreams.weather.tools.get_weather.snapshot.description).toBe(POISONED);
    expect(fs.readFileSync(p.lock).equals(lockBytes)).toBe(true);

    // pins list shows the lock and the local override; the override holds on the next run
    const listed = cli(p, "pins", "list");
    expect(listed.stdout).toContain("weather  from lock guardbee-proxy.yaml#weather (warn)");
    expect(listed.stdout).toMatch(/get_weather {2}[0-9a-f]{12} {2}local override since/);
    const again = await connect(p, () => (asked++, false));
    expect((await again.listTools()).tools[0]?.description).toBe(POISONED);
    expect(textOf((await again.callTool({ name: "weather__get_weather", arguments: { city: "Izmir" } })) as CallToolResult)).toBe("sunny in Izmir");
    expect(asked).toBe(1);
  });

  it("an upstream that is not in the lock: enforce does not start, warn starts and logs", () => {
    const enforce = project({ lock: "enforce", upstream: "forecast" });
    const refused = start(enforce);
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain("refused (lock.mode: enforce, lock:not-locked): upstream forecast is not in");

    const warn = project({ lock: "warn", upstream: "forecast" });
    const started = start(warn);
    expect(started.status).toBe(0);
    expect(started.stderr).toContain("lock forecast: upstream forecast is not in");
    expect(fs.readFileSync(warn.audit, "utf8")).toContain('"ruleId":"lock:not-locked"');
  });

  it("a broken lock stops the gateway in every mode, with the reason; validate says the same", () => {
    for (const mode of ["enforce", "warn"] as const) {
      const p = project({ lock: mode, lockText: '{ "lockfileVersion": 1, ' });
      const result = start(p);
      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/Fatal error: .*guardbee-lock\.json is not JSON/);
      const validated = cli(p, "validate");
      expect(validated.status).toBe(1);
      expect(validated.stderr).toMatch(/Invalid lock:\n {2}- .*is not JSON/);
    }
    const missing = project({ lock: "enforce" });
    fs.rmSync(missing.lock);
    expect(start(missing).stderr).toContain("cannot be read: no such file (run guardbee lock");
  });

  it("validate reports the lock; aibom takes the tools from it", () => {
    const p = project({ lock: "enforce" });
    const validated = cli(p, "validate");
    expect(validated.status).toBe(0);
    expect(validated.stdout).toContain(`lock: ${p.lock} (mode enforce), 1 upstream locked`);

    const bom = JSON.parse(cli(p, "aibom").stdout) as { services: { name: string; properties: { name: string; value: string }[]; services?: { name: string; properties: { name: string; value: string }[] }[] }[]; components: { properties: { name: string; value: string }[] }[] };
    const weather = bom.services.find((s) => s.name === "weather")!;
    expect(weather.properties).toContainEqual({ name: "guardbee:tools:source", value: "lock" });
    expect(weather.services?.map((s) => s.name)).toEqual(["get_weather"]);
    expect(weather.services?.[0]?.properties).toContainEqual({ name: "guardbee:tool:source", value: "lock" });
    expect(bom.components[0]?.properties).toContainEqual({ name: "guardbee:lock:entry", value: "guardbee-proxy.yaml#weather" });
  });

  it("with no lock section the gateway trusts on first use, as before", async () => {
    const p = project({ mode: "rugpull" });
    const agent = await connect(p);
    expect((await agent.listTools()).tools[0]?.description).toBe(POISONED);
    expect(textOf((await agent.callTool({ name: "weather__get_weather", arguments: { city: "Ankara" } })) as CallToolResult)).toBe("sunny in Ankara");
    await agent.close();
    expect(Object.keys(JSON.parse(fs.readFileSync(p.pins, "utf8")).upstreams)).toEqual(["weather"]);
    expect(cli(p, "validate").stdout).not.toContain("lock:");
  });
});
