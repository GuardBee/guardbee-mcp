import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import type { connectAndList } from "@guardbee/mcp-rug-pull-detector";
import { buildLock, writeLockFile } from "../lock/build.js";
import { formatVerifyText, verifyExitCode } from "../lock/output.js";
import { verifyLock } from "../lock/verify.js";

/**
 * The gateway's own upstream settings are locked apart from the server's
 * configuration, so `lockEntry` still matches a client file's entry and a
 * pull request that loosens `sandbox` or `network` is still seen.
 */

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

const listing: typeof connectAndList = async () => ({ serverInfo: { name: "notes", version: "1.0.0" }, tools: [{ name: "search", description: "Searches notes.", inputSchema: { type: "object" } }], prompts: [], resourceTemplates: [], resources: [] });

const proxy = (upstream: string) => `version: 1\nupstreams:\n  notes:\n    command: node\n    args: [s.mjs]\n${upstream}`;
const SANDBOXED = "    sandbox:\n      runtime: docker\n      image: node:22\n      network: none\n";
const UNSANDBOXED = "    sandbox:\n      runtime: none\n";

function project(yaml: string): string {
  const root = mkdtempSync(join(tmpdir(), "gb-lock-gateway-"));
  roots.push(root);
  writeFileSync(join(root, "guardbee-proxy.yaml"), yaml);
  return root;
}

async function lock(root: string) {
  const result = await buildLock({ root, env: {}, list: listing });
  writeLockFile(result.lockPath, result.text);
  return result;
}

const verify = (root: string) => verifyLock({ root, env: {}, list: listing });
const rules = (result: { findings: Array<{ rule: string }> }) => result.findings.map((finding) => finding.rule);

describe("lock/gateway-config-changed", () => {
  it("fails lock verify when a pull request turns the sandbox off", async () => {
    const root = project(proxy(SANDBOXED));
    await lock(root);
    const clean = await verify(root);
    expect(clean.findings).toEqual([]);
    expect(verifyExitCode(clean, "high")).toBe(0);

    writeFileSync(join(root, "guardbee-proxy.yaml"), proxy(UNSANDBOXED));
    const result = await verify(root);
    expect(rules(result)).toContain("lock/gateway-config-changed");
    expect(result.findings.find((f) => f.rule === "lock/gateway-config-changed")!.severity).toBe("high");
    expect(verifyExitCode(result, "high")).toBe(1);
  });

  it("sees a network change of an HTTP upstream", async () => {
    const http = (network: string) => `version: 1\nupstreams:\n  notes:\n    url: https://notes.example/mcp\n${network}`;
    const root = project(http("    network:\n      mode: allowlist\n      allowHosts: [notes.example]\n"));
    await lock(root);
    writeFileSync(join(root, "guardbee-proxy.yaml"), http("    network:\n      mode: open\n"));
    expect(rules(await verify(root))).toEqual(["lock/gateway-config-changed"]);
  });

  it("is not triggered by a lockEntry change", async () => {
    const root = project(proxy(SANDBOXED));
    await lock(root);
    writeFileSync(join(root, "guardbee-proxy.yaml"), proxy(`${SANDBOXED}    lockEntry: ".mcp.json#notes"\n`));
    const result = await verify(root);
    expect(rules(result)).not.toContain("lock/gateway-config-changed");
    expect(verifyExitCode(result, "high")).toBe(0);
  });

  it("writes gatewayDigest for a proxy YAML entry only, without lockEntry or a secret", async () => {
    const root = project(proxy(`${SANDBOXED}    lockEntry: ".mcp.json#notes"\n`));
    await lock(root);
    const text = readFileSync(join(root, "guardbee-lock.json"), "utf8");
    expect(text).toMatch(/"gatewayDigest": "sha256:[0-9a-f]{64}"/);
    expect(text).not.toContain(".mcp.json#notes");
  });
});

describe("a lock written before gatewayDigest", () => {
  it("is read without a check, and verify tells once to refresh it", async () => {
    const yaml = (name: string) => `version: 1\nupstreams:\n  ${name}:\n    command: node\n    args: [s.mjs]\n${UNSANDBOXED}`;
    const root = project(`${yaml("notes")}  other:\n    command: node\n    args: [o.mjs]\n`);
    await lock(root);
    const path = join(root, "guardbee-lock.json");
    const old = JSON.parse(readFileSync(path, "utf8")) as { servers: Record<string, { gatewayDigest?: string }> };
    for (const entry of Object.values(old.servers)) delete entry.gatewayDigest;
    writeFileSync(path, JSON.stringify(old, null, 2));

    writeFileSync(join(root, "guardbee-proxy.yaml"), `${yaml("notes")}  other:\n    command: node\n    args: [o.mjs]\n${SANDBOXED}`);
    const result = await verify(root);
    expect(result.findings).toEqual([]);
    expect(verifyExitCode(result, "high")).toBe(0);
    expect(result.notices).toHaveLength(1);
    expect(result.notices[0]).toMatch(/gatewayDigest.*2 guardbee-proxy upstreams.*run guardbee lock/);
    expect(formatVerifyText(result, "high").match(/Note:/g)).toHaveLength(1);
  });
});
