import { describe, expect, it } from "vitest";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { npmRegistry } from "./fixtures/lock/registry.js";
import { buildLock } from "../lock/build.js";
import { runLockCommand } from "../lock/command.js";
import { verifyLock } from "../lock/verify.js";

const REGISTRY = "https://registry.test";
const packages = { "@acme/notes": { latest: "1.0.0", versions: { "1.0.0": { tarball: "notes 1.0.0", provenance: { repository: "https://github.com/acme/notes", repositoryId: "101", ownerId: "202" } } } } };
const identity = { subjectAlternativeName: "https://github.com/acme/notes/.github/workflows/release.yml@refs/tags/v1.0.0", issuer: "https://token.actions.githubusercontent.com", repositoryId: "101", ownerId: "202" };

/** What Node.js throws for an import of a package that is not installed. */
const notInstalled = async (): Promise<never> => {
  throw Object.assign(new Error("Cannot find package '@sigstore/verify' imported from guard-core/dist/sigstore.js"), { code: "ERR_MODULE_NOT_FOUND" });
};

function project(): string {
  const root = mkdtempSync(join(tmpdir(), "gb-lock-optional-"));
  writeFileSync(join(root, ".mcp.json"), JSON.stringify({ mcpServers: { notes: { command: "npx", args: ["-y", "@acme/notes@1.0.0"] } } }));
  return root;
}

const options = (root: string) => ({ root, registry: REGISTRY, fetch: npmRegistry(packages, { base: REGISTRY }), live: "off" as const, env: {} });
const MISSING = /the Sigstore packages, which are not installed: @sigstore\/bundle, @sigstore\/protobuf-specs, @sigstore\/tuf, @sigstore\/verify\. Install them with: npm install @sigstore\/bundle/;

describe("the Sigstore packages are not installed", () => {
  it("makes lock exit 2 and names the packages and the install command", async () => {
    const root = project();
    try {
      await expect(buildLock({ ...options(root), loadSigstore: notInstalled })).rejects.toMatchObject({ exitCode: 2, problems: [expect.stringMatching(MISSING)] });
      const err: string[] = [];
      const code = await runLockCommand([`--root=${root}`, "--live=off", `--registry=${REGISTRY}`], { stdout: () => undefined, stderr: (text) => err.push(text), env: {}, overrides: { fetch: npmRegistry(packages, { base: REGISTRY }), loadSigstore: notInstalled } });
      expect(code).toBe(2);
      expect(err.join("")).toMatch(MISSING);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("makes lock verify fail closed when the lock records a signer and the package has an attestation", async () => {
    const root = project();
    try {
      const lock = await buildLock({ ...options(root), verifyBundle: async () => identity });
      writeFileSync(join(root, "guardbee-lock.json"), lock.text);
      const result = await verifyLock({ ...options(root), loadSigstore: notInstalled });
      expect(result.errors).toEqual([expect.stringMatching(MISSING)]);
      expect(result.findings).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("does not need them for a package with no attestation", async () => {
    const root = project();
    try {
      const plain = { "@acme/notes": { latest: "1.0.0", versions: { "1.0.0": { tarball: "notes 1.0.0" } } } };
      const lock = await buildLock({ ...options(root), fetch: npmRegistry(plain, { base: REGISTRY }), loadSigstore: notInstalled });
      expect(Object.keys(lock.lock.servers)).toHaveLength(1);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("the built package entry", () => {
  const dist = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "dist");
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "__tests__" ? [] : files(join(dir, e.name))) : e.name.endsWith(".js") ? [join(dir, e.name)] : []));

  it.skipIf(!readdirSyncSafe(dist))("imports no Sigstore or rug-pull package statically", () => {
    for (const file of files(dist)) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(/^\s*import[^;]*from\s+["'](@sigstore\/|@guardbee\/mcp-rug-pull-detector|@guardbee\/guard-core\/sigstore)/m);
    }
  });
});

function readdirSyncSafe(dir: string): boolean {
  try {
    readdirSync(dir);
    return true;
  } catch {
    return false;
  }
}
