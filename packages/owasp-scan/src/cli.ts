#!/usr/bin/env node
import { startServer } from "./server.js";
import { scanPath, scanLive, scanCatalogFile } from "./orchestrator.js";
import { scanInstalled } from "./installed.js";
import { buildSarif } from "./sarif.js";
import type { ConnectionTarget, OwaspReport } from "./types.js";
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
    return (JSON.parse(readFileSync(resolve(__dirname, "../package.json"), "utf8")) as { version: string }).version;
  } catch {
    return "0.0.0";
  }
}

function printHelp(): void {
  console.log(`@guardbee/mcp-owasp-scan

Usage (MCP server):
  guardbee-owasp-scan [serve]

Usage (CLI):
  guardbee-owasp-scan scan <path>              Static OWASP MCP Top 10 path scan
  guardbee-owasp-scan live --url=<url>         Live tools/list + toxic-flow + poisoning
  guardbee-owasp-scan live --stdio=<cmd> [--arg=...]
  guardbee-owasp-scan catalog <tools.json>     Audit a tools/list JSON dump
  guardbee-owasp-scan installed                Find the MCP servers configured on this machine
                                               (Claude, Cursor, VS Code, Codex, Gemini CLI, …),
                                               connect and audit their tools: poisoning, toxic
                                               flows within and across servers, tool shadowing,
                                               Shadow MCP and tool changes since the last run

Options:
  --format=text|json|sarif
  --fail-on=any|critical|high|medium|none
  --max-files=<n>
  --discover-shadow              Also run MCP09 host discover
  --allowlist=<path>             Allowlist for Shadow MCP discover
  --with-supply-chain            Also run MCP04 (OSV + slopsquat; needs network)
  --with-content                 Also run MCP06 (prompt injection on content)
  --run-stdio                    installed: also start local (stdio) servers to read their
                                 tools. This runs their code with the env from your config
  --timeout=<ms>                 installed/live: per-server timeout (default 15000)
  --pin-dir=<dir>                installed: where tool pins are kept (default ~/.guardbee/tool-pins)
  --no-pin                       installed: do not read or write tool pins
`);
}

function parseArgs(args: string[]) {
  const positionals: string[] = [];
  const stdioArgs: string[] = [];
  let format = "text";
  let failOn = "any";
  let maxFiles = 5000;
  let url: string | undefined;
  let stdio: string | undefined;
  let discoverShadow = false;
  let allowlist: string | undefined;
  let withSupplyChain = false;
  let withContent = false;
  let runStdio = false;
  let timeoutMs = 15000;
  let pinDir: string | false | undefined;

  for (const arg of args) {
    if (arg.startsWith("--format=")) format = arg.split("=")[1] ?? "text";
    else if (arg.startsWith("--fail-on=")) failOn = arg.split("=")[1] ?? "any";
    else if (arg.startsWith("--max-files=")) maxFiles = parseInt(arg.split("=")[1] ?? "5000", 10);
    else if (arg.startsWith("--url=")) url = arg.slice("--url=".length);
    else if (arg.startsWith("--stdio=")) stdio = arg.slice("--stdio=".length);
    else if (arg.startsWith("--arg=")) stdioArgs.push(arg.slice("--arg=".length));
    else if (arg === "--discover-shadow") discoverShadow = true;
    else if (arg.startsWith("--allowlist=")) allowlist = arg.slice("--allowlist=".length);
    else if (arg === "--with-supply-chain") withSupplyChain = true;
    else if (arg === "--with-content") withContent = true;
    else if (arg === "--run-stdio") runStdio = true;
    else if (arg.startsWith("--timeout=")) timeoutMs = parseInt(arg.slice("--timeout=".length), 10) || 15000;
    else if (arg.startsWith("--pin-dir=")) pinDir = arg.slice("--pin-dir=".length);
    else if (arg === "--no-pin") pinDir = false;
    else if (!arg.startsWith("--")) positionals.push(arg);
  }
  return { positionals, format, failOn, maxFiles, url, stdio, stdioArgs, discoverShadow, allowlist, withSupplyChain, withContent, runStdio, timeoutMs, pinDir };
}

function shouldFail(findings: { severity: string }[], failOn: string): boolean {
  if (failOn === "none") return false;
  if (failOn === "any") return findings.length > 0;
  const RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
  const threshold = RANK[failOn] ?? 1;
  return findings.some((f) => (RANK[f.severity] ?? 3) <= threshold);
}

function emit(report: OwaspReport, format: string, failOn: string, fallbackUri?: string): void {
  if (format === "json") {
    console.log(JSON.stringify(report, null, 2));
  } else if (format === "sarif") {
    console.log(JSON.stringify(buildSarif(getVersion(), report.findings, fallbackUri), null, 2));
  } else {
    console.log(`Grade ${report.grade} (${report.score}/100) — ${report.totalFindings} finding(s), ${report.durationMs}ms`);
    console.log(`  mode: ${report.mode}  label: ${report.label}`);
    if (report.scannedFiles !== undefined) console.log(`  scannedFiles: ${report.scannedFiles}`);
    if (report.coverage?.languages.length) {
      const langs = report.coverage.languages.map((l) => `${l.language} ${l.files} file(s)${l.analysis === "full" ? `, ${l.tools} tool(s)` : ", patterns only"}`);
      console.log(`  languages: ${langs.join("; ")}`);
    }
    if (report.toolCount !== undefined) console.log(`  tools: ${report.toolCount}`);
    if (report.notRun?.length) console.log(`  notRun: ${report.notRun.join(", ")}`);
    if (report.servers?.length) {
      console.log("");
      for (const s of report.servers) {
        const what = s.status === "scanned" ? `${s.toolCount ?? 0} tool(s)${s.drift ? `, ${s.drift} changed since pinned` : ""}` : s.reason ?? "";
        console.log(`  ${s.status === "scanned" ? "✓" : s.status === "error" ? "✗" : "–"} ${s.name} [${s.transport}] ${s.clients.join(", ")}: ${what}`);
      }
      const skipped = report.servers.filter((s) => s.status === "skipped" && s.transport === "stdio" && !/disabled/.test(s.reason ?? "")).length;
      if (skipped > 0) console.log(`  ${skipped} local server(s) were not started. Re-run with --run-stdio to audit their tools.`);
    }
    console.log("");
    for (const bucket of report.byOwasp) {
      if (bucket.findingCount === 0) continue;
      console.log(`${bucket.id} ${bucket.title}: ${bucket.findingCount}`);
      for (const f of bucket.findings.slice(0, 20)) {
        const loc = f.file ? `${f.file}:${f.line ?? 0}` : f.tools?.join(", ") ?? f.source;
        console.log(`  [${f.severity}] ${f.patternName} — ${loc}`);
      }
      if (bucket.findings.length > 20) console.log(`  … +${bucket.findings.length - 20} more`);
      console.log("");
    }
    if (report.totalFindings === 0) console.log("✅ No OWASP MCP Top 10 findings.");
  }
  process.exit(shouldFail(report.findings, failOn) ? 1 : 0);
}

async function main(): Promise<void> {
  const [, , firstArg, ...rest] = process.argv;

  if (!firstArg || firstArg === "serve") {
    await startServer();
    return;
  }
  if (firstArg === "--help" || firstArg === "-h") {
    printHelp();
    process.exit(0);
  }

  const opts = parseArgs(rest);

  if (firstArg === "scan") {
    const path = opts.positionals[0];
    if (!path) {
      console.error("Usage: guardbee-owasp-scan scan <path>");
      process.exit(2);
    }
    const report = await scanPath(path, {
      maxFiles: opts.maxFiles,
      discoverShadow: opts.discoverShadow,
      allowlistPath: opts.allowlist,
      withSupplyChain: opts.withSupplyChain,
      withContent: opts.withContent,
    });
    emit(report, opts.format, opts.failOn, path);
    return;
  }

  if (firstArg === "catalog") {
    const path = opts.positionals[0];
    if (!path) {
      console.error("Usage: guardbee-owasp-scan catalog <tools.json>");
      process.exit(2);
    }
    emit(scanCatalogFile(path), opts.format, opts.failOn, path);
    return;
  }

  if (firstArg === "installed") {
    const report = await scanInstalled({
      allowlistPath: opts.allowlist,
      runStdio: opts.runStdio,
      timeoutMs: opts.timeoutMs,
      pinDir: opts.pinDir,
    });
    emit(report, opts.format, opts.failOn);
    return;
  }

  if (firstArg === "live") {
    let target: ConnectionTarget;
    if (opts.url) target = { type: "http", url: opts.url, transport: "auto" };
    else if (opts.stdio) target = { type: "stdio", command: opts.stdio, args: opts.stdioArgs };
    else {
      console.error("Usage: guardbee-owasp-scan live --url=<url> | --stdio=<cmd> [--arg=...]");
      process.exit(2);
    }
    const report = await scanLive(target, opts.timeoutMs);
    emit(report, opts.format, opts.failOn);
    return;
  }

  console.error(`Unknown command: ${firstArg}`);
  printHelp();
  process.exit(2);
}

main().catch((err) => {
  console.error("Error:", err instanceof Error ? err.message : String(err));
  process.exit(2);
});
