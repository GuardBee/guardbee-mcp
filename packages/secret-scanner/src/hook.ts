import { execFileSync } from "child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "fs";
import { join, resolve } from "path";

const MARK = "# guardbee-secret-scanner pre-commit hook";

/** The repository's hook file, wherever git looks for it (worktrees, core.hooksPath). */
function hookPath(repo: string): string {
  let dir: string;
  try {
    dir = execFileSync("git", ["rev-parse", "--git-path", "hooks"], { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    throw new Error(`Not a git repository: ${resolve(repo)}`);
  }
  return join(resolve(repo, dir), "pre-commit");
}

export function hookCommand(version: string): string {
  return `npx --yes @guardbee/mcp-secret-scanner@${version} scan --staged`;
}

/** Writes the hook when there is none (or an older one of ours); never touches someone else's. */
export function installHook(repo: string, version: string): { path: string; status: "installed" | "updated" | "foreign" } {
  const path = hookPath(repo);
  const exists = existsSync(path);
  if (exists && !readFileSync(path, "utf8").includes(MARK)) return { path, status: "foreign" };
  mkdirSync(resolve(path, ".."), { recursive: true });
  writeFileSync(path, `#!/bin/sh\n${MARK}\n# Remove it with: npx @guardbee/mcp-secret-scanner uninstall-hook\nexec ${hookCommand(version)}\n`);
  chmodSync(path, 0o755);
  return { path, status: exists ? "updated" : "installed" };
}

export function uninstallHook(repo: string): { path: string; status: "removed" | "absent" | "foreign" } {
  const path = hookPath(repo);
  if (!existsSync(path)) return { path, status: "absent" };
  if (!readFileSync(path, "utf8").includes(MARK)) return { path, status: "foreign" };
  unlinkSync(path);
  return { path, status: "removed" };
}
