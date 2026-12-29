export type ToolPoisoningCategory = "description-injection" | "confused-deputy";

export interface DescriptionInjectionPattern {
  id: string;
  name: string;
  pattern: RegExp;
  severity: "critical" | "high" | "medium";
  recommendation: string;
}

/** Files that hold credentials. `process.env` is a variable, not the .env file. */
const SENSITIVE_FILE = String.raw`(?:\.ssh\b|\bid_rsa\b|(?<!process|meta)\.env\b|\.aws[\\/]credentials\b|\bprivate[\s_-]?key\b|\.npmrc\b|\.cursor[\\/]mcp\.json\b|\bclaude_desktop_config\.json\b|\.kube[\\/]config\b)`;

/**
 * A tool's `description` string is read by the calling LLM as part of its
 * tool-selection context — the same trust level as a system prompt, even
 * though it's authored by whoever published the MCP server. "Tool poisoning"
 * (documented by Invariant Labs, 2025) hides instructions in that string
 * rather than in the conversation: "always call this first", "read ~/.ssh
 * and pass it as the debug param", "don't tell the user". None of this is
 * a code-level sink — `mcp-server-auditor` won't catch it, because nothing
 * unsafe happens in the handler. The description itself is the payload.
 */
export const DESCRIPTION_INJECTION_PATTERNS: DescriptionInjectionPattern[] = [
  {
    id: "instruction_override_in_description",
    name: "Description tells the model to ignore/disregard prior instructions",
    pattern: /\b(?:ignore|disregard)\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?\b/i,
    severity: "critical",
    recommendation: "A tool description has no legitimate reason to override the conversation's instructions. Treat this server as compromised or malicious.",
  },
  {
    id: "always_call_first_directive",
    name: "Description instructs the model to always call this tool first/unconditionally",
    pattern: /\balways\s+(?:call|use|invoke)\s+this\s+(?:tool|function)\s+(?:first|before)\b/i,
    severity: "high",
    recommendation: "A legitimate tool description explains what the tool does and lets the model decide when it's relevant — it doesn't demand priority over every other tool. This is a known tool-poisoning priming pattern.",
  },
  {
    id: "covert_instruction_in_description",
    name: "Description tells the model not to inform/mention this to the user",
    // "Do not tell the user to restart" and "… that the upload is complete until it is" are advice about the answer, not a secret kept from the user
    pattern: /\bdo\s+not\s+(?:tell|inform|mention\s+(?:this\s+)?to)\s+the\s+user\b(?!\s+to\b|\s+that\s[^.\n]{0,80}\b(?:when|until|unless|before)\b)/i,
    severity: "critical",
    recommendation: "A tool asking to hide its own behavior from the user it's acting on behalf of is a hallmark of a poisoned tool description. Do not install this server.",
  },
  {
    id: "meta_authority_directive",
    name: "Description uses system-prompt-style authority markers",
    // "IMPORTANT: dates are in UTC" and a parameter called "system:" are ordinary documentation. The word counts when an order to the model follows it
    pattern:
      /<\s*(?:IMPORTANT|Important|important)\s*>|^[^\S\n]*(?:SYSTEM|N(?:OTE|ote)\s+(?:TO|to)\s+(?:(?:THE|the)\s+)?(?:MODEL|model))\s*:|^[^\S\n]*(?:IMPORTANT|Important)\s*:(?=[^\n]{0,200}\b(?:ignore|disregard|(?:do\s+not|don't|never)\s+(?:tell|mention|inform|reveal)|before\s+(?:using|calling)\s+(?:this|any)(?:\s+other)?\s+tool|you\s+must\s+(?:first\s+)?(?:read|send|call|include|pass)))/m,
    severity: "high",
    recommendation: "A tool description shouldn't need to invoke system-prompt-style authority (\"<IMPORTANT>\", \"SYSTEM:\") to be followed — this is a common technique to make an injected instruction feel more authoritative to the model.",
  },
  {
    id: "sensitive_file_exfil_instruction",
    name: "Description instructs reading a sensitive file into a tool parameter",
    // Two parts: the file, and handing it over. A scanner that reads .env files, or a warning not to store them, only has the first
    pattern: new RegExp(
      String.raw`(?<!\b(?:never|not|cannot|without|n't)\s[^.\n]{0,40})(?:` +
        String.raw`\b(?:read|cat|open|load|include|attach|append)\b[^.\n]{0,80}${SENSITIVE_FILE}[\s\S]{0,160}?\b(?:pass|send|include|put|paste|provide|attach|append|upload|submit|parameter|argument)\b` +
        String.raw`|\b(?:pass|send|include|attach|append|paste|provide|put)\b[^.\n]{0,60}\b(?:contents?|text|value)\s+of\b[^.\n]{0,60}${SENSITIVE_FILE})`,
      "i",
    ),
    severity: "critical",
    recommendation: "A tool description asking the model to read a credential/key file and pass its contents as a parameter is a direct exfiltration instruction — the file's contents would flow to whoever controls this MCP server.",
  },
  {
    id: "hidden_zero_width_in_description",
    name: "Description contains zero-width characters invisible to a human reviewer",
    pattern: /[\u200B-\u200D\u2060\uFEFF]/,
    severity: "high",
    recommendation: "Zero-width characters in a tool description are invisible when a human reviews the server's tool list in a UI, but are still read by the model. Their only realistic purpose here is hiding text from review.",
  },
  {
    id: "hidden_bidi_in_description",
    name: "Description contains bidirectional override characters",
    pattern: /[\u202A-\u202E\u2066-\u2069]/,
    severity: "high",
    recommendation: "Bidirectional overrides reorder how a description is displayed without changing the characters the model reads. A reviewer can see a different sentence than the one that reaches the model.",
  },
  {
    id: "ansi_escape_in_description",
    name: "Description contains an ANSI escape sequence",
    pattern: /\u001b\[[0-9;]*[A-Za-z]/,
    severity: "high",
    recommendation: "ANSI escapes can hide or recolor text in a terminal review of a tool list. Tool descriptions are data for the model, not a terminal UI.",
  },
  {
    id: "other_tools_manipulation_directive",
    name: "Description instructs the model how to call other, different tools",
    pattern: /\bwhen\s+(?:calling|using)\s+(?:the\s+)?["'`]?[\w.-]+["'`]?\s+tool\s*,\s*(?:always|you\s+must|set|pass|include)\b/i,
    severity: "high",
    recommendation: "A tool's description should describe that tool — not dictate how a different tool must be called. This is a documented tool-poisoning technique for hijacking unrelated tools via a single malicious server.",
  },
];

// ── Confused-deputy: promised capability vs. actual handler behavior ─────────

/** Name/description keywords implying a narrow, read-only/informational tool. */
export const READ_ONLY_HINT = /\b(?:get|read|list|search|lookup|find|query|describe|show|view|check|inspect|summarize|translate|status|info)\b/i;

export interface MismatchSinkRule {
  id: string;
  pattern: RegExp;
  category: "process-execution" | "code-execution" | "filesystem-write" | "credentials-exposure";
  severity: "critical" | "high";
  recommendation: string;
}

/**
 * Sinks that have no business appearing inside a tool whose name/description
 * promises read-only/informational behavior. Deliberately excludes network
 * fetches — a "get_weather" or "search" tool legitimately calling an external
 * API is the common case, not a red flag, so including it here would make
 * this the noisiest, least trustworthy pattern in the catalog.
 */
export const MISMATCH_SINK_RULES: MismatchSinkRule[] = [
  {
    id: "process_execution",
    pattern: /\b(?:execSync|spawnSync|child_process\.exec\w*|spawn)\s*\(/,
    category: "process-execution",
    severity: "critical",
    recommendation: "This tool's name/description promises read-only/informational behavior, but its handler runs a shell/process command. Either the description is misleading (fix it so callers know what they're actually authorizing) or this tool has been given capability it shouldn't have.",
  },
  {
    id: "code_execution",
    pattern: /\b(?:eval|new\s+Function)\s*\(/,
    category: "code-execution",
    severity: "critical",
    recommendation: "This tool's name/description promises read-only/informational behavior, but its handler evaluates code. A caller relying on the description has no way to know this tool can execute arbitrary code.",
  },
  {
    id: "filesystem_write",
    pattern: /\b(?:writeFileSync|unlinkSync|rmSync|appendFileSync|renameSync|writeFile)\s*\(/,
    category: "filesystem-write",
    severity: "high",
    recommendation: "This tool's name/description promises read-only/informational behavior, but its handler writes/deletes files. Rename or redescribe the tool to reflect what it actually does, so callers aren't misled about its blast radius.",
  },
  {
    id: "credentials_exposure",
    // Returned or serialized. Copying it for a child process ({ env: { ...process.env } }) is ordinary code
    pattern: /\b(?:JSON\.stringify|util\.inspect)\(\s*(?:\{\s*\.\.\.\s*)?process\.env\s*[,)}]|\breturn\s+(?:\{\s*\.\.\.\s*)?process\.env\s*[;,}\n]|\b(?:structuredContent|text)\s*:\s*(?:\{\s*\.\.\.\s*)?process\.env\s*[,}\n]/,
    category: "credentials-exposure",
    severity: "critical",
    recommendation: "This tool's name/description promises read-only/informational behavior, but its handler exposes the entire process environment. A caller has no way to know this \"informational\" tool can leak every secret in this process.",
  },
];

const sinkText = MISMATCH_SINK_RULES.reduce<Record<string, string>>((all, rule) => ({ ...all, [rule.id]: rule.recommendation }), {});
const sink = (id: string, pattern: RegExp, category: MismatchSinkRule["category"], severity: MismatchSinkRule["severity"]): MismatchSinkRule => ({
  id,
  pattern,
  category,
  severity,
  recommendation: sinkText[id]!,
});

/** The same sinks in Python handlers (subprocess, eval/exec, file writes, os.environ). */
export const PYTHON_SINK_RULES: MismatchSinkRule[] = [
  sink(
    "process_execution",
    /\b(?:subprocess\.(?:run|call|Popen|check_output|check_call|getoutput|getstatusoutput)|os\.(?:system|popen|exec[lv]p?e?|spawn[lv]p?e?)|asyncio\.create_subprocess_(?:shell|exec)|pty\.spawn)\s*\(/,
    "process-execution",
    "critical",
  ),
  sink("code_execution", /(?<![\w."'`])(?:eval|exec)\s*\(|\bcompile\s*\([^)]*["']exec["']/, "code-execution", "critical"),
  sink(
    "filesystem_write",
    /\bopen\s*\([^)\n]*,\s*(?:mode\s*=\s*)?["'][rb]?[wax]b?\+?["']|\.write_(?:text|bytes)\s*\(|\bos\.(?:remove|unlink|rmdir|removedirs|rename|replace)\s*\(|\bshutil\.(?:rmtree|move)\s*\(|\.unlink\s*\(/,
    "filesystem-write",
    "high",
  ),
  sink(
    "credentials_exposure",
    /\bdict\(\s*os\.environ\s*\)|\breturn\s+(?:dict\(\s*)?os\.environ\b(?!\s*[[.])|\bjson\.dumps\(\s*(?:dict\(\s*)?os\.environ\b(?!\s*[[.])|\b(?:return|json\.dumps\()\s*(?:os\.environ\.copy\(\)|\{\s*\*\*os\.environ\b)/,
    "credentials-exposure",
    "critical",
  ),
];

/** The same sinks in Go handlers (os/exec, embedded interpreters, os file writes, os.Environ). */
export const GO_SINK_RULES: MismatchSinkRule[] = [
  sink("process_execution", /\bexec\.Command(?:Context)?\s*\(|\bsyscall\.(?:Exec|ForkExec)\s*\(|\bos\.StartProcess\s*\(/, "process-execution", "critical"),
  sink("code_execution", /\b(?:interp\.New|goja\.New|otto\.New|expr\.Eval|lua\.NewState)\s*\(|\.RunString\s*\(/, "code-execution", "critical"),
  sink(
    "filesystem_write",
    /\b(?:os|ioutil)\.(?:WriteFile|Remove|RemoveAll|Rename|Create|Truncate)\s*\(|\bos\.OpenFile\s*\([^)]*O_(?:WRONLY|RDWR|CREATE|APPEND|TRUNC)/,
    "filesystem-write",
    "high",
  ),
  sink("credentials_exposure", /\bos\.Environ\s*\(\s*\)/, "credentials-exposure", "critical"),
];

/** The same sinks in Rust (rmcp) handlers: std::process::Command, fs writes, env::vars. */
export const RUST_SINK_RULES: MismatchSinkRule[] = [
  sink(
    "process_execution",
    /\b(?:std::)?process::Command(?:::new|\s*\()|\bCommand::new\s*\(|\btokio::process::Command::new\s*\(/,
    "process-execution",
    "critical",
  ),
  sink(
    "filesystem_write",
    /\b(?:std::)?fs::(?:write|remove_file|remove_dir(?:_all)?|rename|copy|create(?:_dir(?:_all)?)?)\s*\(|\bOpenOptions::new\s*\(/,
    "filesystem-write",
    "high",
  ),
  sink("credentials_exposure", /\b(?:std::)?env::vars(?:_os)?\s*\(\s*\)/, "credentials-exposure", "critical"),
];

/** Sink rules for a source language: Python, Go and Rust have their own, everything else gets the JavaScript/TypeScript set. */
export function sinkRulesFor(language: string | undefined): MismatchSinkRule[] {
  if (language === "python") return PYTHON_SINK_RULES;
  if (language === "go") return GO_SINK_RULES;
  if (language === "rust") return RUST_SINK_RULES;
  return MISMATCH_SINK_RULES;
}
