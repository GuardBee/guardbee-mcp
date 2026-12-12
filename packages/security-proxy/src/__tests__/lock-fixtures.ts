import {
  LOCKFILE_GENERATOR,
  LOCKFILE_VERSION,
  lockConfigDigest,
  lockPrompts,
  lockServerId,
  lockTools,
  serializeLockFile,
  type LockFile,
  type LockedServer,
  type PromptDefinition,
  type ToolDefinition,
} from "@guardbee/guard-core";

/** One stdio entry as `guardbee lock` would write it for a proxy upstream; `extra` replaces any field. */
export function lockedEntry(
  name: string,
  definitions: { tools?: readonly ToolDefinition[]; prompts?: readonly PromptDefinition[] } = {},
  extra: Partial<LockedServer> = {},
  source = "guardbee-proxy.yaml",
): LockedServer {
  const command = extra.config?.command ?? "node";
  const args = extra.config?.args ?? ["server.mjs"];
  return {
    source,
    name,
    transport: "stdio",
    config: { command, args, envKeys: [], headerKeys: [], digest: lockConfigDigest({ transport: "stdio", command, args }) },
    artifact: { ecosystem: "local" },
    live: definitions.tools ? { status: "listed" } : { status: "skipped", reason: "live-off" },
    ...(definitions.tools ? { tools: lockTools(definitions.tools) } : {}),
    ...(definitions.prompts ? { prompts: lockPrompts(definitions.prompts) } : {}),
    ...extra,
  };
}

/** The bytes of a lock file holding these entries. */
export function lockText(...entries: LockedServer[]): string {
  const lock: LockFile = {
    lockfileVersion: LOCKFILE_VERSION,
    generator: LOCKFILE_GENERATOR,
    sources: [...new Set(entries.map((e) => e.source))].map((path) => ({ path, client: "guardbee-proxy" })),
    servers: Object.fromEntries(entries.map((e) => [lockServerId(e.source, e.name), e])),
  };
  return serializeLockFile(lock);
}
