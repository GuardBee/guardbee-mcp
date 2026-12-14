import { createHash } from "node:crypto";

/**
 * The parts of an MCP tool definition a caller relies on when it decides to
 * trust the tool. Shared by mcp-rug-pull-detector baselines and the proxy's
 * persistent pins, so a baseline taken in CI can seed the proxy.
 */
export interface ToolDefinition {
  name: string;
  description?: string;
  inputSchema?: unknown;
  outputSchema?: unknown;
  annotations?: unknown;
}

/**
 * Deep-sorts object keys so JSON.stringify gives the same bytes whatever the
 * key order. Array order is kept, because it carries meaning in launch
 * arguments and enum values. Every hash in this module and the lock file's
 * bytes come from it.
 */
export function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    // fromEntries defines own properties: assigning a "__proto__" key, which JSON.parse makes an own one, would set the prototype and drop it from the hash
    return Object.fromEntries(Object.keys(record).sort().map((key) => [key, canonicalize(record[key])]));
  }
  return value;
}

/** `JSON.stringify(canonicalize(value))`: compact, the input of every definition hash. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

/** The definition as it is hashed and stored: missing fields as null. */
export function toolSnapshot(tool: ToolDefinition): ToolDefinition {
  return {
    name: tool.name,
    ...(tool.description !== undefined ? { description: tool.description } : {}),
    ...(tool.inputSchema !== undefined ? { inputSchema: tool.inputSchema } : {}),
    ...(tool.outputSchema !== undefined ? { outputSchema: tool.outputSchema } : {}),
    ...(tool.annotations !== undefined ? { annotations: tool.annotations } : {}),
  };
}

/**
 * SHA-256 of name, description, input/output schema and annotations. A server
 * flipping `destructiveHint` to look safer changes what a caller authorises as
 * much as a rewritten description does, so both change the hash.
 */
export function hashToolDefinition(tool: ToolDefinition): string {
  const canonical = canonicalJson({
    name: tool.name,
    description: tool.description ?? null,
    inputSchema: tool.inputSchema ?? null,
    outputSchema: tool.outputSchema ?? null,
    annotations: tool.annotations ?? null,
  });
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

const sha256Hex = (value: unknown) => createHash("sha256").update(canonicalJson(value), "utf8").digest("hex");

/** An MCP prompt as `prompts/list` returns it, reduced to what a caller trusts. */
export interface PromptDefinition {
  name: string;
  title?: string;
  description?: string;
  /** The prompt's arguments as listed: `{ name, description?, required? }` entries, in their order. */
  arguments?: unknown;
}

/** The prompt as it is hashed and stored: only the hashed fields, absent ones left out. */
export function promptSnapshot(prompt: PromptDefinition): PromptDefinition {
  return {
    name: prompt.name,
    ...(prompt.title !== undefined ? { title: prompt.title } : {}),
    ...(prompt.description !== undefined ? { description: prompt.description } : {}),
    ...(prompt.arguments !== undefined ? { arguments: prompt.arguments } : {}),
  };
}

/**
 * Hex SHA-256 of a prompt's name, title, description and arguments, over
 * canonical JSON with absent fields as null. A prompt's text reaches the model
 * as written, so a rewritten description is as much a change as a new argument.
 */
export function hashPromptDefinition(prompt: PromptDefinition): string {
  return sha256Hex({
    name: prompt.name,
    title: prompt.title ?? null,
    description: prompt.description ?? null,
    arguments: prompt.arguments ?? null,
  });
}

/** An MCP resource template as `resources/templates/list` returns it, reduced to what a caller trusts. */
export interface ResourceTemplateDefinition {
  uriTemplate: string;
  name?: string;
  title?: string;
  description?: string;
  mimeType?: string;
}

/** The resource template as it is hashed and stored: only the hashed fields, absent ones left out. */
export function resourceTemplateSnapshot(template: ResourceTemplateDefinition): ResourceTemplateDefinition {
  return {
    uriTemplate: template.uriTemplate,
    ...(template.name !== undefined ? { name: template.name } : {}),
    ...(template.title !== undefined ? { title: template.title } : {}),
    ...(template.description !== undefined ? { description: template.description } : {}),
    ...(template.mimeType !== undefined ? { mimeType: template.mimeType } : {}),
  };
}

/** Hex SHA-256 of a resource template's URI template, name, title, description and MIME type; absent fields as null. */
export function hashResourceTemplate(template: ResourceTemplateDefinition): string {
  return sha256Hex({
    uriTemplate: template.uriTemplate,
    name: template.name ?? null,
    title: template.title ?? null,
    description: template.description ?? null,
    mimeType: template.mimeType ?? null,
  });
}

/** A concrete MCP resource as `resources/list` returns it, reduced to what a caller trusts. */
export interface ResourceDefinition {
  uri: string;
  name?: string;
  title?: string;
  description?: string;
  mimeType?: string;
}

/** The resource as it is hashed and stored: only the hashed fields, absent ones left out. */
export function resourceSnapshot(resource: ResourceDefinition): ResourceDefinition {
  return {
    uri: resource.uri,
    ...(resource.name !== undefined ? { name: resource.name } : {}),
    ...(resource.title !== undefined ? { title: resource.title } : {}),
    ...(resource.description !== undefined ? { description: resource.description } : {}),
    ...(resource.mimeType !== undefined ? { mimeType: resource.mimeType } : {}),
  };
}

/** Hex SHA-256 of a resource's URI, name, title, description and MIME type; absent fields as null. */
export function hashResourceDefinition(resource: ResourceDefinition): string {
  return sha256Hex({
    uri: resource.uri,
    name: resource.name ?? null,
    title: resource.title ?? null,
    description: resource.description ?? null,
    mimeType: resource.mimeType ?? null,
  });
}
