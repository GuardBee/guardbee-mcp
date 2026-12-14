import { readFileSync, statSync, writeFileSync } from "fs";
import type { Finding } from "./scanner.js";

/**
 * Findings someone has already looked at. A repository with old secrets can
 * adopt the scanner in CI by writing a baseline once; later runs report only
 * what is new. The file holds fingerprints (hashes) and locations, never the
 * secrets, so it is safe to commit.
 */
export interface Baseline {
  version: 1;
  generatedAt: string;
  findings: { fingerprint: string; patternId: string; file?: string; line: number; commit?: string }[];
}

export function toBaseline(findings: Finding[], now = new Date()): Baseline {
  const seen = new Set<string>();
  const entries: Baseline["findings"] = [];
  for (const f of findings) {
    if (seen.has(f.fingerprint)) continue;
    seen.add(f.fingerprint);
    entries.push({
      fingerprint: f.fingerprint,
      patternId: f.patternId,
      ...(f.file ? { file: f.file.replace(/\\/g, "/") } : {}),
      line: f.line,
      ...(f.commit ? { commit: f.commit } : {}),
    });
  }
  entries.sort((a, b) => (a.file ?? "").localeCompare(b.file ?? "") || a.line - b.line);
  return { version: 1, generatedAt: now.toISOString(), findings: entries };
}

export function writeBaseline(path: string, findings: Finding[]): Baseline {
  const baseline = toBaseline(findings);
  writeFileSync(path, `${JSON.stringify(baseline, null, 2)}\n`);
  return baseline;
}

/** A baseline holds a hash and a location per finding; one this large is not one. */
const MAX_BASELINE_BYTES = 16 * 1024 * 1024;

export function readBaseline(path: string): Set<string> {
  // Say why without quoting the file: the MCP tools take this path from the model
  const invalid = (why: string) => new Error(`${path} is not a GuardBee secrets baseline (${why})`);
  let stat;
  try {
    stat = statSync(path);
  } catch (err) {
    throw (err as NodeJS.ErrnoException).code === "ENOENT" ? new Error(`${path}: baseline not found`) : invalid("cannot be read");
  }
  if (!stat.isFile()) throw invalid("not a regular file");
  if (stat.size > MAX_BASELINE_BYTES) throw invalid("larger than 16 MiB");
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw invalid("not valid JSON");
  }
  const findings = (parsed as Partial<Baseline>)?.findings;
  if ((parsed as Partial<Baseline>)?.version !== 1 || !Array.isArray(findings)) throw invalid("not version 1");
  return new Set(findings.map((entry) => entry.fingerprint).filter((fp): fp is string => typeof fp === "string"));
}

/** Drop findings already in the baseline. */
export function applyBaseline(findings: Finding[], known: Set<string>): { findings: Finding[]; suppressed: number } {
  const fresh = findings.filter((f) => !known.has(f.fingerprint));
  return { findings: fresh, suppressed: findings.length - fresh.length };
}
