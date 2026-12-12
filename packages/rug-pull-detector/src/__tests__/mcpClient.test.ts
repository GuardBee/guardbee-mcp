import { describe, it, expect } from "vitest";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { getDefaultEnvironment } from "@modelcontextprotocol/client/stdio";
import { connectAndList, connectAndListTools } from "../mcpClient.js";
import type { ConnectionTarget } from "../types.js";

const fixture = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "listing-server.mjs");

function target(mode: "full" | "tools-only"): ConnectionTarget {
  return { type: "stdio", command: process.execPath, args: [fixture], env: { ...getDefaultEnvironment(), FIXTURE_MODE: mode } };
}

describe("connectAndList", () => {
  it("reads tools, prompts and resource templates, and leaves resources out by default", async () => {
    const live = await connectAndList(target("full"));
    expect(live.tools.map((t) => t.name)).toEqual(["ping"]);
    expect(live.prompts).toEqual([
      expect.objectContaining({ name: "summarize", description: "Summarize a document", arguments: [expect.objectContaining({ name: "topic" })] }),
    ]);
    expect(live.resourceTemplates).toEqual([
      expect.objectContaining({ name: "log", uriTemplate: "file:///logs/{name}", description: "A log file" }),
    ]);
    expect(live.resources).toEqual([]);
  }, 20000);

  it("reads concrete resources when asked", async () => {
    const live = await connectAndList(target("full"), { resources: true });
    expect(live.resources).toEqual([expect.objectContaining({ name: "readme", uri: "file:///readme", mimeType: "text/plain" })]);
  }, 20000);

  it("returns empty lists without an error when the server does not offer the capability", async () => {
    const live = await connectAndList(target("tools-only"), { resources: true });
    expect(live.tools).toHaveLength(1);
    expect(live.prompts).toEqual([]);
    expect(live.resourceTemplates).toEqual([]);
    expect(live.resources).toEqual([]);
    expect(live.serverInfo?.name).toBe("listing-fixture");
  }, 20000);
});

describe("connectAndListTools", () => {
  it("still returns only the tools", async () => {
    const live = await connectAndListTools(target("full"));
    expect(Object.keys(live).sort()).toEqual(["serverInfo", "tools"]);
  }, 20000);
});
