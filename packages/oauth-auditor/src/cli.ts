#!/usr/bin/env node
import { startServer } from "./server.js";
import { scanFile, scanDirectory } from "./scanner.js";
import type { Finding } from "./scanner.js";
import { buildSarif } from "./sarif.js";
import { loadConfig, configFilePath } from "./config.js";
import { statSync, readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { probeEndpoint } from "./probe.js";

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
  } catch {
    return "0.0.0";
  }
}

const SEV_ICON: Record<string, string> = { critical: "🔴", high: "🟠", medium: "🟡" };

function printText(findings: Finding[], scannedFiles: number, durationMs: number): void {
  if (findings.length === 0) {
    console.log(`✅ No OAuth/token-handling issues found in ${scannedFiles} file(s) (${durationMs}ms)`);
    return;
  }

  const counts: Record<string, number> = {};
  for (const f of findings) counts[f.severity] = (counts[f.severity] ?? 0) + 1;

  console.log(`⚠️  Found ${findings.length} finding(s) in ${scannedFiles} file(s) (${durationMs}ms)`);
  console.log(`   Critical: ${counts["critical"] ?? 0}  High: ${counts["high"] ?? 0}  Medium: ${counts["medium"] ?? 0}`);
  console.log("");

  for (const f of findings) {
    const icon = SEV_ICON[f.severity] ?? "⚪";
    console.log(`${icon} [${f.severity.toUpperCase()}] ${f.patternName} (${f.category})`);
    if (f.file) console.log(`   File           : ${f.file}:${f.line}:${f.column}`);
    console.log(`   Match          : ${f.match}`);
    console.log(`   Recommendation : ${f.recommendation}`);
    console.log("");
  }
}

function parseArgs(args: string[]): { positionals: string[]; failOn: string; format: string; maxFiles: number } {
  const positionals: string[] = [];
  let failOn = "any";
  let format = "text";
  let maxFiles = 5000;

  for (const arg of args) {
    if (arg.startsWith("--fail-on=")) failOn = arg.split("=")[1] ?? "any";
    else if (arg.startsWith("--format=")) format = arg.split("=")[1] ?? "text";
    else if (arg.startsWith("--max-files=")) maxFiles = parseInt(arg.split("=")[1] ?? "5000", 10);
    else if (!arg.startsWith("--")) positionals.push(arg);
  }
  return { positionals, failOn, format, maxFiles };
}

function shouldFail(findings: Finding[], failOn: string): boolean {
  if (failOn === "none") return false;
  if (failOn === "any") return findings.length > 0;
  const RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
  const threshold = RANK[failOn] ?? 1;
  return findings.some((f) => (RANK[f.severity] ?? 3) <= threshold);
}

async function runCli(rawArgs: string[]): Promise<void> {
  const { positionals, failOn: cliFail, format, maxFiles: cliMax } = parseArgs(rawArgs);

  const target = positionals[0];
  if (!target) {
    console.error("Usage: guardbee-oauth-auditor scan <path> [--fail-on=any] [--format=text|json|sarif]");
    process.exit(2);
  }

  const cfg = loadConfig(target, {
    ...(cliFail !== "any" ? { failOn: cliFail } : {}),
    ...(cliMax !== 5000 ? { maxFiles: cliMax } : {}),
  });
  const cfgPath = configFilePath(target);
  if (cfgPath && format === "text") process.stderr.write(`[guardbee] Using config: ${cfgPath}\n`);

  let stat;
  try {
    stat = statSync(target);
  } catch {
    console.error(`Path not found: ${target}`);
    process.exit(2);
  }

  let findings: Finding[];
  let scannedFiles: number;
  let durationMs: number;

  if (stat.isDirectory()) {
    const result = scanDirectory(target, { maxFiles: cfg.maxFiles, exclude: cfg.exclude });
    findings = result.findings;
    scannedFiles = result.scannedFiles;
    durationMs = result.durationMs;
  } else {
    const start = Date.now();
    const result = scanFile(target);
    findings = result.findings;
    scannedFiles = result.skipped ? 0 : 1;
    durationMs = Date.now() - start;
  }

  if (format === "json") {
    console.log(JSON.stringify({ findings, scannedFiles, durationMs }, null, 2));
  } else if (format === "sarif") {
    console.log(JSON.stringify(buildSarif(getVersion(), findings), null, 2));
  } else {
    printText(findings, scannedFiles, durationMs);
  }

  process.exit(shouldFail(findings, cfg.failOn) ? 1 : 0);
}

async function runProbe(rawArgs: string[]): Promise<void> {
  const { positionals, failOn, format } = parseArgs(rawArgs);
  const target = positionals[0];
  if (!target) {
    console.error("Usage: guardbee-oauth-auditor probe <http://127.0.0.1:port/mcp> [--allow-public] [--fail-on=any] [--format=text|json|sarif]");
    process.exit(2);
  }
  const start = Date.now();
  const findings = await probeEndpoint(target, { allowPublic: rawArgs.includes("--allow-public") });
  if (format === "json") console.log(JSON.stringify({ findings, target }, null, 2));
  else if (format === "sarif") console.log(JSON.stringify(buildSarif(getVersion(), findings), null, 2));
  else printText(findings, 1, Date.now() - start);
  process.exit(shouldFail(findings, failOn) ? 1 : 0);
}

function printHelp(): void {
  console.log(`@guardbee/mcp-oauth-auditor

Usage (MCP server):
  guardbee-oauth-auditor [serve]

Usage (CLI):
  guardbee-oauth-auditor scan <path>   Scan MCP server source for OAuth/token-handling anti-patterns
  guardbee-oauth-auditor probe <url>   Read-only check of a running HTTP MCP endpoint: answers without
                                       credentials? accepts a foreign Host / Origin (DNS rebinding)?
                                       Local and private addresses only, unless --allow-public

Options:
  --fail-on=<level>   Exit 1 if issues at this severity or above are found
                      Levels: any (default) | critical | high | medium | none
  --format=<fmt>      Output format: text (default) | json | sarif
  --max-files=<n>     Max files to scan (default: 5000)

Exit codes:
  0  No issues found (or none above --fail-on threshold)
  1  Issues found at or above threshold
  2  Error / bad arguments
`);
}

const [, , firstArg, ...rest] = process.argv;

if (!firstArg || firstArg === "serve") {
  startServer().catch((err) => {
    process.stderr.write(`[guardbee-oauth-auditor] Fatal error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
} else if (firstArg === "--help" || firstArg === "-h") {
  printHelp();
  process.exit(0);
} else if (firstArg === "probe") {
  runProbe(rest).catch((err) => {
    console.error("Error:", (err as Error).message);
    process.exit(2);
  });
} else if (firstArg === "scan") {
  runCli(rest).catch((err) => {
    console.error("Error:", (err as Error).message);
    process.exit(2);
  });
} else {
  console.error(`Unknown command: ${firstArg}`);
  console.error("Run with --help for usage.");
  process.exit(2);
}
