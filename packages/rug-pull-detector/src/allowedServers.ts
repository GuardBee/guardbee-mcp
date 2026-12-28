import { readFileSync } from "fs";
import type { ConnectionTarget } from "./types.js";

/** Names the MCP config file whose local servers the MCP tools may start. Set by whoever sets up this server. */
export const ALLOWED_CONFIG_ENV = "GUARDBEE_RUG_PULL_CONFIG";

type StdioTarget = Extract<ConnectionTarget, { type: "stdio" }>;
type HttpTarget = Extract<ConnectionTarget, { type: "http" }>;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/** The entries of an `mcpServers` config. */
function configEntries(file: string): Record<string, unknown>[] {
  let root: unknown;
  try {
    root = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    // The parser's message quotes the file, which can hold secrets
    throw new Error(`The file named in ${ALLOWED_CONFIG_ENV} could not be read as JSON`);
  }
  return Object.values(asRecord(asRecord(root)?.mcpServers) ?? {}).map(asRecord).filter((entry) => entry !== null);
}

/** The local servers of the config. An entry with a field of the wrong type is left out. */
function configuredServers(file: string): StdioTarget[] {
  const servers: StdioTarget[] = [];
  for (const entry of configEntries(file)) {
    if (typeof entry.command !== "string") continue;
    const args = entry.args ?? [];
    if (!Array.isArray(args) || !args.every((arg): arg is string => typeof arg === "string")) continue;
    const env = entry.env === undefined ? undefined : asRecord(entry.env);
    if (env === null || (env && !Object.values(env).every((item) => typeof item === "string"))) continue;
    if (entry.cwd !== undefined && typeof entry.cwd !== "string") continue;
    servers.push({ type: "stdio", command: entry.command, args, env: env as Record<string, string> | undefined, cwd: entry.cwd });
  }
  return servers;
}

/**
 * The target to start for a command an MCP client asked for. A tool argument
 * can come from a prompt injection or an untrusted client, so it only selects
 * a server the config already has; the environment and working directory are
 * always the config's. Throws when nothing matches.
 */
export function allowedStdioTarget(
  requested: { command: string; args?: string[]; env?: Record<string, string>; cwd?: string },
  file = process.env[ALLOWED_CONFIG_ENV],
): StdioTarget {
  if (!file) {
    throw new Error(
      `Starting a local server from this tool is off. Set ${ALLOWED_CONFIG_ENV} to your MCP config file to allow the servers in it, or run: npx @guardbee/mcp-rug-pull-detector check --config=<file> --server=<name>`,
    );
  }
  if (requested.env !== undefined || requested.cwd !== undefined) {
    throw new Error(`Leave out env and cwd: they are taken from the file named in ${ALLOWED_CONFIG_ENV}`);
  }
  const args = requested.args ?? [];
  const matches = configuredServers(file).filter(
    (server) => server.command === requested.command && server.args!.length === args.length && server.args!.every((arg, i) => arg === args[i]),
  );
  if (matches.length === 0) throw new Error(`This command is not in the file named in ${ALLOWED_CONFIG_ENV}, so it was not started`);
  if (new Set(matches.map((server) => JSON.stringify([server.env, server.cwd]))).size > 1) {
    throw new Error(`The file named in ${ALLOWED_CONFIG_ENV} has this command more than once with different env or cwd. Check it with the CLI and --server=<name>`);
  }
  return matches[0]!;
}

/**
 * The target for a URL an MCP client asked for. Loopback and private addresses
 * are refused unless the config has this exact URL: a caller could otherwise
 * use this server to reach the network it runs in. Link-local addresses, where
 * cloud metadata answers, are refused either way. The address is checked when
 * the connection is made, so a public name that resolves to a private address
 * is refused too.
 */
export function allowedHttpTarget(url: string, file = process.env[ALLOWED_CONFIG_ENV]): HttpTarget {
  const configured = file ? configEntries(file).some((entry) => entry.url === url) : false;
  return { type: "http", url, egress: { mode: "open", blockPrivate: !configured } };
}
