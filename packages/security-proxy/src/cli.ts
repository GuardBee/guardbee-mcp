#!/usr/bin/env node
import fs from "fs";
import os from "os";
import path from "path";
import { verifyAuditFiles } from "./audit/logger.js";
import { loadGatewayConfig } from "./gateway/config.js";
import { CLIENTS, clientConfigPath, defaultSandboxRuntime, runInit, runUndo, type ClientName, type InitGrades } from "./init.js";
import { provenanceChecker, startGateway } from "./proxy.js";
import { ProvenanceCache, checkUpstreamProvenance, defaultProvenanceCache, provenanceSarif } from "./gateway/provenance.js";
import { buildAibom } from "./report/aibom.js";
import { sandboxContext, sandboxIssues, type SandboxRuntime } from "./gateway/sandbox.js";
import { isHttpUpstream } from "./types.js";
import { PinStore, defaultPinFile } from "./gateway/pin-store.js";
import { loadLockBaseline, type LockBaseline } from "./gateway/lock-baseline.js";
import { connectUpstream } from "./gateway/upstream.js";
import { buildReport, signReport, verifyReport } from "./report/report.js";
import { COMPLIANCE_FRAMEWORK_IDS, isMcpGrade, loadMcpIndex, type ComplianceFrameworkId, type McpGrade } from "@guardbee/guard-core";
import { extractSigned, renderHtml, renderMarkdown, type Lang } from "./report/render.js";

function flag(args: string[], name: string): string | undefined {
  const at = args.indexOf(name);
  return at === -1 ? undefined : args[at + 1];
}

function verifyAudit(args: string[]): void {
  const continued = args.includes("--continued");
  const files = args.filter((arg) => arg !== "--continued");
  if (files.length === 0) throw new Error("Usage: guardbee-proxy verify-audit [--continued] <audit.jsonl>... (rotated files first, oldest to newest)");
  const result = verifyAuditFiles(files.map((file) => ({ name: file, text: fs.readFileSync(file, "utf8") })), { continued });
  if (result.ok) {
    const from = result.startsAfter ? `, continuing a chain whose earlier files are gone (first prevHash ${result.startsAfter}): compare it with the SIEM or archive copy` : "";
    process.stdout.write(`OK: ${result.events} events in ${files.length} file(s), hash chain intact${from}\n`);
    return;
  }
  process.stdout.write(`BROKEN at ${result.file}:${result.line}: ${result.reason}\n`);
  process.exit(1);
}

async function init(args: string[]): Promise<void> {
  const client = flag(args, "--client") as ClientName | undefined;
  const file = flag(args, "--file");
  if ((!client && !file) || (client && !CLIENTS.includes(client))) {
    throw new Error(
      `Usage: guardbee-proxy init (--client ${CLIENTS.join("|")} | --file <mcp.json>) [--out <guardbee-proxy.yaml>] [--sandbox [runtime]] [--grades] [--min-grade <A-F>] [--dry-run] [--force]\n       guardbee-proxy init --undo (--client <app> | --file <mcp.json>) [--dry-run]`
    );
  }
  if (args.includes("--undo")) return undo(client, file, args.includes("--dry-run"));
  const minGradeArg = flag(args, "--min-grade")?.toUpperCase();
  if (minGradeArg !== undefined && !isMcpGrade(minGradeArg)) throw new Error(`--min-grade takes A, B, C, D or F (got ${minGradeArg})`);
  let grades: InitGrades | undefined;
  if (args.includes("--grades") || minGradeArg) {
    const indexUrl = flag(args, "--index-url");
    const loaded = await loadMcpIndex({ ...(indexUrl ? { url: indexUrl } : {}), offline: args.includes("--offline") });
    if (!loaded) throw new Error(args.includes("--offline") ? "no cached MCP Index (run once without --offline)" : "could not download the GuardBee MCP Index");
    grades = { index: loaded.index, ...(minGradeArg ? { minGrade: minGradeArg as McpGrade } : {}) };
  }
  const dryRun = args.includes("--dry-run");
  let sandbox: SandboxRuntime | undefined;
  if (args.includes("--sandbox")) {
    const named = flag(args, "--sandbox");
    const runtimes: SandboxRuntime[] = ["docker", "podman", "bwrap", "sandbox-exec"];
    if (named && !named.startsWith("--") && !runtimes.includes(named as SandboxRuntime)) throw new Error(`--sandbox takes ${runtimes.join(" | ")} (or nothing: ${defaultSandboxRuntime()} here)`);
    sandbox = named && !named.startsWith("--") ? (named as SandboxRuntime) : defaultSandboxRuntime();
  }
  const result = runInit({
    ...(sandbox ? { sandbox } : {}),
    ...(grades ? { grades } : {}),
    clientConfigPath: file ?? clientConfigPath(client!),
    ...(client ? { client } : {}),
    yamlPath: flag(args, "--out") ?? path.join(os.homedir(), ".guardbee", "guardbee-proxy.yaml"),
    dryRun,
    force: args.includes("--force"),
  });

  const out = process.stdout;
  for (const [key, name] of Object.entries(result.migrated)) out.write(`  moved   ${key} → upstream "${name}"\n`);
  for (const { name, reason } of result.kept) out.write(`  kept    ${name} (${reason})\n`);
  for (const { name, reason } of result.blocked) out.write(`  blocked ${name} (${reason})\n`);
  if (grades) {
    out.write("\nMCP Index grades (https://guardbee.github.io/guardbee-mcp/):\n");
    for (const { name, grade, note } of result.graded) out.write(`  ${(grade ?? "–").padEnd(2)} ${name}: ${note}\n`);
  }
  if (dryRun) {
    out.write(`\n--- guardbee-proxy.yaml ---\n${result.yaml}\n--- client config ---\n${result.clientConfig}`);
    return;
  }
  out.write(`\nWrote the proxy config and pointed the client at it. Backup: ${result.backupPath}\n`);
  if (result.blocked.length) out.write(`The blocked servers are only in the backup now; add them back by hand if you decide to run them.\n`);
  if (client === "claude-code" && !file) {
    out.write("Claude Code rewrites ~/.claude.json while it runs: quit it before init, or check the file afterwards.\n");
  }
  out.write(`Restart the client to load the proxy. To go back: guardbee-proxy init --undo ${file ? `--file ${file}` : `--client ${client}`}\n`);
}

function undo(client: ClientName | undefined, file: string | undefined, dryRun: boolean): void {
  const result = runUndo({ clientConfigPath: file ?? clientConfigPath(client!), dryRun });
  const out = process.stdout;
  for (const name of result.restored) out.write(`  restored ${name}\n`);
  if (dryRun) {
    // The config itself is not printed: the servers that come back carry their tokens
    out.write(`\nNothing was changed. Without --dry-run, these servers come back from ${result.backupPath} and the proxy entry is removed.\n`);
    return;
  }
  out.write(`\nThe client starts its servers directly again, without GuardBee. The backup is kept as ${result.backupPath}\n`);
  out.write("The proxy config and its log were left in place; both may hold tokens or personal data, so delete them if you no longer need them.\nRestart the client.\n");
}

function parseDate(value: string, name: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error(`${name}: not a date (${value}); use e.g. 2026-10-01 or 2026-10-01T00:00:00Z`);
  return date;
}

/** guardbee-proxy report <audit.jsonl> [--days 30 | --from … --to …] [--format md|html|json] [--lang en|tr] [--key ed25519.pem] [--out file] */
function report(args: string[]): void {
  const file = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
  if (!file) {
    throw new Error("Usage: guardbee-proxy report <audit.jsonl> [--days 30 | --from 2026-10-01 --to 2026-11-01] [--format md|html|json] [--lang en|tr] [--framework eu-ai-act|iso42001|soc2|nist-ai-rmf|gdpr|kvkk] [--key ed25519.pem] [--out report.html]");
  }
  const to = flag(args, "--to") ? parseDate(flag(args, "--to")!, "--to") : new Date();
  const from = flag(args, "--from") ? parseDate(flag(args, "--from")!, "--from") : new Date(to.getTime() - Number(flag(args, "--days") ?? 30) * 86_400_000);
  const format = flag(args, "--format") ?? (flag(args, "--out")?.endsWith(".html") ? "html" : flag(args, "--out")?.endsWith(".json") ? "json" : "md");
  const lang = (flag(args, "--lang") ?? "en") as Lang;
  if (!["md", "html", "json"].includes(format)) throw new Error("--format is md, html or json");
  if (!["en", "tr"].includes(lang)) throw new Error("--lang is en or tr");
  const keyFile = flag(args, "--key");
  const framework = flag(args, "--framework") as ComplianceFrameworkId | undefined;
  if (framework && !COMPLIANCE_FRAMEWORK_IDS.includes(framework)) throw new Error(`--framework is ${COMPLIANCE_FRAMEWORK_IDS.join(", ")}`);
  const signed = signReport(buildReport(fs.readFileSync(file, "utf8"), { from, to, file: path.basename(file), ...(framework ? { framework } : {}) }), keyFile ? fs.readFileSync(keyFile, "utf8") : undefined);
  const output = format === "json" ? JSON.stringify(signed, null, 2) + "\n" : format === "html" ? renderHtml(signed, lang) : renderMarkdown(signed, lang);
  const out = flag(args, "--out");
  if (out) {
    fs.writeFileSync(out, output);
    process.stdout.write(`Wrote ${out} (SHA-256 ${signed.signature.sha256}${signed.signature.value ? ", Ed25519-signed" : ", not signed"})\n`);
  } else {
    process.stdout.write(output);
  }
  if (!signed.report.source.chain.ok) process.stderr.write(`[guardbee-proxy] warning: the audit log's hash chain is ${signed.report.source.chain.detail}\n`);
}

function verifyReportCommand(args: string[]): void {
  const file = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
  if (!file) throw new Error("Usage: guardbee-proxy verify-report <report.json|.html|.md> [--pubkey ed25519.pub.pem]");
  const pub = flag(args, "--pubkey");
  const check = verifyReport(extractSigned(fs.readFileSync(file, "utf8")), pub ? fs.readFileSync(pub, "utf8") : undefined);
  if (check.ok) {
    process.stdout.write(check.signed ? `OK: signature valid${pub ? " (trusted key)" : " (embedded key)"}, report unchanged\n` : "OK: report unchanged (not signed)\n");
    return;
  }
  process.stdout.write(`FAILED: ${check.reason}\n`);
  process.exit(1);
}

function version(): string {
  try {
    return (JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")) as { version: string }).version;
  } catch {
    return "unknown";
  }
}

const PINS_USAGE = `Usage:
  guardbee-proxy pins list [--config <file>]
  guardbee-proxy pins approve <upstream> [tool] [--config <file>]   Trust the server's current definitions
  guardbee-proxy pins reset [upstream] [tool] [--config <file>]     Forget pins (trusted again on first use)
  guardbee-proxy pins import <baseline.json> --upstream <name>      Seed from an mcp-rug-pull-detector baseline`;

/** The pins file the gateway would use with this config. */
function pinStore(): PinStore {
  let file: string | undefined;
  try {
    file = loadGatewayConfig().pins?.file;
  } catch {
    // No config: the default file
  }
  return new PinStore(file ?? defaultPinFile());
}

/** The lock the gateway would hold its upstreams to; undefined with no config, no lock or lock.mode off. Throws when the lock cannot be read. */
function configuredLock(): { lock: LockBaseline; upstreams: string[] } | undefined {
  let config: ReturnType<typeof loadGatewayConfig>;
  try {
    config = loadGatewayConfig();
  } catch {
    return undefined;
  }
  const lock = loadLockBaseline(config);
  return lock ? { lock, upstreams: Object.keys(config.upstreams) } : undefined;
}

/** `pins list`: the locked definitions first, marked `from lock`, then what pins.json holds. */
function listPins(): void {
  const store = pinStore();
  const locked = configuredLock();
  const lockedNames = new Set<string>();
  for (const name of locked?.upstreams ?? []) {
    const entry = locked!.lock.entry(name);
    const tools = locked!.lock.lockedTools(name);
    if (!entry || !tools) continue;
    lockedNames.add(name);
    const info = tools.serverInfo ? ` (${tools.serverInfo.name} ${tools.serverInfo.version})` : "";
    process.stdout.write(`${name}${info}  from lock ${entry.id} (${locked!.lock.mode})\n`);
    for (const [tool, pin] of Object.entries(tools.tools)) process.stdout.write(`  ${tool}  ${pin.hash.slice(0, 12)}  from lock\n`);
    // Under warn a local approval also counts; under enforce it is ignored
    const local = locked!.lock.mode === "warn" ? Object.entries(store.upstreams()[name]?.tools ?? {}).filter(([tool, pin]) => tools.tools[tool]?.hash !== pin.hash) : [];
    for (const [tool, pin] of local) process.stdout.write(`  ${tool}  ${pin.hash.slice(0, 12)}  local override since ${pin.firstSeen}\n`);
  }
  const upstreams = Object.entries(store.upstreams()).filter(([name]) => !lockedNames.has(name));
  if (upstreams.length === 0 && lockedNames.size === 0) process.stdout.write(`No pins in ${store.file}\n`);
  for (const [name, entry] of upstreams) {
    process.stdout.write(`${name}${entry.serverInfo ? ` (${entry.serverInfo.name} ${entry.serverInfo.version})` : ""}\n`);
    for (const [tool, pin] of Object.entries(entry.tools)) process.stdout.write(`  ${tool}  ${pin.hash.slice(0, 12)}  since ${pin.firstSeen}\n`);
  }
}

async function pins(args: string[]): Promise<void> {
  const positional = args.filter((arg, i) => !arg.startsWith("--") && !args[i - 1]?.startsWith("--"));
  const [action, first, second] = positional;
  if (action === "list") return listPins();
  if (action === "approve" && first) {
    const config = loadGatewayConfig();
    const server = config.upstreams[first];
    if (!server) throw new Error(`No upstream "${first}" in the config (${Object.keys(config.upstreams).join(", ") || "none"})`);
    const upstream = await connectUpstream(first, server);
    try {
      const listed = (await upstream.listTools()).filter((tool) => !second || tool.name === second);
      if (second && listed.length === 0) throw new Error(`"${first}" has no tool "${second}"`);
      const store = new PinStore(config.pins?.file ?? defaultPinFile());
      store.approve(first, listed);
      process.stdout.write(`Pinned ${listed.length} tool definition(s) of ${first} in ${store.file}\n`);
    } finally {
      await upstream.close();
    }
    return;
  }
  if (action === "reset") {
    const store = pinStore();
    const count = store.reset(first, second);
    process.stdout.write(`Removed ${count} pin entr${count === 1 ? "y" : "ies"} from ${store.file}\n`);
    return;
  }
  if (action === "import" && first) {
    const upstream = flag(args, "--upstream");
    if (!upstream) throw new Error("pins import needs --upstream <name>: the baseline does not know the proxy's name for the server");
    const store = pinStore();
    const count = store.importBaseline(upstream, JSON.parse(fs.readFileSync(first, "utf8")));
    process.stdout.write(`Imported ${count} tool definition(s) for ${upstream} into ${store.file}\n`);
    return;
  }
  throw new Error(PINS_USAGE);
}

const HELP = `guardbee-proxy: MCP security gateway

Usage:
  guardbee-proxy [--config <guardbee-proxy.yaml>]   Run the gateway (stdio, or HTTP when listen is set)
  guardbee-proxy -- <command> [args...]            Single-server mode: wrap one stdio MCP server
  guardbee-proxy init (--client ${CLIENTS.join("|")} | --file <mcp.json>) [--out <file>] [--sandbox [runtime]] [--grades] [--min-grade <A-F>] [--dry-run] [--force]
  guardbee-proxy init --undo (--client <app> | --file <mcp.json>) [--dry-run]
                                                   Move a client's MCP servers behind the gateway (--sandbox: run stdio servers sandboxed;
                                                   --grades: show GuardBee MCP Index grades; --min-grade: leave out servers graded below it)
  guardbee-proxy validate [--config <file>]        Check a config without starting anything
  guardbee-proxy verify-audit [--continued] <audit.jsonl>...
                                                   Check an audit log's hash chain, across rotated files
  guardbee-proxy provenance [--config <file>] [--format sarif]
                                                   Check the build provenance of the packages and images stdio upstreams run
  guardbee-proxy pins list | approve <upstream> [tool] | reset [upstream] [tool] | import <baseline.json> --upstream <name>
                                                   Tool definitions pinned across restarts; list also shows the lock's
  guardbee-proxy aibom [--config <file>] [--out aibom.cdx.json]
                                                   CycloneDX 1.6 AI bill of materials: servers, pinned tools, LLM routes
  guardbee-proxy report <audit.jsonl> [--days 30 | --from <date> --to <date>] [--format md|html|json]
                 [--lang en|tr] [--framework eu-ai-act|iso42001|soc2|nist-ai-rmf|gdpr|kvkk] [--key ed25519.pem] [--out <file>]
                                                   Signed OWASP / MITRE ATLAS report from an audit log
  guardbee-proxy verify-report <report> [--pubkey ed25519.pub.pem]
                                                   Check a report's signature
  guardbee-proxy --help | --version

Config: --config, else GUARDBEE_PROXY_CONFIG, else ./guardbee-proxy.yaml (.yml); with none, the -- form or PROXY_COMMAND.
Docs and examples: https://github.com/GuardBee/guardbee-mcp/tree/main/packages/security-proxy#readme
`;

/**
 * What the gateway would decide for each stdio upstream, without starting any.
 * Exit code 1 when one would be refused. `--format sarif` writes SARIF 2.1.0
 * (one result per unverified upstream) for code scanning.
 */
async function provenance(args: string[]): Promise<void> {
  const config = loadGatewayConfig();
  const options = provenanceChecker(config);
  const sarif = flag(args, "--format") === "sarif";
  const entries: { upstream: string; result: NonNullable<Awaited<ReturnType<typeof checkUpstreamProvenance>>["result"]> }[] = [];
  let refused = 0;
  for (const [name, server] of Object.entries(config.upstreams)) {
    if (isHttpUpstream(server)) continue;
    const mode = server.provenance ?? config.provenance.mode;
    // Report even where the check is off, so the answer is known before turning it on
    const checked = await checkUpstreamProvenance(server, mode === "off" ? "warn" : mode, options);
    if (!checked.result) {
      if (!sarif) process.stdout.write(`${name}: no registry package (${server.command})\n`);
      continue;
    }
    entries.push({ upstream: name, result: checked.result });
    const verdict = mode === "off" ? "check off" : checked.action === "block" ? "REFUSED" : checked.action === "warn" ? "warn" : "ok";
    if (mode !== "off" && checked.action === "block") refused++;
    if (sarif) continue;
    process.stdout.write(`${name}: ${checked.result.status} [${verdict}] ${checked.result.artifact}\n  ${checked.result.reason}\n`);
    if (checked.server.args !== server.args && checked.server.args) process.stdout.write(`  runs as: ${checked.server.command} ${checked.server.args.join(" ")}\n`);
  }
  if (sarif) {
    const configUri = flag(args, "--config") ?? process.env["GUARDBEE_PROXY_CONFIG"] ?? "guardbee-proxy.yaml";
    process.stdout.write(`${JSON.stringify(provenanceSarif(entries, version(), configUri), null, 2)}\n`);
  }
  if (refused > 0) process.exitCode = 1;
}

/** CycloneDX 1.6 AIBOM of the configured gateway: servers, pinned or locked tools, LLM routes. Reads the pin, lock and provenance files; makes no request. */
function aibom(args: string[]): void {
  const config = loadGatewayConfig();
  const pins = fs.existsSync(config.pins?.file ?? defaultPinFile()) ? new PinStore(config.pins?.file ?? defaultPinFile()).upstreams() : {};
  const cacheFile = config.provenance.cacheFile ?? defaultProvenanceCache();
  const cache = fs.existsSync(cacheFile) ? new ProvenanceCache(cacheFile) : undefined;
  const lock = loadLockBaseline(config);
  const bom = buildAibom(config, { version: version(), pins, ...(lock ? { lock } : {}), ...(cache ? { provenance: (artifact: string) => cache.get(artifact) } : {}) });
  const output = `${JSON.stringify(bom, null, 2)}\n`;
  const out = flag(args, "--out");
  if (!out) {
    process.stdout.write(output);
    return;
  }
  fs.writeFileSync(out, output);
  const count = (key: string) => (bom[key] as unknown[]).length;
  process.stdout.write(`Wrote ${out}: CycloneDX 1.6, ${count("components")} component(s), ${count("services")} server(s)\n`);
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (command === "--help" || command === "-h" || command === "help") {
    process.stdout.write(HELP);
    return;
  }
  if (command === "--version" || command === "-v") {
    process.stdout.write(`${version()}\n`);
    return;
  }
  if (command === "verify-audit") return verifyAudit(rest);
  if (command === "pins") return pins(rest);
  if (command === "aibom") return aibom(rest);
  if (command === "provenance") return provenance(rest);
  if (command === "init") return void (await init(rest));
  if (command === "report") return report(rest);
  if (command === "verify-report") return verifyReportCommand(rest);
  if (command === "validate") {
    const config = loadGatewayConfig();
    // Sandboxes depend on this host (runtime installed, paths present): report what would stop one from starting
    const problems = Object.entries(config.upstreams).flatMap(([name, server]) =>
      isHttpUpstream(server) || !server.sandbox ? [] : sandboxIssues(server, server.sandbox, sandboxContext(name)).map((issue) => `upstreams.${name}.sandbox: ${issue}`),
    );
    if (problems.length > 0) {
      process.stderr.write(`Invalid sandbox config:\n${problems.map((p) => `  - ${p}`).join("\n")}\n`);
      process.exitCode = 1;
      return;
    }
    // The lock must read and match every upstream to at most one entry, or the gateway would not start
    let lock: LockBaseline | undefined;
    try {
      lock = loadLockBaseline(config);
    } catch (err) {
      process.stderr.write(`Invalid lock:\n  - ${err instanceof Error ? err.message : String(err)}\n`);
      process.exitCode = 1;
      return;
    }
    process.stdout.write(`OK: ${Object.keys(config.upstreams).length} upstream(s), ${config.rules.length} rule(s), taint.mode=${config.taint.mode}\n`);
    if (lock) {
      const unlocked = lock.unlocked();
      const locked = Object.keys(config.upstreams).length - unlocked.length;
      process.stdout.write(`lock: ${lock.settings.file} (mode ${lock.mode}), ${locked} ${locked === 1 ? "upstream" : "upstreams"} locked\n`);
      for (const name of unlocked) process.stdout.write(`  ${name}: not in the lock${lock.mode === "enforce" ? ", it would not start" : ""}\n`);
    }
    return;
  }
  await startGateway(loadGatewayConfig());
}

main().catch((err) => {
  process.stderr.write(
    `[guardbee-proxy] Fatal error: ${err instanceof Error ? err.message : String(err)}\n`
  );
  process.exit(1);
});
