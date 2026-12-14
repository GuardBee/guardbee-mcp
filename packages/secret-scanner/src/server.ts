import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { instrumentServer } from "@guardbee/mcp-telemetry";
import { z } from "zod";
import { scanText, scanFile, scanDirectory } from "./scanner.js";
import { applyBaseline, readBaseline } from "./baseline.js";
import { scanGit } from "./git.js";
import { scanAgentHistory } from "./agent-history.js";
import { SECRET_PATTERNS } from "./patterns.js";

/** A baseline is the .json file the CLI wrote; the tools open no other path for it. */
function readServerBaseline(path: string): Set<string> {
  if (!/\.json$/i.test(path)) throw new Error(`${path}: a baseline is the .json file written by \`guardbee-secret-scanner scan --write-baseline=<file>.json\``);
  return readBaseline(path);
}

function formatFindings(
  result: Pick<ReturnType<typeof scanDirectory>, "findings" | "totalFindings" | "scannedFiles" | "durationMs">,
  scope = "files",
  suppressed = 0,
) {
  const known = suppressed > 0 ? ` (${suppressed} known finding(s) hidden by the baseline)` : "";
  if (result.totalFindings === 0) {
    return `✅ No secrets found. Scanned ${result.scannedFiles} ${scope} in ${result.durationMs}ms.${known}`;
  }

  const bySeverity = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of result.findings) bySeverity[f.severity]++;

  const lines: string[] = [
    `⚠️  Found ${result.totalFindings} potential secret(s) in ${result.scannedFiles} ${scope} (${result.durationMs}ms)${known}`,
    `   Critical: ${bySeverity.critical}  High: ${bySeverity.high}  Medium: ${bySeverity.medium}  Low: ${bySeverity.low}`,
    "",
  ];

  for (const f of result.findings) {
    const loc = f.file ? `${f.file}:${f.line}:${f.column}` : `line ${f.line}:${f.column}`;
    lines.push(`[${f.severity.toUpperCase()}] ${f.patternName}`);
    lines.push(`  Location : ${loc}`);
    if (f.commit) lines.push(`  Commit   : ${f.commit.slice(0, 12)} ${f.date ?? ""} ${f.author ?? ""}`.trimEnd());
    lines.push(`  Match    : ${f.match}`);
    lines.push(`  Context  : ${f.context}`);
    lines.push("");
  }

  return lines.join("\n");
}

export async function startServer() {
  serveStdio(() => {
    const server = new McpServer({
      name: "guardbee-secret-scanner",
      version: "0.1.0",
    });
    instrumentServer(server, "secret-scanner");
    registerTools(server);
    return server;
  });
}

/** This package's MCP tools on `server`; @guardbee/security-suite serves several packages' tools from one process this way. */
export function registerTools(server: McpServer): void {
  server.registerTool(
    "scan_text",
    {
      description: "Scan a text string or code snippet for exposed secrets and API keys",
      inputSchema: z.object({
        content: z.string().describe("The text content to scan"),
        label: z.string().optional().describe("Optional label shown in findings (e.g. filename)"),
        entropy: z.boolean().optional().describe("Also flag random-looking values assigned to secret-like names (default true)"),
      }),
    },
    async ({ content, label, entropy }) => {
      const findings = scanText(content, label, label, { entropy });

      if (findings.length === 0) {
        return {
          content: [{ type: "text", text: "✅ No secrets found in the provided text." }],
        };
      }

      const bySeverity = { critical: 0, high: 0, medium: 0, low: 0 };
      for (const f of findings) bySeverity[f.severity]++;

      const lines = [
        `⚠️  Found ${findings.length} potential secret(s)`,
        `   Critical: ${bySeverity.critical}  High: ${bySeverity.high}  Medium: ${bySeverity.medium}  Low: ${bySeverity.low}`,
        "",
      ];
      for (const f of findings) {
        const loc = label ? `${label}:${f.line}:${f.column}` : `line ${f.line}:${f.column}`;
        lines.push(`[${f.severity.toUpperCase()}] ${f.patternName}`);
        lines.push(`  Location : ${loc}`);
        lines.push(`  Match    : ${f.match}`);
        lines.push(`  Context  : ${f.context}`);
        lines.push("");
      }

      return { content: [{ type: "text", text: lines.join("\n") }] };
    }
  );

  server.registerTool(
    "scan_file",
    {
      description: "Scan a single file for exposed secrets and API keys",
      inputSchema: z.object({
        path: z.string().describe("Absolute or relative path to the file to scan"),
        entropy: z.boolean().optional().describe("Also flag random-looking values assigned to secret-like names (default true)"),
      }),
    },
    async ({ path: filePath, entropy }) => {
      const { findings, skipped } = scanFile(filePath, filePath, { entropy });

      if (skipped) {
        return {
          content: [{ type: "text", text: `⏭️  File skipped (binary, too large, or unreadable): ${filePath}` }],
        };
      }

      if (findings.length === 0) {
        return {
          content: [{ type: "text", text: `✅ No secrets found in ${filePath}` }],
        };
      }

      const result = {
        scannedFiles: 1,
        skippedFiles: 0,
        totalFindings: findings.length,
        findings,
        durationMs: 0,
      };

      return { content: [{ type: "text", text: formatFindings(result) }] };
    }
  );

  server.registerTool(
    "scan_directory",
    {
      description: "Recursively scan a directory for exposed secrets and API keys. Automatically skips node_modules, .git, dist, and binary files.",
      inputSchema: z.object({
        path: z.string().describe("Absolute or relative path to the directory to scan"),
        maxFiles: z.number().int().positive().optional().describe("Maximum number of files to scan (default: 5000)"),
        include: z
          .array(z.string())
          .optional()
          .describe("Only scan files whose path contains one of these strings (e.g. [\".env\", \".ts\"])"),
        exclude: z
          .array(z.string())
          .optional()
          .describe("Skip files/dirs whose path contains one of these strings"),
        baseline: z.string().optional().describe("Path to a .json baseline written by `guardbee-secret-scanner scan --write-baseline`: only findings not in it are reported"),
        entropy: z.boolean().optional().describe("Also flag random-looking values assigned to secret-like names (default true)"),
      }),
    },
    async ({ path: dirPath, maxFiles, include, exclude, baseline, entropy }) => {
      const result = scanDirectory(dirPath, { maxFiles, include, exclude, entropy });
      const applied = baseline ? applyBaseline(result.findings, readServerBaseline(baseline)) : { findings: result.findings, suppressed: 0 };
      const shown = { ...result, findings: applied.findings, totalFindings: applied.findings.length };
      return { content: [{ type: "text", text: formatFindings(shown, "files", applied.suppressed) }] };
    }
  );

  server.registerTool(
    "scan_git",
    {
      description: "Scan a git repository for secrets in what git says was added: the staged changes (before a commit) or every commit's added lines (history). History finds secrets that were deleted from the files but are still in the repository.",
      inputSchema: z.object({
        path: z.string().describe("A directory inside the git repository"),
        mode: z.enum(["staged", "history"]).describe("staged: lines added in the index; history: lines added by each commit"),
        range: z.string().optional().describe("History only: a revision range such as main..HEAD (default: all refs)"),
        maxCommits: z.number().int().positive().optional().describe("History only: stop after this many commits"),
        baseline: z.string().optional().describe("Path to a .json baseline written by `guardbee-secret-scanner scan --write-baseline`: only findings not in it are reported"),
        entropy: z.boolean().optional().describe("Also flag random-looking values assigned to secret-like names (default true)"),
      }),
    },
    async ({ path: repoPath, mode, range, maxCommits, baseline, entropy }) => {
      const result = await scanGit({ cwd: repoPath, mode, entropy, ...(range ? { range } : {}), ...(maxCommits ? { maxCommits } : {}) });
      const applied = baseline ? applyBaseline(result.findings, readServerBaseline(baseline)) : { findings: result.findings, suppressed: 0 };
      const shown = {
        findings: applied.findings,
        totalFindings: applied.findings.length,
        scannedFiles: mode === "history" ? result.scannedCommits : result.scannedHunks,
        durationMs: result.durationMs,
      };
      return { content: [{ type: "text", text: formatFindings(shown, mode === "history" ? "commits" : "staged hunks", applied.suppressed) }] };
    }
  );

  server.registerTool(
    "scan_agent_history",
    {
      description: "Scan the transcripts coding agents keep on this machine (Claude Code, Codex, Gemini CLI, Continue) for secrets that were pasted into a chat or printed by a command. Such a secret was already sent to the model provider and should be rotated. Each secret is reported once with how often it appears.",
      inputSchema: z.object({
        entropy: z.boolean().optional().describe("Also flag random-looking values assigned to secret-like names (default false here: transcripts hold a lot of code)"),
      }),
    },
    async ({ entropy }) => {
      const result = scanAgentHistory({ entropy: entropy ?? false });
      if (result.sources.length === 0) {
        return { content: [{ type: "text", text: "No agent history found (Claude Code, Codex, Gemini CLI, Continue)." }] };
      }
      const header = result.sources.map((source) => `${source.agent}: ${source.path} (${source.files} file(s))`).join("\n");
      const body = formatFindings(result, "agent history files");
      const repeats = result.findings.filter((f) => f.occurrences > 1).map((f) => `  ${f.patternName} (${f.match}) appears ${f.occurrences} times`);
      const advice = result.totalFindings > 0 ? "\nThese were already sent to the model provider: rotate them, then delete the transcripts." : "";
      return { content: [{ type: "text", text: [header, "", body, ...repeats, advice].join("\n") }] };
    }
  );

  server.registerTool(
    "list_patterns",
    {
      description: "List all secret patterns that the scanner can detect",
    },
    async () => {
      const lines = ["Supported secret patterns:\n"];
      const bySeverity = new Map<string, typeof SECRET_PATTERNS>();
      for (const p of SECRET_PATTERNS) {
        const list = bySeverity.get(p.severity) ?? [];
        list.push(p);
        bySeverity.set(p.severity, list);
      }
      for (const sev of ["critical", "high", "medium", "low"]) {
        const patterns = bySeverity.get(sev) ?? [];
        if (patterns.length === 0) continue;
        lines.push(`[${sev.toUpperCase()}]`);
        for (const p of patterns) lines.push(`  • ${p.name} (${p.id})`);
        lines.push("");
      }
      return { content: [{ type: "text", text: lines.join("\n") }] };
    }
  );
}
