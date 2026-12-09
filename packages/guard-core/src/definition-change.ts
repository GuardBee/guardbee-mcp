import { canonicalJson } from "./tool-hash.js";

/**
 * How a changed MCP definition is put into words for the person deciding
 * whether to trust it: the proxy's approval prompt, its audit events and
 * `guardbee lock verify` say it the same way.
 */

/** The kinds of definition a server lists, as they are named in messages. */
export type DefinitionKind = "tool" | "prompt" | "resource template" | "resource";

/**
 * One difference between a trusted definition and the one a server lists now.
 * `name` is the key the definition is tracked by: a tool or prompt name, a
 * resource template's URI template, a resource's URI.
 */
export type DefinitionChange<T extends { description?: string }> =
  | { kind: "added"; name: string; current: T }
  | { kind: "removed"; name: string; trusted: T }
  | { kind: "changed"; name: string; trusted: T; current: T };

export interface DescribeDefinitionOptions {
  /** What the definition is; default `tool`. */
  definition?: DefinitionKind;
  /**
   * When the trusted definition was approved, as the reader should see it.
   * Given, a change reads `changed since it was approved (<approvedAt>)`;
   * otherwise only `changed`.
   */
  approvedAt?: string;
}

/** The longest text `clip` keeps. */
export const CLIP_LENGTH = 400;

/**
 * Text from a server, cut for display: at most `max` characters, then a note
 * of how many were left out. `undefined` reads `(none)`.
 */
export function clip(text: string | undefined, max: number = CLIP_LENGTH): string {
  if (text === undefined) return "(none)";
  return text.length > max ? `${text.slice(0, max)}… (${text.length - max} more characters)` : text;
}

/** The fields compared per kind, in the order a message lists them. The key field is left out: it is the same on both sides. */
const FIELDS: Record<DefinitionKind, readonly string[]> = {
  tool: ["description", "inputSchema", "outputSchema", "annotations"],
  prompt: ["title", "description", "arguments"],
  "resource template": ["name", "title", "description", "mimeType"],
  resource: ["name", "title", "description", "mimeType"],
};

/**
 * The fields that differ between two snapshots of a definition, in message
 * order. Values are compared as canonical JSON, so a schema whose keys only
 * moved is not reported.
 */
export function changedDefinitionFields(trusted: object, current: object, definition: DefinitionKind = "tool"): string[] {
  const field = (snapshot: object, name: string) => canonicalJson((snapshot as Record<string, unknown>)[name] ?? null);
  return FIELDS[definition].filter((name) => field(trusted, name) !== field(current, name));
}

const capitalized = (text: string) => `${text[0]!.toUpperCase()}${text.slice(1)}`;

/**
 * A change in words. The first line says what happened and, for a change,
 * which fields differ; a changed description follows as `was:` and `now:`
 * lines, each cut with `clip`. Text from the server is quoted as it is:
 * escaping it for a terminal or a CI log is the caller's job.
 */
export function describeDefinitionChange<T extends { description?: string }>(change: DefinitionChange<T>, options: DescribeDefinitionOptions = {}): string {
  const definition = options.definition ?? "tool";
  if (change.kind === "added") return `New ${definition} "${change.name}": ${clip(change.current.description)}`;
  if (change.kind === "removed") return `${capitalized(definition)} "${change.name}" is gone`;
  const fields = changedDefinitionFields(change.trusted, change.current, definition);
  const since = options.approvedAt === undefined ? "" : ` since it was approved (${options.approvedAt})`;
  const lines = [`${capitalized(definition)} "${change.name}" changed${since}: ${fields.join(", ")}`];
  if (fields.includes("description")) lines.push(`was: ${clip(change.trusted.description)}`, `now: ${clip(change.current.description)}`);
  return lines.join("\n");
}
