import { guardedFetch } from "@guardbee/guard-core";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import type { ConnectionTarget, ToolSnapshot } from "./types.js";

export interface LiveServerInfo {
  serverInfo?: { name: string; version: string };
  tools: ToolSnapshot[];
}

export interface PromptSnapshot {
  name: string;
  title?: string;
  description?: string;
  arguments?: Array<{ name: string; description?: string; required?: boolean }>;
}

export interface ResourceTemplateSnapshot {
  name: string;
  uriTemplate: string;
  title?: string;
  description?: string;
  mimeType?: string;
}

export interface ResourceSnapshot {
  name: string;
  uri: string;
  title?: string;
  description?: string;
  mimeType?: string;
}

export interface LiveServerListing extends LiveServerInfo {
  prompts: PromptSnapshot[];
  resourceTemplates: ResourceTemplateSnapshot[];
  /** Concrete resources. Empty unless `resources: true` was passed, because a server can expose thousands. */
  resources: ResourceSnapshot[];
}

export interface ListOptions {
  /** Per-request timeout. Default 15000. */
  timeoutMs?: number;
  /** Also call `resources/list`. Off by default. */
  resources?: boolean;
}

/** Upper bound on pages followed per list, so a server that never ends a cursor chain cannot hang the caller. */
const MAX_PAGES = 100;

/**
 * Connects to a target MCP server (spawning it over stdio, or opening a
 * Streamable HTTP session) just long enough to call `tools/list`, then
 * disconnects. This is the same connection any MCP client makes — the point
 * isn't to sandbox the server, it's to read what it *currently* claims its
 * tools are, so it can be compared against what it claimed before.
 */
export async function connectAndListTools(target: ConnectionTarget, timeoutMs = 15000): Promise<LiveServerInfo> {
  const { serverInfo, tools } = await listLive(target, { timeoutMs }, false);
  return { serverInfo, tools };
}

/**
 * Like {@link connectAndListTools}, and also reads `prompts/list` and
 * `resources/templates/list`. `resources/list` is read only with
 * `options.resources`. A capability the server does not advertise, or a
 * method it rejects as unknown, yields an empty list without an error.
 */
export async function connectAndList(target: ConnectionTarget, options: ListOptions = {}): Promise<LiveServerListing> {
  return listLive(target, options, true);
}

async function listLive(target: ConnectionTarget, options: ListOptions, extended: boolean): Promise<LiveServerListing> {
  const timeoutMs = options.timeoutMs ?? 15000;
  const client = new Client(
    { name: "guardbee-rug-pull-detector", version: "0.1.0" },
    // Ask for 2026-07-28 first, fall back to the 2025 handshake: a scan reads servers of either revision
    { capabilities: {}, versionNegotiation: { mode: "auto" } },
  );
  const transport =
    target.type === "stdio"
      ? new StdioClientTransport({ command: target.command, args: target.args, env: target.env, cwd: target.cwd })
      : new StreamableHTTPClientTransport(new URL(target.url), target.egress ? { fetch: guardedFetch(target.egress) } : undefined);

  try {
    await withTimeout(client.connect(transport), timeoutMs, "Connecting to the server");
    const serverVersion = client.getServerVersion();
    const capabilities = client.getServerCapabilities() ?? {};
    const tools = await paged(timeoutMs, "Listing tools", (cursor) => client.listTools(cursor ? { cursor } : undefined), (r) => r.tools);

    const prompts = extended && capabilities.prompts
      ? await optionalList(timeoutMs, "Listing prompts", (cursor) => client.listPrompts(cursor ? { cursor } : undefined), (r) => r.prompts)
      : [];
    const resources = extended && capabilities.resources && options.resources
      ? await optionalList(timeoutMs, "Listing resources", (cursor) => client.listResources(cursor ? { cursor } : undefined), (r) => r.resources)
      : [];
    const templates = extended && capabilities.resources
      ? await optionalList(timeoutMs, "Listing resource templates", (cursor) => client.listResourceTemplates(cursor ? { cursor } : undefined), (r) => r.resourceTemplates)
      : [];

    return {
      serverInfo: serverVersion ? { name: serverVersion.name, version: serverVersion.version } : undefined,
      tools: tools.map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
        outputSchema: t.outputSchema,
        annotations: t.annotations,
      })),
      prompts: prompts.map((p) => ({
        name: p.name,
        ...(p.title !== undefined ? { title: p.title } : {}),
        ...(p.description !== undefined ? { description: p.description } : {}),
        ...(p.arguments ? { arguments: p.arguments.map((a) => ({ name: a.name, description: a.description, required: a.required })) } : {}),
      })),
      resourceTemplates: templates.map((t) => ({
        name: t.name,
        uriTemplate: t.uriTemplate,
        ...(t.title !== undefined ? { title: t.title } : {}),
        ...(t.description !== undefined ? { description: t.description } : {}),
        ...(t.mimeType !== undefined ? { mimeType: t.mimeType } : {}),
      })),
      resources: resources.map((r) => ({
        name: r.name,
        uri: r.uri,
        ...(r.title !== undefined ? { title: r.title } : {}),
        ...(r.description !== undefined ? { description: r.description } : {}),
        ...(r.mimeType !== undefined ? { mimeType: r.mimeType } : {}),
      })),
    };
  } finally {
    await client.close().catch(() => {});
  }
}

/** Follows `nextCursor` until the server stops returning one. */
async function paged<R extends { nextCursor?: string }, T>(
  timeoutMs: number,
  what: string,
  fetchPage: (cursor?: string) => Promise<R>,
  items: (page: R) => T[],
): Promise<T[]> {
  const all: T[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await withTimeout(fetchPage(cursor), timeoutMs, what);
    all.push(...items(result));
    cursor = result.nextCursor;
    if (!cursor) break;
  }
  return all;
}

const METHOD_NOT_FOUND = -32601;

/** A list the server may not implement even though it advertised the capability: "method not found" means empty. */
async function optionalList<R extends { nextCursor?: string }, T>(
  timeoutMs: number,
  what: string,
  fetchPage: (cursor?: string) => Promise<R>,
  items: (page: R) => T[],
): Promise<T[]> {
  try {
    return await paged(timeoutMs, what, fetchPage, items);
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code === METHOD_NOT_FOUND) return [];
    throw err;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`${what} timed out after ${ms}ms`)), ms)),
  ]);
}
