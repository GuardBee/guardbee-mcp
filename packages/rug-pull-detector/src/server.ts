import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import { resolve } from "path";
import { allowedHttpTarget, allowedStdioTarget } from "./allowedServers.js";
import { baselineServer, checkServer, listBaselines } from "./core.js";
import type { ConnectionTarget } from "./types.js";
import type { CheckResult } from "./core.js";

const DEFAULT_BASE_DIR = resolve(process.cwd(), ".guardbee/tool-baselines");

const targetShape = {
  command: z.string().optional().describe("Command of a local (stdio) MCP server, exactly as in the MCP config file named in GUARDBEE_RUG_PULL_CONFIG. Any other command is refused."),
  args: z.array(z.string()).optional().describe("Arguments of the command, exactly as in that config file"),
  env: z.record(z.string(), z.string()).optional().describe("Not accepted: taken from the config file"),
  cwd: z.string().optional().describe("Not accepted: taken from the config file"),
  url: z.string().optional().describe("URL of a Streamable HTTP MCP server (alternative to command/args). An address on the local machine or a private network must be in the MCP config file named in GUARDBEE_RUG_PULL_CONFIG."),
  label: z.string().optional().describe("Stable identifier for this server, used to look up its baseline. Defaults to the command line or URL."),
};

function resolveTarget(args: { command?: string; args?: string[]; env?: Record<string, string>; cwd?: string; url?: string; label?: string }): { target: ConnectionTarget; label: string } {
  if (args.url) {
    return { target: allowedHttpTarget(args.url), label: args.label ?? args.url };
  }
  if (args.command) {
    const label = args.label ?? [args.command, ...(args.args ?? [])].join(" ");
    return { target: allowedStdioTarget({ command: args.command, args: args.args, env: args.env, cwd: args.cwd }), label };
  }
  throw new Error("Provide either `command` (stdio) or `url` (Streamable HTTP)");
}

function formatCheckResult(result: CheckResult): string {
  const lines: string[] = [];
  if (result.missingBaseline) {
    lines.push(`No baseline stored for this server. Call baseline_server first — autoBaseline is off, so nothing was captured.`);
  } else if (result.isNewBaseline) {
    lines.push(`📌 No prior baseline for this server — captured one now (${result.toolCount} tool(s)). Run check_server again after this server's next release/update to detect drift.`);
  } else if (result.findings.length === 0) {
    lines.push(`✅ No drift. ${result.toolCount} tool(s) match the stored baseline exactly.`);
  } else {
    const bySeverity = { critical: 0, medium: 0, low: 0 };
    for (const f of result.findings) bySeverity[f.severity]++;
    lines.push(`⚠️  ${result.findings.length} drift finding(s) — Critical: ${bySeverity.critical}  Medium: ${bySeverity.medium}  Low: ${bySeverity.low}`);
    lines.push("");
    for (const f of result.findings) {
      lines.push(`[${f.severity.toUpperCase()}] ${f.patternName}`);
      lines.push(`  Recommendation : ${f.recommendation}`);
      lines.push(`  Detail         :\n    ${f.detail.split("\n").join("\n    ")}`);
      lines.push("");
    }
  }

  if (result.catalogFindings.length > 0) {
    lines.push("");
    lines.push(`⚠️  ${result.catalogFindings.length} live catalog finding(s) on the current tools/list:`);
    for (const f of result.catalogFindings) {
      lines.push(`[${f.severity.toUpperCase()}] ${f.patternName} (${f.owasp})`);
      lines.push(`  Tool           : ${f.toolName} ${f.field}`);
      lines.push(`  Match          : ${f.match}`);
      lines.push(`  Recommendation : ${f.recommendation}`);
      lines.push("");
    }
  }
  return lines.join("\n");
}

export async function startServer() {
  serveStdio(() => {
    const server = new McpServer({ name: "guardbee-rug-pull-detector", version: "0.1.0" });
    registerTools(server);
    return server;
  });
}

/** This package's MCP tools on `server`; @guardbee/security-suite serves several packages' tools from one process this way. */
export function registerTools(server: McpServer): void {
  server.registerTool(
    "baseline_server",
    {
      description: "Connect to an MCP server (stdio command or Streamable HTTP URL), read its current tools/list response, and store it as the trusted baseline for future drift checks. Call this once, right after you've reviewed and approved a server's tools.",
      inputSchema: z.object(targetShape),
    },
    async (args) => {
      const { target, label } = resolveTarget(args);
      const result = await baselineServer(target, label, DEFAULT_BASE_DIR);
      return { content: [{ type: "text", text: `📌 Baseline captured for "${label}" — ${result.toolCount} tool(s) stored at ${result.baselinePath}` }] };
    }
  );

  server.registerTool(
    "check_server",
    {
      description: "Connect to an MCP server and compare its current tools/list response against the stored baseline. A tool whose description, schema, or annotations changed since baseline is a 'rug pull' — approved once, silently different now. If no baseline exists yet, one is captured automatically (set autoBaseline=false to require an explicit baseline_server call first).",
      inputSchema: z.object({ ...targetShape, autoBaseline: z.boolean().optional().describe("Automatically capture a baseline if none exists yet (default: true)") }),
    },
    async (args) => {
      const { target, label } = resolveTarget(args);
      const result = await checkServer(target, label, DEFAULT_BASE_DIR, { autoBaseline: args.autoBaseline });
      return { content: [{ type: "text", text: formatCheckResult(result) }] };
    }
  );

  server.registerTool(
    "list_baselines",
    {
      description: "List every server this scanner has a stored baseline for",
    },
    async () => {
      const baselines = listBaselines(DEFAULT_BASE_DIR);
      if (baselines.length === 0) {
        return { content: [{ type: "text", text: "No baselines stored yet. Call baseline_server first." }] };
      }
      const lines = baselines.map((b) => `• ${b.target} — ${Object.keys(b.tools).length} tool(s), captured ${b.capturedAt}`);
      return { content: [{ type: "text", text: lines.join("\n") }] };
    }
  );
}
