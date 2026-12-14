#!/usr/bin/env node
import { startServer } from "./server.js";
import { inspectHost, checkHsts, formatInspectReport } from "./inspector.js";
import type { TlsInspectResult, Finding } from "./inspector.js";
import { buildSarif } from "./sarif.js";
import { loadConfig } from "./config.js";
import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

// CLI commands write stdout/stderr synchronously: on a pipe they are async, and
// process.exit() would cut JSON/SARIF output off at 64 KB (`scan --format=sarif | tee …`).
// The MCP server (no command, or `serve`) keeps async stdio.
if (process.argv[2] && process.argv[2] !== "serve") {
  for (const stream of [process.stdout, process.stderr]) (stream as unknown as { _handle?: { setBlocking?: (on: boolean) => void } })._handle?.setBlocking?.(true);
}

const __dirname = dirname(fileURLToPath(import.meta.url));
function getVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(resolve(__dirname, "../package.json"), "utf8")) as { version: string };
    return pkg.version;
  } catch { return "0.0.0"; }
}

// ── Severity helpers ───────────────────────────────────────────────────────────

const SEVERITY_RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

function meetsThreshold(sev: string, threshold: string): boolean {
  return (SEVERITY_RANK[sev] ?? 4) <= (SEVERITY_RANK[threshold] ?? 1);
}

function hasFailingFindings(results: TlsInspectResult[], failOn: string): boolean {
  return results.some((r) =>
    r.findings.some((f: Finding) => f.code !== "OK" && meetsThreshold(f.severity, failOn))
  );
}

// ── Arg parsing ────────────────────────────────────────────────────────────────

function parseArgs(args: string[]): { positionals: string[]; failOn: string; format: string; port: number; probes: boolean } {
  const positionals: string[] = [];
  let failOn = "high";
  let format = "text";
  let port = 443;
  let probes = true;

  for (const arg of args) {
    if (arg.startsWith("--fail-on=")) failOn = arg.split("=")[1] ?? "high";
    else if (arg.startsWith("--format=")) format = arg.split("=")[1] ?? "text";
    else if (arg.startsWith("--port=")) port = parseInt(arg.split("=")[1] ?? "443", 10);
    else if (arg === "--no-probes") probes = false;
    else if (!arg.startsWith("--")) positionals.push(arg);
  }

  return { positionals, failOn, format, port, probes };
}

function parseHostPort(arg: string, defaultPort: number): { host: string; port: number } {
  const colonIdx = arg.lastIndexOf(":");
  if (colonIdx > 0) {
    const port = parseInt(arg.slice(colonIdx + 1), 10);
    if (!isNaN(port)) return { host: arg.slice(0, colonIdx), port };
  }
  return { host: arg, port: defaultPort };
}

// ── CLI commands ───────────────────────────────────────────────────────────────

async function runInspect(rawArgs: string[]): Promise<void> {
  const parsed = parseArgs(rawArgs);
  const cfg = loadConfig(process.cwd(), {
    ...(parsed.failOn !== "high" ? { failOn: parsed.failOn } : {}),
    ...(parsed.port !== 443 ? { port: parsed.port } : {}),
  });
  const hosts = parsed.positionals.length > 0 ? parsed.positionals : cfg.hosts;
  const { failOn, format, port } = { failOn: cfg.failOn, format: parsed.format, port: cfg.port };

  if (hosts.length === 0) {
    console.error("Usage: guardbee-ssl-inspector inspect <domain[:port]>... [--fail-on=high] [--format=text|json]");
    console.error("       Or set hosts in guardbee.yml under ssl-inspector.hosts");
    process.exit(2);
  }

  const results: TlsInspectResult[] = [];
  for (const arg of hosts) {
    const { host, port: p } = parseHostPort(arg, port);
    const result = await inspectHost(host, p, 10_000, { probes: parsed.probes, allowPrivate: true });
    const hsts = await checkHsts(host, p, { allowPrivate: true });
    result.supportsHsts = hsts.enabled;
    result.hstsMaxAge = hsts.maxAge;
    result.hstsIncludesSubdomains = hsts.includesSubdomains;
    if (hsts.enabled && hsts.maxAge !== undefined && hsts.maxAge < 15_552_000) {
      result.findings.push({ severity: "low", code: "HSTS_SHORT_MAX_AGE", message: `HSTS max-age too short: ${hsts.maxAge}s (recommended: ≥15552000)` });
    } else if (!hsts.enabled) {
      result.findings.push({ severity: "medium", code: "NO_HSTS", message: "HSTS header not found" });
    }
    results.push(result);
  }

  if (format === "json") {
    console.log(JSON.stringify(results, null, 2));
  } else if (format === "sarif") {
    console.log(JSON.stringify(buildSarif(getVersion(), results), null, 2));
  } else {
    console.log(formatInspectReport(results));
  }

  process.exit(hasFailingFindings(results, failOn) ? 1 : 0);
}

async function runExpiry(rawArgs: string[]): Promise<void> {
  const parsed = parseArgs(rawArgs);
  const cfg = loadConfig(process.cwd(), {
    ...(parsed.port !== 443 ? { port: parsed.port } : {}),
  });
  const hosts = parsed.positionals.length > 0 ? parsed.positionals : cfg.hosts;
  const { format, port } = { format: parsed.format, port: cfg.port };

  if (hosts.length === 0) {
    console.error("Usage: guardbee-ssl-inspector expiry <domain[:port]>...");
    console.error("       Or set hosts in guardbee.yml under ssl-inspector.hosts");
    process.exit(2);
  }

  const entries: Array<{ host: string; port: number; daysUntilExpiry?: number; error?: string }> = [];
  for (const arg of hosts) {
    const { host, port: p } = parseHostPort(arg, port);
    const result = await inspectHost(host, p, 10_000, { probes: false, caa: false, allowPrivate: true });
    entries.push({ host, port: p, daysUntilExpiry: result.cert?.daysUntilExpiry, error: result.error });
  }

  if (format === "json") {
    console.log(JSON.stringify(entries, null, 2));
  } else {
    for (const e of entries) {
      if (e.error) {
        console.log(`🚨 ${e.host}:${e.port} — error: ${e.error}`);
      } else if (e.daysUntilExpiry === undefined) {
        console.log(`❓ ${e.host}:${e.port} — no certificate`);
      } else if (e.daysUntilExpiry < 0) {
        console.log(`🚨 ${e.host}:${e.port} — EXPIRED (${Math.abs(e.daysUntilExpiry)} days ago)`);
      } else if (e.daysUntilExpiry < 30) {
        console.log(`⚠️  ${e.host}:${e.port} — expires in ${e.daysUntilExpiry} days`);
      } else {
        console.log(`✅ ${e.host}:${e.port} — expires in ${e.daysUntilExpiry} days`);
      }
    }
  }

  const hasExpired = entries.some((e) => e.daysUntilExpiry !== undefined && e.daysUntilExpiry < 0);
  process.exit(hasExpired ? 1 : 0);
}

function printHelp(): void {
  console.log(`@guardbee/mcp-ssl-inspector

Usage (MCP server):
  guardbee-ssl-inspector [serve]

Usage (CLI):
  guardbee-ssl-inspector inspect <domain[:port]>...   Full TLS inspection
  guardbee-ssl-inspector expiry <domain[:port]>...    Check certificate expiry dates

Options:
  --fail-on=<level>   Exit 1 if findings at this severity or above (default: high)
                      Levels: critical | high | medium | low
  --port=<n>          Default port when not specified in domain (default: 443)
  --no-probes         Skip the extra handshakes (TLS 1.0/1.1, RSA key exchange, weak DH, weak ciphers)
  --format=<fmt>      Output format: text (default) | json

Exit codes:
  0  No issues at or above --fail-on threshold
  1  Issues found at or above threshold (or expired cert for expiry command)
  2  Error / bad arguments

Examples:
  guardbee-ssl-inspector inspect example.com api.example.com
  guardbee-ssl-inspector inspect example.com:8443 --fail-on=critical
  guardbee-ssl-inspector expiry example.com --format=json
`);
}

// ── Entry point ────────────────────────────────────────────────────────────────

const [, , firstArg, ...rest] = process.argv;

if (!firstArg || firstArg === "serve") {
  startServer().catch((err) => {
    console.error("Fatal error:", err);
    process.exit(1);
  });
} else if (firstArg === "--help" || firstArg === "-h") {
  printHelp();
  process.exit(0);
} else if (firstArg === "inspect") {
  runInspect(rest).catch((err) => {
    console.error("Error:", (err as Error).message);
    process.exit(2);
  });
} else if (firstArg === "expiry") {
  runExpiry(rest).catch((err) => {
    console.error("Error:", (err as Error).message);
    process.exit(2);
  });
} else {
  console.error(`Unknown command: ${firstArg}`);
  console.error("Run with --help for usage.");
  process.exit(2);
}
