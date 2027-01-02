import { getSeverity, getFixedVersion, isMalicious } from "./osv.js";
import type { AuditResult, OsvVuln } from "./osv.js";

// ── SARIF 2.1.0 types (minimal) ───────────────────────────────────────────────

interface SarifRule {
  id: string;
  name: string;
  shortDescription: { text: string };
  helpUri?: string;
  properties: { "problem.severity": string; tags: string[] };
}

interface SarifResult {
  ruleId: string;
  level: "error" | "warning" | "note";
  message: { text: string };
  locations?: Array<{
    physicalLocation: {
      artifactLocation: { uri: string; uriBaseId: string };
    };
  }>;
}

function severityToLevel(sev: string): "error" | "warning" | "note" {
  if (sev === "critical" || sev === "high") return "error";
  if (sev === "medium") return "warning";
  return "note";
}

function cveUrl(vuln: OsvVuln): string {
  const cve = (vuln.aliases ?? []).find((a) => a.startsWith("CVE-"));
  return cve
    ? `https://nvd.nist.gov/vuln/detail/${cve}`
    : `https://osv.dev/vulnerability/${vuln.id}`;
}

const DEFAULT_MANIFEST: Record<string, string> = {
  npm: "package.json",
  PyPI: "requirements.txt",
  "crates.io": "Cargo.lock",
  Go: "go.mod",
  RubyGems: "Gemfile.lock",
  Packagist: "composer.lock",
  Maven: "pom.xml",
};

/** `pathPrefix` is the audited directory relative to the repository root, so findings point at the right file. */
export function buildSarif(toolVersion: string, results: AuditResult[], pathPrefix = ""): object {
  const rulesMap = new Map<string, SarifRule>();
  const sarifResults: SarifResult[] = [];

  for (const pkg of results) {
    for (const vuln of pkg.vulns) {
      if (!rulesMap.has(vuln.id)) {
        rulesMap.set(vuln.id, {
          id: vuln.id,
          name: vuln.id.replace(/[^a-zA-Z0-9]/g, ""),
          shortDescription: { text: vuln.summary ?? vuln.id },
          helpUri: cveUrl(vuln),
          properties: {
            "problem.severity": getSeverity(vuln),
            tags: [
              "security",
              "supply-chain",
              "dependency",
              ...(isMalicious(vuln) ? ["malicious"] : []),
              ...(vuln.exploit?.kev ? ["known-exploited"] : []),
            ],
          },
        });
      }

      const sev = getSeverity(vuln);
      const fixed = getFixedVersion(vuln, pkg.name, pkg.version, pkg.ecosystem);
      const cveIds = (vuln.aliases ?? []).filter((a) => a.startsWith("CVE-")).join(", ");

      const msg = [
        isMalicious(vuln)
          ? `${pkg.name}@${pkg.version} is a known-malicious release. Remove it and rotate credentials on every machine that installed it.`
          : `${pkg.name}@${pkg.version} has a known vulnerability.`,
        vuln.summary ? `Summary: ${vuln.summary}` : "",
        cveIds ? `CVE: ${cveIds}` : "",
        vuln.exploit?.kev ? `Exploited in the wild: CISA KEV since ${vuln.exploit.kev.dateAdded}.` : "",
        vuln.exploit?.epss ? `EPSS: ${(vuln.exploit.epss.score * 100).toFixed(1)}%.` : "",
        fixed ? `Fix: upgrade to ${pkg.name}@${fixed}` : "",
        pkg.path && pkg.path.length > 1 ? `Installed via: ${pkg.path.join(" > ")}` : "",
      ]
        .filter(Boolean)
        .join(" ");

      sarifResults.push({
        ruleId: vuln.id,
        level: severityToLevel(sev),
        message: { text: msg },
        locations: [
          {
            physicalLocation: {
              artifactLocation: {
                uri: `${pathPrefix ? `${pathPrefix}/` : ""}${pkg.file ?? DEFAULT_MANIFEST[pkg.ecosystem] ?? "pom.xml"}`,
                uriBaseId: "%SRCROOT%",
              },
            },
          },
        ],
      });
    }
  }

  return {
    $schema:
      "https://raw.githubusercontent.com/oasis-tcs/sarif-spec/master/Schemata/sarif-schema-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "@guardbee/mcp-dependency-auditor",
            version: toolVersion,
            informationUri: "https://guardbee.ai",
            rules: Array.from(rulesMap.values()),
          },
        },
        results: sarifResults,
      },
    ],
  };
}
