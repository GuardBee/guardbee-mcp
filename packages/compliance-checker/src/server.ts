import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import { clientFromEnv, GuardBeeApiError } from "./client.js";
import { REQUIREMENTS, SCENARIO_MAP, getRequirements, type Framework } from "./frameworks.js";
import {
  formatComplianceScan,
  formatFindings,
  formatGapAnalysis,
  formatActionPlan,
} from "./format.js";
import {
  analyzePrivacyPolicyText,
  findPrivacyPolicyUrl,
  detectCookieBanner,
  formatPolicyAnalysis,
} from "./policy-analyzer.js";
import { allowPrivateFromEnv, fetchErrorMessage, fetchPage } from "./fetch-page.js";

const FRAMEWORK_ENUM = ["KVKK", "GDPR", "CCPA"] as const;

export async function startServer() {
  serveStdio(() => {
    const server = new McpServer({
      name: "guardbee-compliance-checker",
      version: "0.1.0",
    });
    registerTools(server);
    return server;
  });
}

/** This package's MCP tools on `server`; @guardbee/security-suite serves several packages' tools from one process this way. */
export function registerTools(server: McpServer): void {
  // ── check_compliance ────────────────────────────────────────────────────────

  server.registerTool(
    "check_compliance",
    {
      description: "Run a full compliance scan for a URL against a regulatory framework (KVKK, GDPR, or CCPA) using the GuardBee scanner. Returns a gap analysis and action plan.",
      inputSchema: z.object({
        url: z.string().url().describe("Target URL to audit for compliance"),
        framework: z.enum(FRAMEWORK_ENUM).describe("Regulatory framework: KVKK, GDPR, or CCPA"),
        wait: z.boolean().optional().describe("Wait for scan to complete (default: true)"),
      }),
    },
    async ({ url, framework, wait = true }) => {
      try {
        const client = clientFromEnv();
        const scenario = SCENARIO_MAP[framework as Framework];
        const scan = await client.createScan({ url, scenario });

        if (!wait) {
          return {
            content: [{
              type: "text",
              text: [
                `✅ ${framework} compliance scan started`,
                `   Scan ID : ${scan.id}`,
                `   URL     : ${url}`,
                ``,
                `Call get_compliance_findings with scanId="${scan.id}" once the scan has finished.`,
              ].join("\n"),
            }],
          };
        }

        const completed = await client.waitForScan(scan.id);
        const findings = await client.listFindings({ scanId: scan.id, pageSize: 100 });
        const requirements = getRequirements([framework as Framework]);

        const parts = [
          formatComplianceScan(completed, framework as Framework),
          "",
          formatGapAnalysis(requirements, findings.data, framework as Framework),
          "",
          formatActionPlan(requirements, findings.data),
        ];

        return { content: [{ type: "text", text: parts.join("\n") }] };
      } catch (err) {
        return { content: [{ type: "text", text: formatError(err) }] };
      }
    }
  );

  // ── get_compliance_findings ─────────────────────────────────────────────────

  server.registerTool(
    "get_compliance_findings",
    {
      description: "Get compliance findings from a completed GuardBee scan, optionally filtered by severity",
      inputSchema: z.object({
        scanId: z.string().describe("Scan ID returned by check_compliance"),
        framework: z.enum(FRAMEWORK_ENUM).optional().describe("Framework label for the report header"),
        severity: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"]).optional().describe("Filter by severity"),
      }),
    },
    async ({ scanId, framework = "GDPR", severity }) => {
      try {
        const client = clientFromEnv();
        const findings = await client.listFindings({
          scanId,
          severity,
          pageSize: 100,
        });
        return { content: [{ type: "text", text: formatFindings(findings, framework as Framework) }] };
      } catch (err) {
        return { content: [{ type: "text", text: formatError(err) }] };
      }
    }
  );

  // ── analyze_privacy_policy ──────────────────────────────────────────────────

  server.registerTool(
    "analyze_privacy_policy",
    {
      description: "Fetch and analyze a privacy policy page for completeness against GDPR/KVKK requirements. Works without an API key.",
      inputSchema: z.object({
        url: z.string().url().describe("Direct URL to the privacy policy page (or homepage to auto-detect)"),
      }),
    },
    async ({ url }) => {
      try {
        // The address, and any link on the page, may point into the network this server runs in
        const allowPrivate = allowPrivateFromEnv();
        const res = await fetchPage(url, { allowPrivate });

        if (!res.ok) {
          return {
            content: [{
              type: "text",
              text: `Cannot fetch ${url}: HTTP ${res.status}`,
            }],
          };
        }

        const html = res.html;

        // Try to find privacy policy link if this is a homepage
        const detectedUrl = findPrivacyPolicyUrl(html, res.url);
        let policyText = html;
        let analysisUrl = url;
        let policyError: string | undefined;

        if (detectedUrl && detectedUrl !== url && detectedUrl !== res.url) {
          try {
            const policyRes = await fetchPage(detectedUrl, { allowPrivate });
            if (policyRes.ok) {
              policyText = policyRes.html;
              analysisUrl = detectedUrl;
            } else {
              policyError = `HTTP ${policyRes.status}`;
            }
          } catch (err) {
            // fall through to analyzing original page
            policyError = fetchErrorMessage(err);
          }
        }

        // Strip HTML tags for text analysis
        const text = policyText
          .replace(/<script[\s\S]*?<\/script>/gi, " ")
          .replace(/<style[\s\S]*?<\/style>/gi, " ")
          .replace(/<[^>]+>/g, " ")
          .replace(/&[a-z]+;/gi, " ")
          .replace(/\s+/g, " ")
          .trim();

        const analysis = analyzePrivacyPolicyText(analysisUrl, text);
        const cookieBanner = detectCookieBanner(html);

        const lines = [formatPolicyAnalysis(analysis)];

        lines.push("");
        lines.push("Cookie Consent Banner:");
        if (cookieBanner.detected) {
          lines.push(`  ✅ Detected (signals: ${cookieBanner.signals.join(", ")})`);
        } else {
          lines.push("  ❌ Not detected — cookie consent banner may be missing");
        }

        if (policyError) {
          lines.push(`\n(Found a privacy policy link, ${detectedUrl}, but could not read it: ${policyError}. The page you gave was scored instead.)`);
        } else if (analysisUrl !== url) {
          lines.push(`\n(Privacy policy auto-detected at: ${detectedUrl})`);
        }

        return { content: [{ type: "text", text: lines.join("\n") }] };
      } catch (err) {
        return {
          content: [{
            type: "text",
            text: `Error analyzing ${url}: ${fetchErrorMessage(err)}`,
          }],
        };
      }
    }
  );

  // ── list_requirements ───────────────────────────────────────────────────────

  server.registerTool(
    "list_requirements",
    {
      description: "List all compliance requirements for a framework with legal basis references",
      inputSchema: z.object({
        framework: z.enum(FRAMEWORK_ENUM).describe("Framework: KVKK, GDPR, or CCPA"),
        severity: z
          .enum(["critical", "high", "medium", "low"])
          .optional()
          .describe("Filter by severity"),
      }),
    },
    async ({ framework, severity }) => {
      let reqs = getRequirements([framework as Framework]);
      if (severity) reqs = reqs.filter((r) => r.severity === severity);

      const lines = [
        `${framework} Requirements (${reqs.length})`,
        "─".repeat(60),
      ];

      const byCategory = new Map<string, typeof reqs>();
      for (const req of reqs) {
        const list = byCategory.get(req.category) ?? [];
        list.push(req);
        byCategory.set(req.category, list);
      }

      for (const [cat, catReqs] of byCategory) {
        lines.push(`\n${cat}:`);
        for (const req of catReqs) {
          const icon = req.severity === "critical" ? "🔴" : req.severity === "high" ? "🟠" : req.severity === "medium" ? "🟡" : "🔵";
          lines.push(`  ${icon}  ${req.title}${req.legalBasis ? `  (${req.legalBasis})` : ""}`);
          lines.push(`       ${req.description}`);
        }
      }

      return { content: [{ type: "text", text: lines.join("\n") }] };
    }
  );

  // ── compare_frameworks ──────────────────────────────────────────────────────

  server.registerTool(
    "compare_frameworks",
    {
      description: "Compare KVKK, GDPR, and CCPA requirements side by side to understand overlaps and gaps",
    },
    async () => {
      const lines = [
        "Regulatory Framework Comparison",
        "─".repeat(70),
        "",
        "Topic".padEnd(32) + "KVKK".padEnd(12) + "GDPR".padEnd(12) + "CCPA",
        "─".repeat(70),
      ];

      const topics: Array<{ label: string; kvkk: string; gdpr: string; ccpa: string }> = [
        { label: "Privacy notice/policy", kvkk: "Required", gdpr: "Required", ccpa: "Required" },
        { label: "Cookie consent (prior)", kvkk: "Required", gdpr: "Required", ccpa: "Opt-out only" },
        { label: "Legal basis disclosure", kvkk: "Partial", gdpr: "Required", ccpa: "N/A" },
        { label: "Data subject rights", kvkk: "8 rights", gdpr: "8 rights", ccpa: "5 rights" },
        { label: "DPO appointment", kvkk: "Optional", gdpr: "Conditional", ccpa: "N/A" },
        { label: "Retention periods", kvkk: "Required", gdpr: "Required", ccpa: "Partial" },
        { label: "Cross-border transfers", kvkk: "Art. 9", gdpr: "Art. 44-49", ccpa: "N/A" },
        { label: "Breach notification (72h)", kvkk: "72h (Board)", gdpr: "72h (DPA)", ccpa: "N/A" },
        { label: "Do Not Sell link", kvkk: "N/A", gdpr: "N/A", ccpa: "Required" },
        { label: "GPC signal support", kvkk: "N/A", gdpr: "N/A", ccpa: "Required (CA)" },
        { label: "Consent for children", kvkk: "Under 18", gdpr: "Under 16", ccpa: "Under 16" },
        { label: "Registration/notification", kvkk: "VERBİS", gdpr: "No (post-2018)", ccpa: "AG filing" },
        { label: "Max fine", kvkk: "₺9.38M / art.", gdpr: "€20M / 4% revenue", ccpa: "$7,500/violation" },
      ];

      for (const t of topics) {
        lines.push(
          t.label.padEnd(32) + t.kvkk.padEnd(12) + t.gdpr.padEnd(12) + t.ccpa
        );
      }

      lines.push("", "─".repeat(70));
      lines.push("Use list_requirements to see detailed requirements per framework.");

      return { content: [{ type: "text", text: lines.join("\n") }] };
    }
  );
}

function formatError(err: unknown): string {
  if (err instanceof Error && err.message.includes("GUARDBEE_API_KEY")) {
    return [
      "❌ API key not configured.",
      "",
      "Set your GuardBee API key:",
      '  export GUARDBEE_API_KEY="gb_..."',
      "",
      "Get your API key from: https://app.guardbee.ai/developers",
      "",
      "Note: analyze_privacy_policy and list_requirements work without an API key.",
    ].join("\n");
  }
  if (err instanceof GuardBeeApiError) {
    return `❌ GuardBee API error (${err.status}): ${err.message}${err.code ? ` [${err.code}]` : ""}`;
  }
  return `❌ Error: ${err instanceof Error ? err.message : String(err)}`;
}
