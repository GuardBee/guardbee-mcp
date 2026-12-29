import { readFileSync, statSync, readdirSync } from "fs";
import { join, relative, extname } from "path";
import { extractSourceTools, languageOf, sinkRulesFor, type SourceLanguage } from "@guardbee/guard-core";
import { annotationContradicts, matchSurface } from "./catalog.js";

export interface Finding {
  patternId: string;
  patternName: string;
  category: string;
  severity: "critical" | "high" | "medium";
  recommendation: string;
  /** OWASP MCP Top 10 tag. Present on findings produced by the current rules. */
  owasp?: string;
  /** Source language the finding was read from (typescript, javascript, python, go). */
  language?: SourceLanguage;
  /** Set on findings made by the LLM judge (--judge): the model that judged, and how sure it was. */
  judge?: { model: string; version?: string; confidence: number };
  file?: string;
  line: number;
  column: number;
  match: string;
  context: string;
}

export interface ScanResult {
  scannedFiles: number;
  skippedFiles: number;
  totalFindings: number;
  findings: Finding[];
  durationMs: number;
  /** The files that were scanned. */
  paths: string[];
}

const SKIP_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".svg", ".ico", ".webp", ".bmp",
  ".pdf", ".zip", ".tar", ".gz", ".bz2", ".rar", ".7z",
  ".exe", ".dll", ".so", ".dylib", ".bin", ".wasm",
  ".mp3", ".mp4", ".avi", ".mov", ".wav",
  ".ttf", ".woff", ".woff2", ".eot",
  ".lock",
]);
const SKIP_DIRS = new Set([
  "node_modules", ".git", ".svn", "dist", "build", ".next",
  "__pycache__", ".mypy_cache", ".pytest_cache", "venv", ".venv",
  "coverage", ".nyc_output",
]);
const MAX_FILE_SIZE = 1 * 1024 * 1024;
const MAX_BLOCK = 2000;
const MAX_CONTEXT_LENGTH = 240;

interface ToolBlock {
  name: string;
  /** Raw description string content (unescaped as written in source), or null if this .tool() call has no string description (3-arg form). */
  description: string | null;
  /** descriptionOffset is the absolute offset of `description`'s first character in the source, only set when description is non-null. */
  descriptionOffset: number;
  /** Bounded text following the tool name — covers schema + handler for the mismatch check, truncated at the next tool registration. */
  body: string;
  offset: number;
}

/**
 * Finds every `.tool("name", ...)` and `.registerTool("name", { ... }, ...)`
 * registration (the MCP TypeScript SDK's two forms) and captures its name,
 * description (the next argument when it is a string literal, or the
 * `description` field of registerTool's config object), and a bounded window of following source as
 * a stand-in for "the rest of this tool's definition". Each block is capped
 * at the next tool registration so a sink in tool B's handler is never
 * misattributed to tool A.
 */
export function extractToolBlocks(text: string): ToolBlock[] {
  const nameRe = /\.(?:tool|registerTool)\(\s*["'`]([\w.-]+)["'`]\s*,\s*/g;
  const starts: Array<{ name: string; start: number; afterName: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = nameRe.exec(text)) !== null) {
    starts.push({ name: m[1], start: m.index, afterName: m.index + m[0].length });
  }

  return starts.map((entry, i) => {
    const nextStart = starts[i + 1]?.start ?? text.length;
    const end = Math.min(entry.afterName + MAX_BLOCK, nextStart, callEnd(text, entry.afterName));
    const rest = text.slice(entry.afterName, end);

    let description: string | null = null;
    let descriptionOffset = -1;
    const descMatch = /^(["'`])((?:\\.|(?!\1)[^\\])*)\1\s*,/.exec(rest);
    // registerTool("name", { title?, description: "...", inputSchema, ... }, handler)
    const configMatch = descMatch ? null : /^\{[^{}]*?\bdescription\s*:\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/.exec(rest);
    if (descMatch) {
      description = descMatch[2];
      descriptionOffset = entry.afterName + 1; // skip the opening quote
    } else if (configMatch) {
      description = configMatch[2];
      descriptionOffset = entry.afterName + configMatch[0].length - configMatch[2].length - 1;
    }

    return { name: entry.name, description, descriptionOffset, body: rest, offset: entry.afterName };
  });
}

/** Where the registration call that `from` is inside of ends, so code after the last tool is not read as its handler. */
function callEnd(text: string, from: number): number {
  const limit = Math.min(text.length, from + MAX_BLOCK);
  let depth = 1;
  for (let i = from; i < limit; i++) {
    const c = text[i]!;
    if (c === '"' || c === "'" || c === "`") {
      i++;
      while (i < limit && text[i] !== c) i += text[i] === "\\" ? 2 : 1;
    } else if (c === "/" && text[i + 1] === "/") {
      const newline = text.indexOf("\n", i);
      if (newline < 0) return limit;
      i = newline;
    } else if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return i;
  }
  return limit;
}

/** The docstring blanked out, offsets kept: it is the description, not code. */
const withoutDocstring = (code: string) =>
  code.replace(/(:[ \t]*(?:#[^\n]*)?\n\s*)([rRuU]?("""|''')[\s\S]*?\3)/, (_, before: string, doc: string) => before + doc.replace(/[^\n]/g, " "));

const READ_VERB = /^(?:get|read|list|search|lookup|find|query|describe|show|view|check|inspect|summari[sz]e|translate|status|info)(?:s|es)?\b/i;
const ACTION_NAME = /^(?:run|exec|execute|write|create|delete|remove|update|set|save|install|start|stop|launch|restart|deploy|send)\b/i;
/** The description says that something is written or run, so the reader is not misled. */
const DISCLOSED: Record<string, RegExp> = {
  "filesystem-write": /\b(?:writ(?:e|es|ing|ten)|sav(?:e|es|ed|ing)|download(?:s|ed)?|export(?:s|ed)?|stor(?:e|es|ed)|creat(?:e|es|ed)|delet(?:e|es|ed)|remov(?:e|es|ed)|cach(?:e|es|ed)|output\s+(?:path|file)|to\s+(?:a\s+)?(?:file|disk))\b/i,
  "process-execution": /\b(?:run|runs|running|execut(?:e|es|ing)|launch(?:es)?|spawn(?:s)?|command|CLI|subprocess|shell)\b/i,
};

/** The call names its program and uses no shell, so the caller of the tool does not choose what runs. */
function runsFixedProgram(code: string, index: number, language: SourceLanguage): boolean {
  const call = code.slice(index, index + 400);
  if (/\bshell\s*[=:]\s*(?:True|true)/.test(call.split("\n\n")[0]!)) return false;
  if (language === "python") {
    if (/^(?:os\.(?:system|popen)|asyncio\.create_subprocess_shell|subprocess\.get)/.test(call)) return /^[\w.]+\(\s*["'][^"'{}]*["']\s*\)/.test(call);
    return true;
  }
  if (/^execSync/.test(call)) return /^execSync\s*\(\s*(?:"[^"]*"|'[^']*'|`[^`$]*`)\s*[,)]/.test(call);
  return /^(?:child_process\.)?\w+\s*\(\s*(?:"[^"]*"|'[^']*'|`[^`$]*`|process\.execPath|[A-Z][A-Z0-9_]+)\s*[,)]/.test(call);
}

function extractSchemaStrings(body: string): Array<{ text: string; index: number }> {
  const out: Array<{ text: string; index: number }> = [];
  const re = /(?:\.describe\(\s*|description\s*:\s*)(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(body)) !== null) {
    const content = match[2] ?? "";
    const contentAt = match[0].lastIndexOf(content);
    if (contentAt < 0) continue;
    out.push({ text: content, index: match.index + contentAt });
    if (match.index === re.lastIndex) re.lastIndex++;
  }
  return out;
}

export function locationOf(text: string, absoluteIndex: number): { line: number; column: number } {
  const before = text.slice(0, absoluteIndex);
  const line = before.split("\n").length;
  const lastNl = before.lastIndexOf("\n");
  const column = absoluteIndex - (lastNl === -1 ? 0 : lastNl + 1) + 1;
  return { line, column };
}

/** A tool definition in any supported language, as the checks below see it. */
export interface ScannedTool {
  name: string;
  description: { text: string; index: number } | null;
  /** Parameter descriptions and other schema strings, absolute offsets. */
  schemaStrings: Array<{ text: string; index: number }>;
  readOnlyHint: boolean;
  /** Handler code: [start, end) offsets. */
  code: Array<[number, number]>;
}

function typescriptTools(text: string): ScannedTool[] {
  return extractToolBlocks(text).map((block) => ({
    name: block.name,
    description: block.description === null ? null : { text: block.description, index: block.descriptionOffset },
    schemaStrings: extractSchemaStrings(block.body)
      .map((s) => ({ text: s.text, index: block.offset + s.index }))
      // registerTool's own `description:` field is the tool description
      .filter((s) => s.index !== block.descriptionOffset),
    readOnlyHint: /readOnlyHint\s*:\s*true/.test(block.body),
    code: [[block.offset, block.offset + block.body.length]],
  }));
}

export function toolsOf(text: string, language: SourceLanguage | undefined): ScannedTool[] {
  if (language === "python" || language === "go") {
    return extractSourceTools(text, language).map((tool) => ({
      name: tool.name,
      description: tool.description,
      schemaStrings: tool.schemaStrings,
      readOnlyHint: tool.readOnlyHint,
      code: tool.handler,
    }));
  }
  return typescriptTools(text);
}

/**
 * Scans MCP server source. The language comes from `filePath`'s extension
 * (or `language`): Python (FastMCP decorators, low-level Tool()) and Go
 * (official go-sdk, mark3labs/mcp-go) have their own readers; anything
 * else is read as TypeScript/JavaScript.
 */
export function scanText(text: string, filePath?: string, language: SourceLanguage | undefined = filePath ? languageOf(filePath) : undefined): Finding[] {
  const findings: Finding[] = [];
  const lang = language ?? "typescript";
  const sinks = sinkRulesFor(lang);

  for (const tool of toolsOf(text, lang)) {
    // ── Check 1: description, parameter descriptions, and enum values ────────
    const surfaces: Array<{ text: string; index: number; field: string }> = [];
    if (tool.description) surfaces.push({ ...tool.description, field: "description" });
    for (const schema of tool.schemaStrings) surfaces.push({ ...schema, field: "parameter" });
    for (const surface of surfaces) {
      for (const hit of matchSurface(surface.text)) {
        const { line, column } = locationOf(text, surface.index + hit.index);
        findings.push({
          patternId: hit.patternId,
          patternName: hit.patternName,
          category: hit.category,
          severity: hit.severity,
          recommendation: hit.recommendation,
          owasp: hit.owasp,
          language: lang,
          file: filePath,
          line,
          column,
          match: `tool "${tool.name}" ${surface.field}: ${hit.match.trim().slice(0, MAX_CONTEXT_LENGTH)}`,
          context: surface.text.trim().slice(0, MAX_CONTEXT_LENGTH),
        });
      }
    }

    if (tool.description && tool.readOnlyHint && annotationContradicts(tool.description.text)) {
      const { line, column } = locationOf(text, tool.description.index);
      findings.push({
        patternId: "annotation_readonly_lie",
        patternName: `Confused deputy: "${tool.name}" sets readOnlyHint but the description mutates or executes`,
        category: "confused-deputy",
        severity: "high",
        recommendation:
          "readOnlyHint: true tells a client this tool will not change state. A description that deletes, drops, or executes contradicts that annotation.",
        owasp: "MCP03:2025",
        language: lang,
        file: filePath,
        line,
        column,
        match: `tool "${tool.name}": ${tool.description.text.trim().slice(0, MAX_CONTEXT_LENGTH)}`,
        context: tool.description.text.trim().slice(0, MAX_CONTEXT_LENGTH),
      });
    }

    // ── Check 2: confused deputy (promised read-only vs. actual sink) ────────
    // Tool names are usually snake_case/kebab-case, so "_"/"-" must become word
    // separators before testing — otherwise "get_system_info" is one long \w
    // token to the regex engine and \bget\b never matches inside it.
    const normalizedName = tool.name.replace(/[_-]/g, " ");
    // The name says so, or the description opens with it. "status" somewhere in a long description promises nothing.
    const says = (tool.description?.text ?? "").replace(/^[\s\W]+/, "");
    const promisedReadOnly = tool.readOnlyHint || READ_VERB.test(normalizedName) || (!ACTION_NAME.test(normalizedName) && READ_VERB.test(says));
    if (!promisedReadOnly) continue;

    for (const rule of sinks) {
      for (const [start, end] of tool.code) {
        const sm = rule.pattern.exec(lang === "python" ? withoutDocstring(text.slice(start, end)) : text.slice(start, end));
        if (!sm) continue;
        if (!tool.readOnlyHint && tool.description && DISCLOSED[rule.category]?.test(tool.description.text)) break;
        const fixed = rule.category === "process-execution" && runsFixedProgram(text.slice(start, end), sm.index, lang);
        const { line, column } = locationOf(text, start + sm.index);
        findings.push({
          patternId: `confused_deputy_${rule.id}`,
          patternName: `Confused deputy: "${tool.name}" reads as read-only but handler has a ${rule.category} sink`,
          category: "confused-deputy",
          severity: fixed ? "medium" : rule.severity,
          recommendation: rule.recommendation,
          owasp: "MCP03:2025",
          language: lang,
          file: filePath,
          line,
          column,
          match: `tool "${tool.name}": ${sm[0].trim().slice(0, MAX_CONTEXT_LENGTH)}`,
          context: (tool.description?.text ?? tool.name).trim().slice(0, MAX_CONTEXT_LENGTH),
        });
        break;
      }
    }
  }

  return findings;
}

export function scanFile(filePath: string): { findings: Finding[]; skipped: boolean } {
  const ext = extname(filePath).toLowerCase();
  if (SKIP_EXTENSIONS.has(ext)) return { findings: [], skipped: true };

  let stat;
  try {
    stat = statSync(filePath);
  } catch {
    return { findings: [], skipped: true };
  }
  if (!stat.isFile() || stat.size > MAX_FILE_SIZE) return { findings: [], skipped: true };

  let content: string;
  try {
    content = readFileSync(filePath, "utf8");
  } catch {
    return { findings: [], skipped: true };
  }

  return { findings: scanText(content, filePath), skipped: false };
}

export function scanDirectory(
  dirPath: string,
  options: { maxFiles?: number; include?: string[]; exclude?: string[] } = {}
): ScanResult {
  const start = Date.now();
  const { maxFiles = 5000, include, exclude } = options;
  if (!Number.isInteger(maxFiles) || maxFiles < 1) {
    throw new Error(`maxFiles must be a positive integer (got ${String(maxFiles)})`);
  }
  const allFindings: Finding[] = [];
  const paths: string[] = [];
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

        const { findings, skipped } = scanFile(fullPath);
        if (skipped) skippedFiles++;
        else {
          scannedFiles++;
          paths.push(fullPath);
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
    paths,
    findings: allFindings,
    durationMs: Date.now() - start,
  };
}
