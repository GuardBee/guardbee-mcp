import { createHash } from "crypto";
import { closeSync, openSync, readFileSync, readSync, statSync, readdirSync } from "fs";
import { join, relative, extname } from "path";
import { SECRET_PATTERNS, type SecretPattern } from "./patterns.js";
import { findHighEntropy } from "./entropy.js";
import { notALeak } from "./not-a-leak.js";

export interface Finding {
  patternId: string;
  patternName: string;
  severity: SecretPattern["severity"];
  file?: string;
  line: number;
  column: number;
  match: string; // redacted
  context: string; // surrounding line, redacted
  /**
   * Stable across line moves and machines: a hash of the rule, the path
   * relative to the scan root and the secret. Baselines store this, never the
   * secret.
   */
  fingerprint: string;
  /** Hash of the rule and the secret only: the same secret anywhere has the same value. */
  valueHash: string;
  /** Set by `--verify`: whether the provider still accepts the key. */
  verified?: "live" | "invalid" | "unknown";
  /** Set for git scans: the commit that added the line. */
  commit?: string;
  author?: string;
  date?: string;
}

export interface ScanResult {
  scannedFiles: number;
  skippedFiles: number;
  totalFindings: number;
  findings: Finding[];
  durationMs: number;
}

export const SKIP_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".svg", ".ico", ".webp", ".bmp",
  ".pdf", ".zip", ".tar", ".gz", ".bz2", ".rar", ".7z",
  ".exe", ".dll", ".so", ".dylib", ".bin", ".wasm",
  ".mp3", ".mp4", ".avi", ".mov", ".wav",
  ".ttf", ".woff", ".woff2", ".eot",
  ".lock", // package-lock, yarn.lock — too noisy
  ".tsbuildinfo", // TypeScript build cache: file hashes under "signature"
]);

export const SKIP_DIRS = new Set([
  "node_modules", ".git", ".svn", "dist", "build", ".next",
  "__pycache__", ".mypy_cache", ".pytest_cache", "venv", ".venv",
  "coverage", ".nyc_output",
]);

const MAX_FILE_SIZE = 1 * 1024 * 1024; // 1 MB

/**
 * Line-oriented files that grow large — agent transcripts (.jsonl), notebooks
 * with outputs, logs — are read line by line instead of being skipped.
 */
export const STREAM_EXTENSIONS = new Set([".jsonl", ".ndjson", ".ipynb", ".log"]);
const MAX_STREAM_SIZE = 512 * 1024 * 1024;

/** Call `onLine` for each line of a file without loading it whole (sync, like the rest of the scanner). */
function forEachLine(filePath: string, onLine: (line: string, lineNumber: number) => void): void {
  const fd = openSync(filePath, "r");
  const chunk = Buffer.alloc(1024 * 1024);
  let carry = "";
  let lineNumber = 0;
  try {
    let read: number;
    while ((read = readSync(fd, chunk, 0, chunk.length, null)) > 0) {
      const lines = (carry + chunk.toString("utf8", 0, read)).split("\n");
      carry = lines.pop() ?? "";
      for (const line of lines) onLine(line, ++lineNumber);
    }
    if (carry) onLine(carry, ++lineNumber);
  } finally {
    closeSync(fd);
  }
}

function redact(match: string): string {
  if (match.length <= 8) return "***";
  return match.slice(0, 4) + "*".repeat(Math.min(match.length - 8, 20)) + match.slice(-4);
}

function isAllowlisted(match: string, pattern: SecretPattern): boolean {
  if (!pattern.allowlist) return false;
  return pattern.allowlist.some((allow) => allow.test(match));
}

// Yaygın suppression annotasyonları: detect-secrets, gitleaks, trufflehog ve
// genel nosec/nosemgrep konvansiyonları. Aynı satırda bulunursa finding'i bastırır.
const SUPPRESSION_MARKERS =
  /(?:pragma:\s*allowlist[\s-]secret|gitleaks:\s*allow|trufflehog:\s*ignore|nosec\b|nosemgrep\b|guardbee:\s*allow|guardbee-ignore)/i;

function isSuppressed(contextLine: string): boolean {
  return SUPPRESSION_MARKERS.test(contextLine);
}

// Dokümantasyon/örnek koddaki tipik doldurucu değerler gerçek secret'larda
// pratik olarak hiç görülmeyen üç şekilden birini alır: aynı karakterin
// tekrarı, alfabe/rakamda ardışık bir dizi, ya da değerin içine gömülü bir
// "example/placeholder" kelimesi (örn. AWS'in kendi resmi örnek anahtarı
// AKIAIOSFODNN7EXAMPLE). Gerçek rastgele bir secret'ta bunlardan biri şans
// eseri oluşma olasılığı ihmal edilebilir düzeyde düşük.
const PLACEHOLDER_WORDS =
  /example|placeholder|sample|dummy|fakekey|fake[_-]?key|change[-_]?me|testkey|yourkey|redacted/i;

function hasLongSequentialRun(value: string, minLen = 8): boolean {
  let run = 1;
  for (let i = 1; i < value.length; i++) {
    if (value.charCodeAt(i) === value.charCodeAt(i - 1) + 1) {
      run++;
      if (run >= minLen) return true;
    } else {
      run = 1;
    }
  }
  return false;
}

function isPlaceholderValue(matchStr: string): boolean {
  if (/(.)\1{7,}/.test(matchStr)) return true; // 8+ tekrar eden aynı karakter
  if (hasLongSequentialRun(matchStr)) return true; // 8+ ardışık kod noktası
  if (PLACEHOLDER_WORDS.test(matchStr)) return true;
  return false;
}

// JS/TS (__tests__, .test., .spec.) ve Python (tests/, test_*.py, *_test.py)
// konvansiyonlarını kapsar — bu dogfooding turunda karşılaşılan gerçek repo
// yapısına göre kalibre edildi.
const TEST_PATH_RE =
  /(?:^|[\\/])(?:__tests__|tests?)(?:[\\/]|$)|\.(?:test|spec)\.[jt]sx?$|(?:^|[\\/])test_[^\\/]+\.py$|_test\.py$/i;

function isTestFilePath(filePath: string | undefined): boolean {
  return !!filePath && TEST_PATH_RE.test(filePath);
}

/** Hash of rule + path + secret; the path uses "/" so Windows and Unix agree. */
export function fingerprintOf(patternId: string, path: string | undefined, secret: string): string {
  const normalized = (path ?? "").replace(/\\/g, "/");
  return createHash("sha256").update(`${patternId}\0${normalized}\0${secret}`).digest("hex").slice(0, 32);
}

/**
 * `fingerprintPath` is the path the fingerprint uses (relative to the scan
 * root); it defaults to `filePath`.
 */
export interface ScanOptions {
  /** Also report random-looking values assigned to secret-like names (default true). */
  entropy?: boolean;
  /** Rules of the user's own, checked after the built-in ones. */
  rules?: SecretPattern[];
  /**
   * Called with each reported finding and its raw secret, for live
   * verification. The raw value is never put on the finding itself.
   */
  onSecret?: (finding: Finding, secret: string) => void;
}

function locate(text: string, index: number): { line: number; column: number } {
  const before = text.slice(0, index);
  const lastNl = before.lastIndexOf("\n");
  return { line: before.split("\n").length, column: index - (lastNl === -1 ? 0 : lastNl + 1) + 1 };
}

export function scanText(
  text: string,
  filePath?: string,
  fingerprintPath: string | undefined = filePath,
  options: ScanOptions = {},
): Finding[] {
  const findings: Finding[] = [];
  const lines = text.split("\n");
  /** Where rule matches sit, so the entropy check does not report the same value again. */
  const spans: [number, number][] = [];
  /** Every value reported, so each context line can hide all of them, not only its own. */
  const reported: string[] = [];

  for (const sp of options.rules?.length ? [...SECRET_PATTERNS, ...options.rules] : SECRET_PATTERNS) {
    const re = new RegExp(sp.pattern.source, sp.pattern.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const matchStr = m[0];
      if (isAllowlisted(matchStr, sp)) continue;
      if (!sp.skipPlaceholderCheck && isPlaceholderValue(matchStr)) continue;
      const harmless = notALeak(sp.id, matchStr, text, m.index);
      if (harmless === "skip") continue;

      // Find line/column
      const before = text.slice(0, m.index);
      const line = before.split("\n").length;
      const lastNl = before.lastIndexOf("\n");
      const column = m.index - (lastNl === -1 ? 0 : lastNl + 1) + 1;

      const contextLine = lines[line - 1] ?? "";
      if (isSuppressed(contextLine)) continue;

      const severity =
        harmless === "low" || (sp.lowerSeverityInTestFiles && isTestFilePath(filePath)) ? "low" : sp.severity;

      // Only a reported match hides the value from the entropy check: a rule that
      // dropped it (allowlist, placeholder) has not covered it
      spans.push([m.index, m.index + matchStr.length]);
      const finding: Finding = {
        patternId: sp.id,
        patternName: sp.name,
        severity,
        file: filePath,
        line,
        column,
        match: redact(matchStr),
        context: contextLine,
        fingerprint: fingerprintOf(sp.id, fingerprintPath, matchStr),
        valueHash: fingerprintOf(sp.id, undefined, matchStr),
      };
      findings.push(finding);
      reported.push(matchStr);
      options.onSecret?.(finding, matchStr);
    }
  }

  if (options.entropy !== false) {
    for (const hit of findHighEntropy(text)) {
      const end = hit.index + hit.value.length;
      if (spans.some(([from, to]) => hit.index < to && end > from)) continue;
      if (isPlaceholderValue(hit.value)) continue;
      const { line, column } = locate(text, hit.index);
      const contextLine = lines[line - 1] ?? "";
      if (isSuppressed(contextLine)) continue;
      findings.push({
        patternId: "high_entropy_secret",
        patternName: `High-entropy value assigned to "${hit.name}"`,
        severity: isTestFilePath(filePath) ? "low" : "medium",
        file: filePath,
        line,
        column,
        match: redact(hit.value),
        context: contextLine,
        fingerprint: fingerprintOf("high_entropy_secret", fingerprintPath, hit.value),
        valueHash: fingerprintOf("high_entropy_secret", undefined, hit.value),
      });
      reported.push(hit.value);
    }
  }

  // A line can hold a second secret, or the same one twice, and a value that spans
  // lines shows only its first line here: hide every piece of every reported value
  const pieces = [...new Set(reported.flatMap((value) => value.split("\n")).map((piece) => piece.trim()))]
    .filter((piece) => piece.length >= 4)
    .sort((a, b) => b.length - a.length);
  for (const finding of findings) {
    let context = finding.context;
    for (const piece of pieces) context = context.split(piece).join(redact(piece));
    finding.context = context.trim().slice(0, 200);
  }

  return findings;
}

export function scanFile(
  filePath: string,
  fingerprintPath: string = filePath,
  options: ScanOptions = {},
): { findings: Finding[]; skipped: boolean } {
  const ext = extname(filePath).toLowerCase();
  if (SKIP_EXTENSIONS.has(ext)) return { findings: [], skipped: true };

  let stat;
  try {
    stat = statSync(filePath);
  } catch {
    return { findings: [], skipped: true };
  }

  if (!stat.isFile()) return { findings: [], skipped: true };
  if (stat.size > MAX_FILE_SIZE) {
    if (!STREAM_EXTENSIONS.has(ext) || stat.size > MAX_STREAM_SIZE) return { findings: [], skipped: true };
    const findings: Finding[] = [];
    try {
      forEachLine(filePath, (line, lineNumber) => {
        for (const finding of scanText(line, filePath, fingerprintPath, options)) findings.push({ ...finding, line: lineNumber });
      });
    } catch {
      return { findings: [], skipped: true };
    }
    return { findings, skipped: false };
  }

  let content: string;
  try {
    content = readFileSync(filePath, "utf8");
  } catch {
    return { findings: [], skipped: true };
  }

  return { findings: scanText(content, filePath, fingerprintPath, options), skipped: false };
}

export function scanDirectory(
  dirPath: string,
  options: { maxFiles?: number; include?: string[]; exclude?: string[] } & ScanOptions = {}
): ScanResult {
  const start = Date.now();
  const { maxFiles = 5000, include, exclude } = options;
  if (!Number.isInteger(maxFiles) || maxFiles < 1) {
    throw new Error(`maxFiles must be a positive integer (got ${String(maxFiles)})`);
  }
  const allFindings: Finding[] = [];
  let scannedFiles = 0;
  let skippedFiles = 0;

  function walk(dir: string) {
    if (scannedFiles + skippedFiles >= maxFiles) return;

    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = join(dir, entry.name);

      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name) || entry.name.startsWith(".")) continue;
        if (exclude?.some((ex) => entry.name === ex || fullPath.includes(ex))) continue;
        walk(fullPath);
      } else if (entry.isFile()) {
        const relPath = relative(dirPath, fullPath);
        if (exclude?.some((ex) => relPath.includes(ex))) {
          skippedFiles++;
          continue;
        }
        if (include && !include.some((inc) => relPath.includes(inc))) {
          skippedFiles++;
          continue;
        }

        const { findings, skipped } = scanFile(fullPath, relPath, options);
        if (skipped) {
          skippedFiles++;
        } else {
          scannedFiles++;
          allFindings.push(...findings);
        }
      }
    }
  }

  walk(dirPath);

  return {
    scannedFiles,
    skippedFiles,
    totalFindings: allFindings.length,
    findings: allFindings,
    durationMs: Date.now() - start,
  };
}
