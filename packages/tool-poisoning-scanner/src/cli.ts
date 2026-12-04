#!/usr/bin/env node
import { startServer } from "./server.js";
import { scanFile, scanDirectory } from "./scanner.js";
import { Judge, judgeFromEnv, scanToolCatalog, type CatalogTool, type JudgeConfig } from "@guardbee/guard-core";
import { judgeFiles } from "./judge.js";
import type { Finding } from "./scanner.js";
import { buildSarif } from "./sarif.js";
import { loadConfig, configFilePath } from "./config.js";
import { statSync, readFileSync } from "fs";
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
  } catch {
    return "0.0.0";
  }
}

const SEV_ICON: Record<string, string> = { critical: "🔴", high: "🟠", medium: "🟡" };

function printText(findings: Finding[], scannedFiles: number, durationMs: number): void {
  if (findings.length === 0) {
    console.log(`✅ No tool-poisoning or confused-deputy findings in ${scannedFiles} file(s) (${durationMs}ms)`);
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

function parseArgs(args: string[]): { positionals: string[]; failOn: string; format: string; maxFiles: number; judge?: JudgeConfig } {
  const judgeUrl = args.find((a) => a.startsWith("--judge-url="))?.slice("--judge-url=".length);
  const judgeModel = args.find((a) => a.startsWith("--judge-model="))?.slice("--judge-model=".length);
  const fromEnv = args.includes("--judge") ? judgeFromEnv() : undefined;
  if (args.includes("--judge") && !fromEnv && !(judgeUrl && judgeModel)) {
    console.error("--judge needs GUARDBEE_JUDGE_URL and GUARDBEE_JUDGE_MODEL (or --judge-url= and --judge-model=)");
    process.exit(2);
  }
  const judge: JudgeConfig | undefined =
    judgeUrl && judgeModel
      ? { endpoint: judgeUrl, model: judgeModel, ...(args.includes("--judge-allow-remote") ? { allowRemote: true } : {}), ...(process.env["GUARDBEE_JUDGE_API_KEY"] ? { apiKey: process.env["GUARDBEE_JUDGE_API_KEY"] } : {}) }
      : fromEnv;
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
  return { positionals, failOn, format, maxFiles, ...(judge ? { judge } : {}) };
}

function shouldFail(findings: Finding[], failOn: string): boolean {
  if (failOn === "none") return false;
  if (failOn === "any") return findings.length > 0;
  const RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
  const threshold = RANK[failOn] ?? 1;
  return findings.some((f) => (RANK[f.severity] ?? 3) <= threshold);
}

/** A tools/list dump: `[...]`, `{ "tools": [...] }`, or a JSON-RPC response whose `result` holds them. */
export function parseToolsJson(raw: string): CatalogTool[] {
  const parsed = JSON.parse(raw) as unknown;
  const body = parsed && typeof parsed === "object" && "result" in parsed ? (parsed as { result: unknown }).result : parsed;
  if (Array.isArray(body)) return body as CatalogTool[];
  if (body && typeof body === "object" && Array.isArray((body as { tools?: unknown }).tools)) {
    return (body as { tools: CatalogTool[] }).tools;
  }
  throw new Error("Expected a tools array, { tools: [...] }, or a tools/list JSON-RPC response");
}

/** `audit <tools.json>`: the description checks on a tools/list dump, no source needed. */
async function runAudit(rawArgs: string[]): Promise<void> {
  const { positionals, failOn, format } = parseArgs(rawArgs);
  const target = positionals[0];
  if (!target) {
    console.error("Usage: guardbee-tool-poisoning-scanner audit <tools.json> [--fail-on=any] [--format=text|json|sarif]");
    process.exit(2);
  }
  let tools: CatalogTool[];
  try {
    tools = parseToolsJson(readFileSync(target, "utf8"));
  } catch (err) {
    console.error(`Cannot read ${target}: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(2);
  }
  const start = Date.now();
  const findings: Finding[] = scanToolCatalog(tools).map((f) => ({
    patternId: f.patternId,
    patternName: `${f.patternName} (tool "${f.toolName}", ${f.field})`,
    category: f.category,
    severity: f.severity,
    recommendation: f.recommendation,
    owasp: f.owasp,
    file: target,
    line: 1,
    column: 1,
    match: f.match,
    context: f.toolName,
  }));
  const durationMs = Date.now() - start;

  if (format === "json") {
    console.log(JSON.stringify({ findings, scannedTools: tools.length, durationMs }, null, 2));
  } else if (format === "sarif") {
    console.log(JSON.stringify(buildSarif(getVersion(), findings), null, 2));
  } else {
    printText(findings, 1, durationMs);
  }
  process.exit(shouldFail(findings, failOn) ? 1 : 0);
}

async function runCli(rawArgs: string[]): Promise<void> {
  const { positionals, failOn: cliFail, format, maxFiles: cliMax, judge: judgeConfig } = parseArgs(rawArgs);

  const target = positionals[0];
  if (!target) {
    console.error("Usage: guardbee-tool-poisoning-scanner scan <path> [--fail-on=any] [--format=text|json|sarif]");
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

  let paths: string[];
  if (stat.isDirectory()) {
    const result = scanDirectory(target, { maxFiles: cfg.maxFiles, exclude: cfg.exclude });
    findings = result.findings;
    scannedFiles = result.scannedFiles;
    durationMs = result.durationMs;
    paths = result.paths;
  } else {
    const start = Date.now();
    const result = scanFile(target);
    findings = result.findings;
    scannedFiles = result.skipped ? 0 : 1;
    durationMs = Date.now() - start;
    paths = result.skipped ? [] : [target];
  }

  if (judgeConfig) {
    let judge: Judge;
    try {
      judge = new Judge(judgeConfig);
    } catch (err) {
      console.error(err instanceof Error ? err.message : String(err));
      process.exit(2);
    }
    const start = Date.now();
    let failures = 0;
    findings = [...findings, ...(await judgeFiles(paths, judge, { onError: () => failures++ }))];
    durationMs += Date.now() - start;
    if (format === "text") process.stderr.write(`[guardbee] judge ${judgeConfig.model}: alignment checked${failures ? `, ${failures} tool(s) failed` : ""}\n`);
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

function printHelp(): void {
  console.log(`@guardbee/mcp-tool-poisoning-scanner

Usage (MCP server):
  guardbee-tool-poisoning-scanner [serve]

Usage (CLI):
  guardbee-tool-poisoning-scanner scan <path>   Scan MCP server source for tool poisoning / confused-deputy tools
  guardbee-tool-poisoning-scanner audit <tools.json>   Check a tools/list dump (descriptions and schemas)

Options:
  --fail-on=<level>   Exit 1 if issues at this severity or above are found
                      Levels: any (default) | critical | high | medium | none
  --format=<fmt>      Output format: text (default) | json | sarif
  --max-files=<n>     Max files to scan (default: 5000)
  --judge             Also ask an LLM judge whether each handler does what its description says
                      (GUARDBEE_JUDGE_URL + GUARDBEE_JUDGE_MODEL, e.g. http://127.0.0.1:11434/v1 and qwen2.5:7b)
  --judge-url=<url> --judge-model=<m>   The same, as flags; a non-local URL also needs --judge-allow-remote

Exit codes:
  0  No issues found (or none above --fail-on threshold)
  1  Issues found at or above threshold
  2  Error / bad arguments
`);
}

const [, , firstArg, ...rest] = process.argv;

if (!firstArg || firstArg === "serve") {
  startServer().catch((err) => {
    process.stderr.write(`[guardbee-tool-poisoning-scanner] Fatal error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
} else if (firstArg === "--help" || firstArg === "-h") {
  printHelp();
  process.exit(0);
} else if (firstArg === "scan") {
  runCli(rest).catch((err) => {
    console.error("Error:", (err as Error).message);
    process.exit(2);
  });
} else if (firstArg === "audit") {
  runAudit(rest).catch((err) => {
    console.error("Error:", (err as Error).message);
    process.exit(2);
  });
} else {
  console.error(`Unknown command: ${firstArg}`);
  console.error("Run with --help for usage.");
  process.exit(2);
}
