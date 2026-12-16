import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { cpuMs, sampleRss, summarize, type LatencySummary } from "./measure.js";
import { WORKLOADS, type WorkloadName } from "./payloads.js";

const here = path.dirname(fileURLToPath(import.meta.url));
// The tsx loader by absolute URL: the gateway starts the server without a working directory of ours
export const UPSTREAM = { command: process.execPath, args: ["--import", import.meta.resolve("tsx"), path.join(here, "upstream.ts")] };
/** The gateway built in this monorepo; `--proxy <cli.js>` measures another install, e.g. a published version. */
export const DEFAULT_PROXY = path.join(here, "..", "..", "security-proxy", "dist", "cli.js");

export type Path = "direct" | "gateway-stdio" | "gateway-http";

export interface Options {
  proxy?: string;
  /** Extra YAML merged at the top level of the gateway config (an interceptors: block, a profile). */
  configExtra?: string;
  calls: number;
  warmup: number;
  /** Concurrent MCP sessions, for gateway-http. */
  concurrency?: number;
}

export interface RunResult {
  path: Path;
  workload: WorkloadName;
  concurrency: number;
  latencyMs: LatencySummary;
  callsPerSecond: number;
  /** CPU time of the process the client talks to (the gateway, or the server when direct), per call. */
  cpuMsPerCall: number;
  /** Resident memory of that process: after warm-up, and the peak while measuring. */
  rssMiB: { idle: number; peak: number };
  /** What the client got back for the last call, to check the path did its work. */
  sample: { isError: boolean; text: string };
}

export function proxyVersion(proxy = DEFAULT_PROXY): string {
  const pkg = path.join(path.dirname(proxy), "..", "package.json");
  return (JSON.parse(fs.readFileSync(pkg, "utf8")) as { version: string }).version;
}

function gatewayConfig(dir: string, http: { port: number } | undefined, extra = ""): string {
  const file = path.join(dir, "guardbee-proxy.yaml");
  const yaml = [
    "version: 1",
    http ? `listen: { transport: http, host: 127.0.0.1, port: ${http.port} }` : "",
    "upstreams:",
    "  bench:",
    `    command: ${JSON.stringify(UPSTREAM.command)}`,
    `    args: ${JSON.stringify(UPSTREAM.args)}`,
    "audit:",
    "  sink: file",
    `  filePath: ${JSON.stringify(path.join(dir, "audit.jsonl"))}`,
    extra,
  ]
    .filter(Boolean)
    .join("\n");
  fs.writeFileSync(file, yaml + "\n");
  return file;
}

/** A home of its own, so pins, caches and the audit log of a run never touch the user's. */
function sandboxEnv(dir: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined && !k.startsWith("GUARDBEE_")) env[k] = v;
  return { ...env, HOME: dir, USERPROFILE: dir, GUARDBEE_TELEMETRY: "0" };
}

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address() as net.AddressInfo;
      srv.close(() => resolve(port));
    });
  });

async function waitForHealth(port: number, child: ChildProcess, stderr: () => string): Promise<void> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`gateway exited (${child.exitCode}): ${stderr()}`);
    try {
      if ((await fetch(`http://127.0.0.1:${port}/healthz`)).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`gateway did not become healthy: ${stderr()}`);
}

const textOf = (r: CallToolResult) => r.content.map((c) => (c.type === "text" ? c.text : "")).join("");

interface Target {
  clients: Client[];
  pid: number;
  tool: (name: string) => string;
  close: () => Promise<void>;
}

async function open(kind: Path, dir: string, options: Options): Promise<Target> {
  const proxy = options.proxy ?? DEFAULT_PROXY;
  const env = sandboxEnv(dir);
  if (kind === "direct" || kind === "gateway-stdio") {
    const transport =
      kind === "direct"
        ? new StdioClientTransport({ ...UPSTREAM, env, stderr: process.env.GATEWAY_BENCH_DEBUG ? "inherit" : "ignore" })
        : new StdioClientTransport({ command: process.execPath, args: [proxy, "--config", gatewayConfig(dir, undefined, options.configExtra)], env, stderr: process.env.GATEWAY_BENCH_DEBUG ? "inherit" : "ignore" });
    const client = new Client({ name: "gateway-bench", version: "1.0.0" });
    await client.connect(transport);
    return { clients: [client], pid: transport.pid!, tool: (n) => (kind === "direct" ? n : `bench__${n}`), close: () => client.close() };
  }
  const port = await freePort();
  const child = spawn(process.execPath, [proxy, "--config", gatewayConfig(dir, { port }, options.configExtra)], { env, stdio: ["ignore", "ignore", "pipe"] });
  let err = "";
  child.stderr!.on("data", (d: Buffer) => (err = (err + d.toString()).slice(-4000)));
  await waitForHealth(port, child, () => err);
  const clients: Client[] = [];
  for (let i = 0; i < (options.concurrency ?? 1); i++) {
    const client = new Client({ name: `gateway-bench-${i}`, version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    clients.push(client);
  }
  return {
    clients,
    pid: child.pid!,
    tool: (n) => `bench__${n}`,
    close: async () => {
      await Promise.all(clients.map((c) => c.close().catch(() => undefined)));
      child.kill("SIGTERM");
      await new Promise((r) => (child.exitCode !== null ? r(undefined) : child.once("exit", r)));
    },
  };
}

/** One path, one workload: warm up, then `calls` calls spread over the sessions, each session sequential. */
export async function run(kind: Path, workload: WorkloadName, options: Options): Promise<RunResult> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gb-gateway-bench-"));
  const target = await open(kind, dir, options);
  const { tool, args } = WORKLOADS[workload];
  const name = target.tool(tool);
  try {
    let last: CallToolResult | undefined;
    const call = async (client: Client) => (last = (await client.callTool({ name, arguments: args })) as CallToolResult);
    for (let i = 0; i < options.warmup; i++) await call(target.clients[i % target.clients.length]!);
    const idle = sampleRss(target.pid).stop();
    const cpuBefore = cpuMs(target.pid);
    const rss = sampleRss(target.pid);
    const latencies: number[] = [];
    const perClient = Math.ceil(options.calls / target.clients.length);
    const started = performance.now();
    await Promise.all(
      target.clients.map(async (client) => {
        for (let i = 0; i < perClient; i++) {
          const t0 = performance.now();
          await call(client);
          latencies.push(performance.now() - t0);
        }
      }),
    );
    const elapsed = performance.now() - started;
    const peak = rss.stop();
    const cpu = cpuMs(target.pid) - cpuBefore;
    return {
      path: kind,
      workload,
      concurrency: target.clients.length,
      latencyMs: summarize(latencies),
      callsPerSecond: (latencies.length / elapsed) * 1000,
      cpuMsPerCall: cpu / latencies.length,
      rssMiB: { idle, peak },
      sample: { isError: Boolean(last?.isError), text: last ? textOf(last) : "" },
    };
  } finally {
    await target.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
