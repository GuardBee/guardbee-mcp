import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { npmRegistry } from "./fixtures/lock/registry.js";
import { MissingOptionalError, missingRugPullMessage } from "../lock/optional.js";
import { runLockCommand } from "../lock/command.js";

const REGISTRY = "https://registry.test";
const packages = { "@acme/notes": { latest: "1.0.0", versions: { "1.0.0": { tarball: "notes 1.0.0" } } } };

describe("the listing package is not installed", () => {
  it("makes lock exit 2 with the install command, and lock --live=off still works", async () => {
    const root = mkdtempSync(join(tmpdir(), "gb-lock-rugpull-"));
    try {
      writeFileSync(join(root, ".mcp.json"), JSON.stringify({ mcpServers: { notes: { command: "npx", args: ["-y", "@acme/notes@1.0.0"] } } }));
      const loadListing = async (): Promise<never> => {
        throw new MissingOptionalError(missingRugPullMessage(), ["@guardbee/mcp-rug-pull-detector"]);
      };
      const overrides = { loadListing, fetch: npmRegistry(packages, { base: REGISTRY }) };
      const run = async (live: string) => {
        const err: string[] = [];
        const code = await runLockCommand([`--root=${root}`, `--live=${live}`, `--registry=${REGISTRY}`], { stdout: () => undefined, stderr: (text) => err.push(text), env: {}, overrides });
        return { code, err: err.join("") };
      };
      const auto = await run("auto");
      expect(auto.code).toBe(2);
      expect(auto.err).toContain("npm install @guardbee/mcp-rug-pull-detector");
      expect((await run("off")).code).toBe(0);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
