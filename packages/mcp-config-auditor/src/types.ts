export type Severity = "critical" | "high" | "medium" | "low";

export interface ConfigFinding {
  patternId: string;
  patternName: string;
  category: string;
  severity: Severity;
  /** OWASP MCP Top 10 identifier, for example MCP04:2025. */
  owasp: string;
  recommendation: string;
  server?: string;
  file?: string;
  line: number;
  column: number;
  match: string;
}

export interface ParsedServer {
  name: string;
  command?: string;
  args: string[];
  env: Record<string, string>;
  url?: string;
  headers: Record<string, string>;
  autoApprove: unknown;
  /** `"disabled": true`: listed, but the client does not start it. */
  disabled?: boolean;
  /**
   * Every field of the entry the fields above do not hold as written, such
   * as `cwd`, `envFile` or `headersHelper`, secrets included. The lock's
   * configuration digest covers them.
   */
  extra?: Record<string, unknown>;
  /** `gatewayConfigDigest` of the gateway settings of a guardbee-proxy YAML upstream. */
  gatewayDigest?: string;
}

export interface InventoryTool {
  name: string;
  description?: string;
}

export interface InventoryServer {
  name: string;
  tools: InventoryTool[];
}
