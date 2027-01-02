import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { explainEmptyAudit, pathPrefix } from "../empty.js";
import { buildSarif } from "../sarif.js";
import type { AuditResult } from "../osv.js";

describe("explainEmptyAudit", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "empty-audit-"));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("passes a directory without manifests", () => {
    const r = explainEmptyAudit("audit", dir, false);
    expect(r.ok).toBe(true);
    expect(r.message).toContain("no supported manifest");
  });

  it.each([
    ["package.json", '{"name":"x"}'],
    ["package.json", '{"dependencies":{},"devDependencies":{}}'],
    ["go.mod", "module example.com/x\n\ngo 1.24\n"],
    ["requirements.txt", "# none yet\n\n"],
  ])("passes %s that lists nothing", (file, content) => {
    writeFileSync(join(dir, file), content);
    expect(explainEmptyAudit("audit", dir, false).ok).toBe(true);
  });

  it.each([
    ["package.json", "{ broken"],
    ["package.json", "null"],
    ["package.json", '{"dependencies":["lodash"]}'],
    ["requirements.txt", "requests\n"],
    ["go.mod", "module example.com/x\nrequire (\n???\n)\n"],
    ["Cargo.lock", "???"],
    ["Cargo.toml", '[dependencies]\nserde = "1"\n'],
  ])("fails when %s is there but gave no dependencies: %s", (file, content) => {
    writeFileSync(join(dir, file), content);
    const r = explainEmptyAudit("audit", dir, false);
    expect(r.ok).toBe(false);
    expect(r.message).toContain(file);
  });

  it("passes when only dev dependencies were left out, and says how to include them", () => {
    writeFileSync(join(dir, "package.json"), '{"devDependencies":{"vitest":"2.0.0"}}');
    const r = explainEmptyAudit("audit", dir, true);
    expect(r.ok).toBe(true);
    expect(r.message).toContain("--include-dev");
  });

  it("only looks at the files of the chosen command", () => {
    writeFileSync(join(dir, "package.json"), "{ broken");
    expect(explainEmptyAudit("audit-pip", dir, false).ok).toBe(true);
    expect(explainEmptyAudit("audit-npm", dir, false).ok).toBe(false);
  });

  it("fails on a missing directory", () => {
    expect(explainEmptyAudit("audit", join(dir, "nope"), false).ok).toBe(false);
  });
});

describe("SARIF paths", () => {
  const cwd = join(tmpdir(), "repo");

  it("gives the audited directory relative to the working directory", () => {
    expect(pathPrefix(".", cwd)).toBe("");
    expect(pathPrefix("packages/api/", cwd)).toBe("packages/api");
    expect(pathPrefix(join(cwd, "packages", "api"), cwd)).toBe("packages/api");
    expect(pathPrefix("..foo", cwd)).toBe("..foo");
    expect(pathPrefix("../other", cwd)).toBe("");
  });

  it("puts the directory in front of the manifest name", () => {
    const results = [
      { name: "lodash", version: "4.17.15", ecosystem: "npm", file: "package.json", vulns: [{ id: "GHSA-x" }] },
    ] as AuditResult[];
    const uri = (prefix?: string) =>
      (buildSarif("1.0.0", results, prefix) as { runs: Array<{ results: Array<{ locations: Array<{ physicalLocation: { artifactLocation: { uri: string } } }> }> }> })
        .runs[0]!.results[0]!.locations[0]!.physicalLocation.artifactLocation.uri;
    expect(uri()).toBe("package.json");
    expect(uri("packages/api")).toBe("packages/api/package.json");
  });
});
