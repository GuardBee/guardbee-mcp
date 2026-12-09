import { describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { npmRegistry } from "./fixtures/lock/registry.js";
import { buildLock } from "../lock/build.js";
import { verifyLock } from "../lock/verify.js";

// A Node.js before 20.17 cannot load the Sigstore packages. The import is made to fail here.
vi.mock("@guardbee/guard-core/sigstore", () => {
  throw new Error("require() of ES Module is not supported");
});

const REGISTRY = "https://registry.test";
const packages = { "@acme/notes": { latest: "1.0.0", versions: { "1.0.0": { tarball: "notes 1.0.0", provenance: { repository: "https://github.com/acme/notes", repositoryId: "101", ownerId: "202" } } } } };

function project(): string {
  const root = mkdtempSync(join(tmpdir(), "gb-lock-sigstore-"));
  writeFileSync(join(root, ".mcp.json"), JSON.stringify({ mcpServers: { notes: { command: "npx", args: ["-y", "@acme/notes@1.0.0"] } } }));
  return root;
}

const options = (root: string) => ({ root, registry: REGISTRY, fetch: npmRegistry(packages, { base: REGISTRY }), live: "off" as const, env: {} });

describe("a package with an attestation on a Node.js that cannot load Sigstore", () => {
  it("makes guardbee lock exit 2, and says why", async () => {
    const root = project();
    try {
      await expect(buildLock(options(root))).rejects.toMatchObject({ exitCode: 2, problems: [expect.stringContaining("signature checks need Node.js 20.17 or 22.9 and later")] });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("is a check that could not run in lock verify, not an invalid signature", async () => {
    const root = project();
    try {
      const lock = await buildLock({ ...options(root), verifyBundle: async () => ({ subjectAlternativeName: "https://github.com/acme/notes/.github/workflows/release.yml@refs/tags/v1.0.0", issuer: "https://token.actions.githubusercontent.com", repositoryId: "101", ownerId: "202" }) });
      writeFileSync(join(root, "guardbee-lock.json"), lock.text);
      const result = await verifyLock(options(root));
      expect(result.errors).toEqual([expect.stringContaining("signature checks need Node.js 20.17 or 22.9 and later")]);
      expect(result.findings).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
