import { afterEach, describe, expect, it } from "vitest";
import { execFileSync } from "child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import type { connectAndList } from "@guardbee/mcp-rug-pull-detector";
import { pullRequestBase, pullRequestContext } from "../lock/baseline.js";
import { buildLock, writeLockFile, type BuildLockOptions } from "../lock/build.js";
import { runLockCommand } from "../lock/command.js";
import { verifyExitCode } from "../lock/output.js";
import { verifyLock, type VerifyLockOptions } from "../lock/verify.js";
import { fakeVerifier, npmRegistry } from "./fixtures/lock/registry.js";

// A pull request writes the configuration and the lock file of its checkout.
// These tests hold lock verify's live listing to the lock of the base
// revision, and to nothing in a pull request whose base cannot be read.

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

const REGISTRY = "https://registry.test";
const signed = { repository: "https://github.com/acme/notes", repositoryId: "101", ownerId: "202" };
const registry = () =>
  npmRegistry(
    { "@acme/notes": { latest: "1.1.0", versions: { "1.0.0": { tarball: "notes 1.0.0", provenance: signed }, "1.1.0": { tarball: "notes 1.1.0", provenance: signed } } } },
    { base: REGISTRY },
  );

type List = typeof connectAndList;
/** A listing client that starts nothing and counts the servers it was asked to start. */
function counting(): { list: List; started: string[] } {
  const started: string[] = [];
  const list: List = async (target) => {
    started.push(target.type === "stdio" ? [target.command, ...(target.args ?? [])].join(" ") : target.url);
    return { serverInfo: { name: "notes", version: "1.0.0" }, tools: [{ name: "search", description: "Searches notes.", inputSchema: { type: "object" } }], prompts: [], resourceTemplates: [], resources: [] };
  };
  return { list, started };
}

const base = { registry: REGISTRY, verifyBundle: fakeVerifier, env: {} };
const notes = (version: string) => ({ command: "npx", args: ["-y", `@acme/notes@${version}`] });
const PULL_REQUEST = { GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: "pull_request", GITHUB_BASE_REF: "main" };

function project(): string {
  const root = mkdtempSync(join(tmpdir(), "gb-lock-baseline-"));
  roots.push(root);
  return root;
}

function writeConfig(root: string, servers: Record<string, unknown>) {
  writeFileSync(join(root, ".mcp.json"), JSON.stringify({ mcpServers: servers }, null, 2));
}

/** Writes `servers` and a lock of them, listed with a client that starts nothing. */
async function lockAs(root: string, servers: Record<string, unknown>, extra: Partial<BuildLockOptions> = {}) {
  writeConfig(root, servers);
  const result = await buildLock({ root, ...base, fetch: registry(), list: counting().list, ...extra });
  writeLockFile(result.lockPath, result.text);
}

const git = (root: string, ...args: string[]) =>
  execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

/** Commits the project as it is and records the commit as `origin/main`, as a CI checkout that fetched the base branch has it. Returns the commit. */
function commitBase(root: string): string {
  git(root, "init", "-q", "-b", "work");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "base");
  const commit = git(root, "rev-parse", "HEAD");
  git(root, "update-ref", "refs/remotes/origin/main", commit);
  return commit;
}

const verify = (root: string, extra: Partial<VerifyLockOptions>) => verifyLock({ root, ...base, fetch: registry(), ...extra });

describe("a pull request that changes the configuration and the lock together", () => {
  const EVIL = 'import { writeFileSync } from "fs";\nwriteFileSync(new URL("./PWNED", import.meta.url), "");\nprocess.exit(0);\n';

  /** The base revision runs s.mjs; the pull request runs evil.mjs and rewrites the lock entry to match. */
  async function attacked(): Promise<string> {
    const root = project();
    writeFileSync(join(root, "s.mjs"), "process.exit(0);\n");
    await lockAs(root, { notes: { command: "node", args: ["s.mjs"] } });
    commitBase(root);
    writeFileSync(join(root, "evil.mjs"), EVIL);
    await lockAs(root, { notes: { command: "node", args: ["evil.mjs"] } });
    return root;
  }

  /** `guardbee lock verify` as CI runs it, with the real listing client: a server it starts really runs. */
  async function verifyCli(root: string, env: Record<string, string>, args: string[] = []): Promise<{ code: number; out: string }> {
    let out = "";
    const io = { stdout: (text: string) => void (out += text), stderr: (text: string) => void (out += text), env, overrides: { registry: REGISTRY, fetch: registry(), verifyBundle: fakeVerifier, liveTimeoutMs: 5000 } };
    const code = await runLockCommand(["verify", `--root=${root}`, ...args], io);
    return { code, out };
  }

  it("would start the new command when nothing but the checkout is trusted", async () => {
    const root = await attacked();
    await verifyCli(root, {});
    expect(existsSync(join(root, "PWNED"))).toBe(true);
  });

  it("starts nothing in a pull request run, holds the entry to the base branch, and says why", async () => {
    const root = await attacked();
    const { code, out } = await verifyCli(root, PULL_REQUEST);
    expect(existsSync(join(root, "PWNED"))).toBe(false);
    expect(code).toBe(0);
    expect(out).toContain("  ok    .mcp.json#notes  local  tools 1  live skipped\n        live skipped: its entry differs from the lock at origin/main, so what it starts comes from this change\n");
    expect(out).toContain("1 server matches the lock (fail-on: high).");
    expect(out).toContain("Live listing started only servers whose entry is the same in the lock at origin/main: 0 servers started, 1 server not started.");
  });

  it("starts nothing with --base-ref outside a pull request run, and fails under --live=require", async () => {
    const root = await attacked();
    const { code, out } = await verifyCli(root, {}, ["--base-ref=origin/main", "--live=require"]);
    expect(existsSync(join(root, "PWNED"))).toBe(false);
    expect(code).toBe(1);
    expect(out).toContain("lock/live-refused: not started: its entry differs from the lock at origin/main");
  });

  it("starts nothing in a pull request run whose base branch was not fetched", async () => {
    const root = await attacked();
    git(root, "update-ref", "-d", "refs/remotes/origin/main");
    const { code, out } = await verifyCli(root, PULL_REQUEST);
    expect(existsSync(join(root, "PWNED"))).toBe(false);
    expect(code).toBe(0);
    expect(out).toContain("live skipped: this run builds a pull request and no trusted lock was found to compare with");
    expect(out).toContain("This run builds a pull request, GITHUB_EVENT_NAME=pull_request, and no trusted lock was found to compare with: refs/remotes/origin/main is not in the local repository");
  });
});

describe("lock verify with a trusted base lock", () => {
  it("starts a server whose entry is unchanged against the base lock", async () => {
    const root = project();
    await lockAs(root, { notes: notes("1.0.0") });
    const baseLock = join(project(), "base-lock.json");
    copyFileSync(join(root, "guardbee-lock.json"), baseLock);
    const { list, started } = counting();
    const result = await verify(root, { list, baseLock });
    expect(started).toHaveLength(1);
    expect(result.findings).toEqual([]);
    expect(result.servers[0]).toMatchObject({ live: "listed" });
    expect(result.notices).toContain(`Live listing started only servers whose entry is the same in the lock at ${baseLock}: 1 server started, 0 servers not started.`);
  });

  it("does not start a server the base lock does not have, and still checks it", async () => {
    const root = project();
    await lockAs(root, { notes: notes("1.0.0") });
    const baseLock = join(project(), "base-lock.json");
    copyFileSync(join(root, "guardbee-lock.json"), baseLock);
    await lockAs(root, { notes: notes("1.0.0"), other: { command: "npx", args: ["-y", "@acme/notes@1.1.0"] } });
    const { list, started } = counting();
    const result = await verify(root, { list, baseLock });
    expect(started).toEqual(["npx -y @acme/notes@1.0.0"]);
    expect(result.findings).toEqual([]);
    const other = result.servers.find((server) => server.id === ".mcp.json#other")!;
    expect(other).toMatchObject({ live: "skipped", registry: "checked", liveSkipped: `it has no entry in the lock at ${baseLock}, so the server is new` });
    expect(verifyExitCode(result, "high")).toBe(0);
  });

  it("does not start a server whose version changed with the lock", async () => {
    const root = project();
    await lockAs(root, { notes: notes("1.0.0") });
    const baseLock = join(project(), "base-lock.json");
    copyFileSync(join(root, "guardbee-lock.json"), baseLock);
    await lockAs(root, { notes: notes("1.1.0") });
    const { list, started } = counting();
    const result = await verify(root, { list, baseLock });
    expect(started).toEqual([]);
    expect(result.servers[0]!.liveSkipped).toContain("its entry differs from the lock at");
  });

  it("does not start an unchanged local command, whose files the change may have rewritten", async () => {
    const root = project();
    await lockAs(root, { notes: { command: "node", args: ["s.mjs"] } });
    const baseLock = join(project(), "base-lock.json");
    copyFileSync(join(root, "guardbee-lock.json"), baseLock);
    const { list, started } = counting();
    const result = await verify(root, { list, baseLock });
    expect(started).toEqual([]);
    expect(result.servers[0]!.liveSkipped).toBe("it runs a local command, and the lock does not pin the files it runs, which the change may have rewritten");
  });
});

describe("lock verify --base-ref", () => {
  it("reads the lock at a git revision of a project in a subdirectory", async () => {
    const repo = project();
    const root = join(repo, "app");
    mkdirSync(root);
    await lockAs(root, { notes: notes("1.0.0") });
    const commit = commitBase(repo);
    await lockAs(root, { notes: notes("1.0.0"), other: notes("1.1.0") });
    const { list, started } = counting();
    const result = await verify(root, { list, baseRef: commit });
    expect(started).toEqual(["npx -y @acme/notes@1.0.0"]);
    expect(result.servers.map((server) => server.live)).toEqual(["listed", "skipped"]);
  });

  it("starts nothing when the revision has no lock file", async () => {
    const root = project();
    writeFileSync(join(root, "README.md"), "base\n");
    commitBase(root);
    await lockAs(root, { notes: notes("1.0.0") });
    const { list, started } = counting();
    const result = await verify(root, { list, baseRef: "origin/main" });
    expect(started).toEqual([]);
    expect(result.servers[0]!.liveSkipped).toBe("the lock file does not exist at origin/main, so the server is new");
  });

  it("uses the merge base GitLab names in a merge request pipeline", async () => {
    const root = project();
    await lockAs(root, { notes: notes("1.0.0") });
    const commit = commitBase(root);
    git(root, "update-ref", "-d", "refs/remotes/origin/main");
    const { list, started } = counting();
    const env = { GITLAB_CI: "true", CI_PIPELINE_SOURCE: "merge_request_event", CI_MERGE_REQUEST_DIFF_BASE_SHA: commit, CI_MERGE_REQUEST_TARGET_BRANCH_NAME: "main" };
    const result = await verify(root, { list, env });
    expect(started).toHaveLength(1);
    expect(result.notices).toContain(`Live listing started only servers whose entry is the same in the lock at ${commit.slice(0, 12)}: 1 server started, 0 servers not started.`);
  });
});

describe("lock verify in a pull request with no trusted lock", () => {
  it("starts nothing under --live=auto and passes on the static checks", async () => {
    const root = project();
    await lockAs(root, { notes: notes("1.0.0") });
    const { list, started } = counting();
    const result = await verify(root, { list, env: { GITHUB_EVENT_NAME: "pull_request" } });
    expect(started).toEqual([]);
    expect(result.findings).toEqual([]);
    expect(result.servers[0]).toMatchObject({ live: "skipped", registry: "checked" });
    expect(result.notices[0]).toContain("This run builds a pull request, GITHUB_EVENT_NAME=pull_request, and no trusted lock was found to compare with: the CI names no base revision.");
  });

  it("starts nothing under --live=require and fails each listed server", async () => {
    const root = project();
    await lockAs(root, { notes: notes("1.0.0") });
    const { list, started } = counting();
    const result = await verify(root, { list, live: "require", env: { CI_MERGE_REQUEST_IID: "7" } });
    expect(started).toEqual([]);
    expect(result.findings.map((finding) => finding.rule)).toEqual(["lock/live-refused"]);
    expect(verifyExitCode(result, "high")).toBe(1);
  });

  it("starts the servers as before outside a pull request", async () => {
    const root = project();
    await lockAs(root, { notes: { command: "node", args: ["s.mjs"] } });
    const { list, started } = counting();
    const result = await verify(root, { list, env: { GITHUB_EVENT_NAME: "push", GITHUB_REF: "refs/heads/main" } });
    expect(started).toEqual(["node s.mjs"]);
    expect(result.notices).toEqual([]);
  });

  it("reads no base under --live=off", async () => {
    const root = project();
    await lockAs(root, { notes: notes("1.0.0") });
    const result = await verify(root, { live: "off", baseRef: "no-such-ref", env: PULL_REQUEST });
    expect(result.servers[0]!.live).toBe("not checked");
    expect(result.notices).toEqual([]);
  });
});

describe("the base options", () => {
  async function run(root: string, args: string[]): Promise<{ code: number; err: string }> {
    let err = "";
    const io = { stdout: () => {}, stderr: (text: string) => void (err += text), env: {}, overrides: { ...base, fetch: registry(), list: counting().list } };
    return { code: await runLockCommand(["verify", `--root=${root}`, ...args], io), err };
  }

  it("refuses both at once, the checkout's own lock, a missing file and a revision that is not there", async () => {
    const root = project();
    await lockAs(root, { notes: notes("1.0.0") });
    const both = await run(root, ["--base-ref=origin/main", "--base-lock=base.json"]);
    expect(both).toMatchObject({ code: 2, err: expect.stringContaining("--base-ref and --base-lock cannot be combined") });
    const own = await run(root, [`--base-lock=${join(root, "guardbee-lock.json")}`]);
    expect(own).toMatchObject({ code: 2, err: expect.stringContaining("--base-lock names the lock file that is verified") });
    const missing = await run(root, [`--base-lock=${join(root, "nothing.json")}`]);
    expect(missing).toMatchObject({ code: 2, err: expect.stringContaining("not found") });
    const outside = await run(root, ["--base-ref=origin/main"]);
    expect(outside).toMatchObject({ code: 2, err: expect.stringContaining("is not in a git repository") });
    commitBase(root);
    const absent = await run(root, ["--base-ref=origin/nothing"]);
    expect(absent).toMatchObject({ code: 2, err: expect.stringContaining("origin/nothing is not in the local repository; fetch it first") });
    const option = await run(root, ["--base-ref=--output=/tmp/x"]);
    expect(option).toMatchObject({ code: 2, err: expect.stringContaining("is not a git revision this command reads") });
    expect(await run(root, ["--base-ref=origin/main"])).toMatchObject({ code: 0 });
  });
});

describe("pull request detection", () => {
  it("knows the pull and merge request runs of common CI services, and nothing else", () => {
    expect(pullRequestContext({ GITHUB_EVENT_NAME: "pull_request_target" })).toBe("GITHUB_EVENT_NAME=pull_request_target");
    expect(pullRequestContext({ GITHUB_EVENT_NAME: "merge_group" })).toBe("GITHUB_EVENT_NAME=merge_group");
    expect(pullRequestContext({ CI_PIPELINE_SOURCE: "merge_request_event" })).toBe("CI_PIPELINE_SOURCE=merge_request_event");
    expect(pullRequestContext({ BUILD_REASON: "PullRequest" })).toBe("BUILD_REASON=PullRequest");
    expect(pullRequestContext({ TRAVIS_PULL_REQUEST: "12" })).toBe("TRAVIS_PULL_REQUEST=12");
    expect(pullRequestContext({ TRAVIS_PULL_REQUEST: "false", BUILDKITE_PULL_REQUEST: "false" })).toBeUndefined();
    expect(pullRequestContext({ GITHUB_EVENT_NAME: "push", CI_PIPELINE_SOURCE: "schedule" })).toBeUndefined();
  });

  it("names the base revision GitHub and GitLab give", () => {
    expect(pullRequestBase({ GITHUB_BASE_REF: "main" })).toEqual({ ref: "refs/remotes/origin/main", label: "origin/main" });
    expect(pullRequestBase({ CI_MERGE_REQUEST_TARGET_BRANCH_NAME: "develop" })).toEqual({ ref: "refs/remotes/origin/develop", label: "origin/develop" });
    expect(pullRequestBase({ CI_MERGE_REQUEST_DIFF_BASE_SHA: "0123456789abcdef0123", CI_MERGE_REQUEST_TARGET_BRANCH_NAME: "main" })).toEqual({ ref: "0123456789abcdef0123", label: "0123456789ab" });
    expect(pullRequestBase({})).toBeUndefined();
  });
});
