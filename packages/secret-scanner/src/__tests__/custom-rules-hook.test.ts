import { execFileSync, spawnSync } from "child_process";
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { describe, expect, it, vi } from "vitest";
import { parseCustomRules } from "../custom-rules.js";
import { installHook, uninstallHook } from "../hook.js";
import { scanText } from "../scanner.js";

// These start the command several times, which is slow on a busy CI machine
vi.setConfig({ testTimeout: 60_000 });

const cli = join(__dirname, "..", "..", "dist", "cli.js");
const run = (...args: string[]) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", timeout: 20_000 });
const tmp = () => mkdtempSync(join(tmpdir(), "gb-rules-"));
const rules = [{ id: "acme_token", pattern: "ACME-[0-9]{8}", severity: "critical", allowlist: ["ACME-0{8}"] }];

describe("custom rules", () => {
  it("find what the built-in rules do not know, masked, and honour the allowlist", () => {
    const text = "t = ACME-83920174\nt = ACME-00000000";
    expect(scanText(text, undefined, undefined, { entropy: false })).toEqual([]);
    const found = scanText(text, undefined, undefined, { entropy: false, rules: parseCustomRules(JSON.stringify(rules)) });
    expect(found).toEqual([expect.objectContaining({ patternId: "acme_token", severity: "critical", line: 1 })]);
    expect(JSON.stringify(found)).not.toContain("83920174");
  });

  it("report values the built-in rules would take for a placeholder", () => {
    const found = scanText("ACME-12345678 ACME-11111111", undefined, undefined, { entropy: false, rules: parseCustomRules(JSON.stringify(rules)) });
    expect(found).toHaveLength(2);
  });

  it.each([
    ["{", "not valid JSON"],
    ["{}", "must hold a list"],
    ['[{"id":"a","pattern":"("}]', "a:"],
    ['[{"id":"a","pattern":"x*"}]', "matches empty text"],
    ['[{"id":"a","pattern":"x","severty":"low"}]', 'unknown field "severty"'],
    ['[{"id":"github_pat","pattern":"x"}]', "already used"],
    ['[{"id":"a","pattern":"x","severity":"urgent"}]', '"severity"'],
  ])("refuse a broken file: %s", (text, message) => expect(() => parseCustomRules(text)).toThrow(message));

  it("load from --rules and from guardbee.yml; a missing file is an error, not a clean scan", () => {
    const dir = tmp();
    writeFileSync(join(dir, "app.txt"), "ACME-83920174\n");
    writeFileSync(join(dir, "r.json"), JSON.stringify(rules));
    expect(run("scan", dir, `--rules=${join(dir, "r.json")}`).stdout).toContain("acme_token");
    writeFileSync(join(dir, "guardbee.yml"), "secret-scanner:\n  rules: ./r.json\n");
    expect(run("scan", dir).status).toBe(1);
    expect(run("scan", dir, "--rules=/no/such.json").status).toBe(2);
  });
});

describe("pre-commit hook", () => {
  const repo = () => {
    const dir = tmp();
    execFileSync("git", ["init", "-q", dir]);
    // Not the machine's own hooks folder, if one is configured globally
    execFileSync("git", ["config", "core.hooksPath", ".git/hooks"], { cwd: dir });
    return dir;
  };

  it("is added, updated and removed", () => {
    const dir = repo();
    const added = installHook(dir, "1.2.3");
    expect(added.status).toBe("installed");
    expect(readFileSync(added.path, "utf8")).toContain("exec npx --yes @guardbee/mcp-secret-scanner@1.2.3 scan --staged");
    if (process.platform !== "win32") expect(statSync(added.path).mode & 0o111).not.toBe(0);
    expect(installHook(dir, "1.2.4").status).toBe("updated");
    expect(uninstallHook(dir).status).toBe("removed");
    expect(existsSync(added.path)).toBe(false);
    expect(uninstallHook(dir).status).toBe("absent");
  });

  it("leaves someone else's hook alone", () => {
    const dir = repo();
    const { path } = installHook(dir, "1.0.0");
    writeFileSync(path, "#!/bin/sh\nnpm test\n");
    expect(installHook(dir, "1.0.0").status).toBe("foreign");
    expect(uninstallHook(dir).status).toBe("foreign");
    expect(readFileSync(path, "utf8")).toBe("#!/bin/sh\nnpm test\n");
    expect(run("install-hook", dir).status).toBe(2);
  });

  it("says so outside a repository", () => {
    expect(run("install-hook", tmp()).stderr).toContain("Not a git repository");
  });
});
