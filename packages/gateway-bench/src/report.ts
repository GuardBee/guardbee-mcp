import os from "node:os";
import type { RunResult } from "./bench.js";
import { WORKLOADS, type WorkloadName } from "./payloads.js";

export interface Environment {
  date: string;
  gateway: string;
  node: string;
  os: string;
  cpu: string;
  cores: number;
  memoryGiB: number;
  calls: number;
  warmup: number;
  config: string;
  vcpuSecondPrice: number;
}

export function environment(gateway: string, calls: number, warmup: number, config: string, vcpuSecondPrice: number): Environment {
  return {
    date: new Date().toISOString().slice(0, 10),
    gateway,
    node: process.version,
    os: `${os.type()} ${os.release()} ${os.arch()}`,
    cpu: os.cpus()[0]?.model.trim() ?? "unknown",
    cores: os.cpus().length,
    memoryGiB: Math.round(os.totalmem() / 2 ** 30),
    calls,
    warmup,
    config,
    vcpuSecondPrice,
  };
}

const ms = (x: number) => (x < 10 ? x.toFixed(2) : x.toFixed(1));
const signed = (x: number) => `${x >= 0 ? "+" : "−"}${ms(Math.abs(x))}`;
const label = (r: RunResult) => (r.path === "gateway-http" ? `gateway, Streamable HTTP, ${r.concurrency} session${r.concurrency > 1 ? "s" : ""}` : r.path === "gateway-stdio" ? "gateway, stdio" : "direct, stdio");

export function markdown(env: Environment, results: RunResult[]): string {
  const lines = [
    "# Gateway overhead benchmark",
    "",
    `${env.date}. \`@guardbee/mcp-security-proxy\` ${env.gateway}, Node ${env.node}, ${env.os}, ${env.cpu} (${env.cores} cores, ${env.memoryGiB} GiB). ${env.calls} measured calls per row after ${env.warmup} warm-up calls. Gateway config: ${env.config}. See [README](../README.md) for the method and the limitations.`,
    "",
  ];
  for (const workload of Object.keys(WORKLOADS) as WorkloadName[]) {
    const rows = results.filter((r) => r.workload === workload);
    if (!rows.length) continue;
    const direct = rows.find((r) => r.path === "direct");
    lines.push(`## \`${workload}\`: ${WORKLOADS[workload].what}`, "", "| Path | p50 ms | p95 ms | p99 ms | Added p50 / p95 / p99 ms | Calls/s | CPU ms/call | RSS MiB idle / peak | $ per 1M calls |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
    for (const r of rows) {
      const added = direct && r !== direct ? `${signed(r.latencyMs.p50 - direct.latencyMs.p50)} / ${signed(r.latencyMs.p95 - direct.latencyMs.p95)} / ${signed(r.latencyMs.p99 - direct.latencyMs.p99)}` : "–";
      const cost = r.path === "direct" ? "–" : `$${((r.cpuMsPerCall / 1000) * 1e6 * env.vcpuSecondPrice).toFixed(3)}`;
      lines.push(`| ${label(r)} | ${ms(r.latencyMs.p50)} | ${ms(r.latencyMs.p95)} | ${ms(r.latencyMs.p99)} | ${added} | ${r.callsPerSecond.toFixed(0)} | ${r.cpuMsPerCall.toFixed(2)} | ${r.rssMiB.idle.toFixed(0)} / ${r.rssMiB.peak.toFixed(0)} | ${cost} |`);
    }
    lines.push("");
  }
  lines.push(
    "Added latency is the gateway row's percentile minus the direct row's percentile, not a percentile of per-call differences. CPU and memory are the process the client talks to: the gateway (its MCP server is a separate process and not counted), or the server itself when direct. The cost is gateway CPU time only, at $" + env.vcpuSecondPrice + " per vCPU-second (Cloud Run instance-based billing, Tier 1 regions, list price); memory, requests and idle time are not in it.",
    "",
  );
  return lines.join("\n");
}
