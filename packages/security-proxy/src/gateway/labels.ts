import { classifyTool, type Capability } from "@guardbee/guard-core";

/** The three legs of the lethal trifecta, plus destructive tools. */
export type Label = "untrusted" | "sensitive" | "egress" | "destructive";

export const LABELS = ["untrusted", "sensitive", "egress", "destructive"] as const;

const FROM_CAPABILITY: Record<Capability, Label> = {
  "untrusted-content": "untrusted",
  "sensitive-data": "sensitive",
  exfiltration: "egress",
  destructive: "destructive",
};

/** A parameter that holds an address the tool will contact: url, target_url, pageUrl, uri, endpoint. */
const ADDRESS_PARAM = /(?:^|[_-])(?:url|uri|href|endpoint)s?$|(?:[a-z0-9])(?:Url|URL|Uri|URI|Href|Endpoint)s?$/;

/** Names of web tools, for when the schema is not known (agent hooks). */
const WEB_TOOL = /^(?:web[_-]?)?(?:fetch|scrape|crawl|browse|navigate)$|(?:fetch|scrape|crawl|browse|open|visit|navigate|read|get|download)[_-]?(?:to[_-]?)?(?:url|uri|website|webpage)s?(?![a-z])/i;

const READ_VERBS = new Set(["get", "list", "read", "search", "find", "view", "fetch", "show", "describe", "count", "query"]);
const WRITE_VERBS = new Set(["create", "add", "update", "edit", "write", "reply", "submit", "open", "append", "comment", "share", "put"]);
/** Things other people read once they are written. */
const SHARED_THINGS = new Set(["issue", "ticket", "comment", "discussion", "gist", "event", "invite", "invitation", "review", "release", "wiki", "pr"]);

/** create_issue, addIssueComment → lower-case singular words. */
const wordsOf = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((word) => word.replace(/s$/, ""));

/** Whether a schema has a parameter holding an address, at any depth. */
function takesAddress(schema: unknown, depth = 0): boolean {
  if (typeof schema !== "object" || schema === null || depth > 8) return false;
  if (Array.isArray(schema)) return schema.some((item) => takesAddress(item, depth + 1));
  const node = schema as Record<string, unknown>;
  if (node["format"] === "uri" || node["format"] === "url") return true;
  const properties = node["properties"];
  if (typeof properties === "object" && properties !== null) {
    for (const [name, value] of Object.entries(properties)) if (ADDRESS_PARAM.test(name) || takesAddress(value, depth + 1)) return true;
  }
  return ["items", "anyOf", "oneOf", "allOf", "$defs", "definitions"].some((key) => {
    const child = node[key];
    return key === "$defs" || key === "definitions" ? takesAddress(Object.values((child as object | undefined) ?? {}), depth + 1) : takesAddress(child, depth + 1);
  });
}

/**
 * Ways out that the capability rules, written for auditing a catalog, leave
 * to the reader: a request to an address the caller chooses carries data in
 * the address itself, and an issue, a comment or an invitation is read by others.
 */
function sendsOut(tool: { name: string; inputSchema?: unknown }): boolean {
  if (WEB_TOOL.test(tool.name) || takesAddress(tool.inputSchema)) return true;
  const words = wordsOf(tool.name);
  if (words.some((word) => READ_VERBS.has(word)) || !words.some((word) => WRITE_VERBS.has(word))) return false;
  if (words.some((word) => SHARED_THINGS.has(word))) return true;
  // A file written to a repository, not to the local disk
  const schema = tool.inputSchema as { properties?: Record<string, unknown> } | undefined;
  return words.includes("file") && ["repo", "repository", "project_id"].some((key) => schema?.properties?.[key] !== undefined);
}

/**
 * Heuristic labels from the tool's name, description and schema: the rules of
 * toxic-flow-auditor, plus the ways out that matter when a call really runs.
 */
export function labelTool(tool: { name: string; description?: string; inputSchema?: unknown }): Label[] {
  const labels = classifyTool(tool).map((capability) => FROM_CAPABILITY[capability]);
  if (!labels.includes("egress") && sendsOut(tool)) labels.push("egress");
  return labels;
}
