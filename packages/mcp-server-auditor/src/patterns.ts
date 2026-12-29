import type { SourceLanguage } from "@guardbee/guard-core";

export type AuditCategory =
  | "excessive-agency" // a tool grants the caller shell/code execution
  | "unsafe-input" // a tool parameter flows into a dangerous sink unsanitized
  | "loose-schema" // a tool's input schema accepts more than it should
  | "secrets-exposure" // credentials or the whole environment reachable by a caller
  | "network-exposure"; // the server itself is overly reachable (CORS, etc.)

export interface McpAuditPattern {
  id: string;
  name: string;
  category: AuditCategory;
  pattern: RegExp;
  severity: "critical" | "high" | "medium" | "low";
  /** The languages this pattern is written for. Text in an unknown language is checked with every pattern. */
  languages?: readonly SourceLanguage[];
  /** The match is a call: skipped inside a string or a comment. */
  isCall?: boolean;
  /** `args.x` is assumed to be tool input: medium in a module that has no tool. */
  fromToolInput?: boolean;
  /** A match in this text is something else (command-line arguments, a query with bound parameters). */
  unless?: (text: string, match: RegExpExecArray) => boolean;
  /** OWASP MCP Top 10 tag when the pattern maps cleanly to one. */
  owasp?: string;
  /** Neden riskli olduğu ve ne yapılması gerektiği — bulgu ile birlikte gösterilir. */
  recommendation: string;
}

const JS: readonly SourceLanguage[] = ["javascript", "typescript"];

/** `args.x` in a script that parses its own command line: typed by the person who started it, not sent by a tool caller. */
function commandLineArguments(text: string, match: RegExpExecArray): boolean {
  const name = /\b(args|params|input|arguments)\s*(?:\.|\[)/.exec(match[0])?.[1];
  if (!name) return false;
  if (new RegExp(`\\b${name}\\s*(?::[^=\\n]+)?=\\s*(?:await\\s+)?(?:parse\\w*\\(|\\w*[pP]arser\\.parse|yargs|minimist|mri\\(|arg\\(|process\\.argv)`).test(text)) return true;
  // cli/verify.py: the Namespace is parsed in another file
  if (/\bgetattr\(\s*args\b/.test(text) && new RegExp(`\\b${name}\\s*\\.(?!get\\()`).test(match[0])) return true;
  // argparse passes its Namespace on: def cmd_run(args): subprocess.call(args.cmd). Tool input is a dict: args["cmd"]
  if (/\badd_argument\(/.test(text)) return new RegExp(`\\b${name}\\s*\\.(?!get\\()`).test(match[0]);
  return /\bprocess\.argv\b/.test(text) && !/\.(?:tool|registerTool|setRequestHandler)\(|CallToolRequest|tools\/call|inputSchema|jsonrpc|McpServer/.test(text);
}

/** What the input adds to the query is a number of placeholders, a page size or one of two fixed texts. */
function isHarmlessPart(before: string, code: string): boolean {
  // A page size, checked as a number by the tool's schema
  if (/^(?:LIMIT|OFFSET)\s/i.test(before)) return true;
  if (/\.length(?:\s*[-+]\s*\d+)?$/.test(code)) return true;
  // args.ids.map(() => "?").join(",")
  if (/\.map\(\s*(?:\(?[\w\s,]*\)?)\s*=>\s*(["'])\?\1\s*\)/.test(code)) return true;
  // input.all ? "" : "AND deleted = 0"
  return /^[^?]+\?\s*(?:"[^"]*"|'[^']*')\s*:\s*(?:"[^"]*"|'[^']*'|null)$/.test(code);
}

/** Not a query string: a tagged template binds its values (sql`…${x}`), a log line only mentions SQL words. */
function notABuiltQuery(text: string, match: RegExpExecArray): boolean {
  const open = text.lastIndexOf("`", match.index);
  const before = text.slice(Math.max(0, open - 60), open);
  if (/\b(?:sql|SQL|Prisma\.sql|\$queryRaw|\$executeRaw)(?:<[^>]*>)?\s*$/.test(before)) return true;
  if (/\b(?:log|error|warn|info|debug|text|print|message|Error|dryRun|fail|summary|title|description|hint|label|reason|note)\s*[(:]\s*$/.test(before)) return true;
  const end = text.indexOf("`", match.index);
  const interpolations = [...text.slice(match.index, end < 0 ? match.index + 2000 : end).matchAll(/(\b\w+\s+\$?)?\$\{([^{}]*)\}/g)].filter((m) => /\b(?:input|params|args)\s*\.\s*\w/.test(m[2]!));
  return interpolations.length > 0 && interpolations.every((m) => isHarmlessPart(m[1] ?? "", m[2]!.trim()));
}

/**
 * `ai-code-scanner`'ın aksine bu paket "LLM entegrasyon kodu"na değil,
 * **MCP server'ın kendisine** bakıyor: bir tool tanımı (`server.tool(...)`)
 * ne kadar yetkili, parametreleri ne kadar gevşek, handler'ı hangi
 * sink'lere (shell/fs/http/sql) doğrudan tool girdisi geçiriyor. Regex'ler
 * heuristic'tir — tam bir AST/tip analizi yapmaz, düşük yanlış-pozitifli
 * kalıplara odaklanır (secret-scanner ve ai-code-scanner'la aynı felsefe).
 */
export const MCP_AUDITOR_PATTERNS: McpAuditPattern[] = [
  // ── Excessive agency ───────────────────────────────────────────────────────
  {
    id: "shell_exec_from_tool_input",
    name: "Tool handler passes raw tool input to a shell/process exec call",
    category: "excessive-agency",
    languages: JS,
    // A bare exec( / spawn( or child_process.exec(, also as TypeScript compiles it: (0, child_process_1.exec)(…).
    // Any other receiver is something else, most often a regular expression: /^\d+$/.exec(input.id)
    pattern:
      /(?:\b(?:execSync|spawnSync)|(?:(?<![\w$.])|\b(?:child_process|childProcess|cp)(?:_\d+)?\s*\.\s*)(?:exec|spawn))\s*\)?\s*\(\s*(?:input|params|args)\s*\.\s*\w+/g,
    unless: commandLineArguments,
    isCall: true,
    fromToolInput: true,
    severity: "critical",
    owasp: "MCP05:2025",
    recommendation:
      "A tool parameter is passed straight into a shell/process exec call. Any caller of this tool — including a prompt-injected LLM upstream — can run arbitrary commands. Validate against a strict allowlist of commands/args instead of executing the parameter directly.",
  },
  {
    id: "eval_of_tool_input",
    name: "Tool handler evaluates raw tool input as code",
    category: "excessive-agency",
    languages: JS,
    // Not a method called eval: page.eval(…) runs in a browser page, not in the server
    pattern: /(?:(?<![\w$.])eval|\b(?:globalThis|global|window)\.eval|\bnew\s+Function)\s*\(\s*(?:input|params|args)\s*\.\s*\w+/g,
    unless: commandLineArguments,
    isCall: true,
    fromToolInput: true,
    severity: "critical",
    owasp: "MCP05:2025",
    recommendation:
      "Executing a tool parameter as code turns any caller of this tool into a remote code execution vector. Never eval() input; parse and validate it as data instead.",
  },
  {
    id: "unrestricted_shell_tool_name",
    name: "Tool name grants shell/arbitrary code or SQL execution",
    category: "excessive-agency",
    pattern:
      /\.(?:tool|registerTool)\(\s*["'](?:run_shell|execute_command|run_command|execute_shell|eval_code|execute_code|run_script|shell_exec|run_sql|execute_sql|run_query)["']/gi,
    severity: "high",
    owasp: "MCP05:2025",
    recommendation:
      "A tool named like this typically hands the calling LLM arbitrary shell/code/SQL execution. If intentional, gate it behind an explicit opt-in config flag (off by default) and a strict allowlist — not just a cautious-sounding tool description.",
  },
  {
    id: "python_shell_from_tool_input",
    name: "Python tool handler passes tool input into subprocess/os.system",
    category: "excessive-agency",
    languages: ["python"],
    pattern:
      /\b(?:subprocess\.(?:run|call|Popen|check_output|check_call)|os\.system|os\.popen)\s*\(\s*(?:arguments|args|params|input)\s*(?:\[|\.get\(|\.)/g,
    unless: commandLineArguments,
    isCall: true,
    severity: "critical",
    owasp: "MCP05:2025",
    recommendation:
      "A FastMCP/Python tool parameter is passed into subprocess/os.system. Validate against a strict allowlist of commands/args; never interpolate raw tool input into a shell string.",
  },
  {
    id: "python_eval_of_tool_input",
    name: "Python tool handler eval/exec's tool input",
    category: "excessive-agency",
    languages: ["python"],
    // The built-ins only: re.compile(…) and engine.eval(…) do not run Python code
    pattern: /(?<![\w.])(?:eval|exec|compile)\s*\(\s*(?:arguments|args|params|input)\s*(?:\[|\.get\(|\.)/g,
    unless: commandLineArguments,
    isCall: true,
    severity: "critical",
    owasp: "MCP05:2025",
    recommendation:
      "eval/exec on a tool parameter is remote code execution for any caller of the tool. Parse and validate input as data instead.",
  },
  {
    id: "python_unrestricted_shell_tool_name",
    name: "Python @mcp.tool / @server.tool name grants shell/SQL execution",
    category: "excessive-agency",
    languages: ["python"],
    pattern:
      /@(?:mcp|server)\.tool\s*\(\s*(?:name\s*=\s*)?["'](?:run_shell|execute_command|run_command|execute_shell|eval_code|execute_code|run_script|shell_exec|run_sql|execute_sql|run_query)["']/gi,
    severity: "high",
    owasp: "MCP05:2025",
    recommendation:
      "A Python MCP tool named like this typically hands the calling LLM arbitrary shell/code/SQL execution. Gate it behind an explicit opt-in and a strict allowlist.",
  },

  // ── Unsafe input handling ───────────────────────────────────────────────────
  {
    id: "fs_write_from_raw_tool_input",
    name: "Filesystem write/delete uses a raw tool input path",
    category: "unsafe-input",
    pattern: /\b(?:writeFileSync|unlinkSync|rmSync|appendFileSync|renameSync)\s*\(\s*(?:input|params|args)\s*\.\s*\w+/g,
    unless: commandLineArguments,
    isCall: true,
    fromToolInput: true,
    severity: "high",
    recommendation:
      "A path taken directly from tool input is used in a filesystem write/delete call with no visible sanitization — a caller can supply '../'-style paths (path traversal). Resolve the path and verify it stays inside an allowed base directory before touching the filesystem.",
  },
  {
    id: "ssrf_fetch_from_tool_input",
    name: "Outbound HTTP request target comes directly from tool input",
    category: "unsafe-input",
    pattern: /\b(?:fetch|axios\.get|axios\.post|axios\.request|http\.get|https\.get)\s*\(\s*(?:input|params|args)\s*\.\s*\w+/g,
    unless: commandLineArguments,
    isCall: true,
    fromToolInput: true,
    severity: "high",
    recommendation:
      "A request URL/host taken directly from tool input, with no visible allowlist, lets a caller make this server request internal or private URLs (SSRF) — e.g. a cloud metadata endpoint. Validate the host against an allowlist before making the request.",
  },
  {
    id: "sql_injection_via_tool_input",
    name: "SQL statement built by interpolating raw tool input",
    category: "unsafe-input",
    languages: JS,
    // Inside one template literal (no backtick between), so a parameterized query followed by `params.id` is not a match
    pattern:
      /(?<![.\w])(?:SELECT\b[^`]{0,300}?\bFROM|INSERT\s+(?:OR\s+\w+\s+)?INTO|REPLACE\s+INTO|UPDATE\b[^`]{0,80}?\bSET|DELETE\s+FROM)\b[^`]{0,400}?\$\{\s*(?:input|params|args)\s*\.\s*\w+/gi,
    unless: (text, match) => commandLineArguments(text, match) || notABuiltQuery(text, match),
    fromToolInput: true,
    severity: "critical",
    owasp: "MCP05:2025",
    recommendation:
      "A SQL statement is built with a template-literal interpolation of a raw tool parameter — classic SQL injection, now reachable by anything that can call this tool. Use parameterized queries; never interpolate tool input into SQL text.",
  },
  {
    id: "python_sql_injection_via_tool_input",
    name: "Python SQL built with f-string / % formatting of tool input",
    category: "unsafe-input",
    languages: ["python"],
    // Whole SQL phrases: "selector", "selected" and "Deleted" are not SQL
    pattern:
      /(?:\bf(?:"""|["'])[^"']*\b(?:SELECT\b[^"']*\bFROM|INSERT\s+INTO|UPDATE\b[^"']*\bSET|DELETE\s+FROM)\b[^"']*'?\{(?:arguments|args|params|input)(?:\[|\.)|\b(?:SELECT\b[^"']*\bFROM|INSERT\s+INTO|UPDATE\b[^"']*\bSET|DELETE\s+FROM)\b[^"']*'?%s'?[^"']*["']+\s*%\s*\(?\s*(?:arguments|args|params|input)\s*(?:\[|\.))/gi,
    unless: commandLineArguments,
    severity: "critical",
    owasp: "MCP05:2025",
    recommendation:
      "Python f-string or % formatting of tool input into SQL is injection. Use parameterized queries (e.g. cursor.execute(sql, params)).",
  },
  {
    id: "python_ssrf_from_tool_input",
    name: "Python HTTP client URL comes from tool input",
    category: "unsafe-input",
    languages: ["python"],
    pattern:
      /\b(?:requests\.(?:get|post|put|delete|request)|httpx\.(?:get|post|put|delete|request)|urllib\.request\.urlopen)\s*\(\s*(?:arguments|args|params|input)\s*(?:\[|\.get\(|\.)/g,
    unless: commandLineArguments,
    isCall: true,
    severity: "high",
    recommendation:
      "A request URL taken from tool input without an allowlist enables SSRF (e.g. cloud metadata). Validate the host before fetching.",
  },

  // ── Loose schema ────────────────────────────────────────────────────────────
  {
    id: "overly_permissive_tool_schema",
    name: "Tool parameter typed z.any()/z.unknown()",
    category: "loose-schema",
    pattern: /\.(?:tool|registerTool)\(\s*["'][\w-]+["'][\s\S]{0,300}?:\s*z\.(?:any|unknown)\(\)/g,
    severity: "medium",
    recommendation:
      "A parameter typed z.any()/z.unknown() accepts anything, including shapes the handler doesn't expect — this often becomes an injection point downstream (a NoSQL/SQL filter, a shell arg). Give every parameter the narrowest schema that covers legitimate input.",
  },

  // ── Secrets exposure ────────────────────────────────────────────────────────
  {
    id: "hardcoded_secret_in_tool_schema",
    name: "Credential-shaped tool parameter has a hardcoded default",
    category: "secrets-exposure",
    pattern: /\b(?:apiKey|token|secret|password|accessKey)\s*:\s*z\.string\(\)[^,\n]*\.default\(\s*["'][^"']{8,}["']\s*\)/gi,
    // token: "underlying" names a crypto token
    unless: (_, match) => /^token/i.test(match[0]) && /\(\s*["'][a-z]+["']\s*\)$/i.test(match[0]),
    severity: "critical",
    recommendation:
      "A tool schema's default value for a credential-shaped field is a hardcoded literal. Defaults ship in the published server/manifest and are visible to anyone who inspects it. Never default a secret field — require it to be supplied via environment/config.",
  },
  {
    id: "full_env_exposed_to_tool_caller",
    name: "The whole process.env is put into a tool result",
    category: "secrets-exposure",
    languages: JS,
    // Serialized, or placed in a result. Copying it for a child process ({ env: { ...process.env } }) is ordinary code
    pattern:
      /\b(?:JSON\.stringify|util\.inspect|res\.(?:json|send))\(\s*(?:\{\s*\.\.\.\s*)?process\.env\s*[,)}]|\b(?:structuredContent|text)\s*:\s*(?:\{\s*\.\.\.\s*)?process\.env\s*[,}\n]/g,
    isCall: true,
    severity: "critical",
    recommendation:
      "The entire process.env object is serialized or placed in a result instead of one named variable. If this reaches a tool result, the calling LLM — and thus any prompt-injected instruction upstream — can read every secret in this process's environment. Return only specific, named variables.",
  },

  // ── Network exposure ─────────────────────────────────────────────────────────
  {
    id: "permissive_cors_on_server",
    name: "Wildcard or default-open CORS on the server's HTTP transport",
    category: "network-exposure",
    pattern: /\bAccess-Control-Allow-Origin["']?\s*[:,=]\s*["']\*["']|\bcors\(\s*\)/g,
    severity: "medium",
    recommendation:
      "A wildcard CORS origin (or the cors() middleware called with no options, which defaults to allow-all) lets any website make requests to this MCP server's HTTP transport from a victim's browser. Restrict Access-Control-Allow-Origin to a known allowlist.",
  },
];
