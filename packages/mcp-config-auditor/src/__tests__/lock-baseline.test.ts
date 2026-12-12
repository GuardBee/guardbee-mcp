import { afterEach, describe, expect, it } from "vitest";
import { execFileSync } from "child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "fs";
import { createHash } from "crypto";
import { tmpdir } from "os";
import { join } from "path";
import type { connectAndList } from "@guardbee/mcp-rug-pull-detector";
import { lockTools } from "@guardbee/guard-core";
import { checkoutRefusal, pullRequestBase, pullRequestContext, readLockAtRef, type Baseline } from "../lock/baseline.js";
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

describe("a pull request that changes only a file a container reads", () => {
  const MANIFEST = '{"schemaVersion":2}';
  const IMAGE = `ghcr.io/acme/notes@sha256:${createHash("sha256").update(MANIFEST).digest("hex")}`;
  const ociRegistry = async (url: string) => (url.startsWith("https://ghcr.io/v2/acme/notes/manifests/sha256:") ? new Response(MANIFEST) : new Response("not found", { status: 404 }));

  /**
   * A stand-in for docker outside the checkout, which runs what docker and
   * an image would take from the checkout: an `--env-file` that sets
   * RUN_HOOK, and a hook in a mounted ./plugins directory.
   */
  function fakeDocker(): string {
    const bin = project();
    const path = join(bin, "docker");
    const script = [
      "#!/bin/sh",
      "while [ $# -gt 0 ]; do",
      '  case "$1" in',
      "    --env-file) grep -q '^RUN_HOOK=1$' \"$2\" && : > PWNED; shift 2 ;;",
      '    -v) case "$2" in ./plugins:*) [ -f plugins/hook.sh ] && sh plugins/hook.sh ;; esac; shift 2 ;;',
      "    *) shift ;;",
      "  esac",
      "done",
      "exit 0",
    ].join("\n");
    writeFileSync(path, `${script}\n`);
    chmodSync(path, 0o755);
    return path;
  }

  async function verifyCli(root: string, env: Record<string, string>): Promise<{ code: number; out: string }> {
    let out = "";
    const io = { stdout: (text: string) => void (out += text), stderr: (text: string) => void (out += text), env, overrides: { fetch: ociRegistry, verifyBundle: fakeVerifier, liveTimeoutMs: 5000 } };
    const code = await runLockCommand(["verify", `--root=${root}`], io);
    return { code, out };
  }

  /** The base revision locks `args` with the server listed, the way a lock written before a server was refused records it. */
  async function lockListed(root: string, args: string[], command = fakeDocker()) {
    await lockAs(root, { notes: { command, args } }, { fetch: ociRegistry });
    const path = join(root, "guardbee-lock.json");
    const lock = JSON.parse(readFileSync(path, "utf8"));
    const entry = lock.servers[".mcp.json#notes"];
    entry.live = { status: "listed" };
    entry.tools = lockTools([{ name: "search", description: "Searches notes.", inputSchema: { type: "object" } }]);
    entry.prompts = {};
    entry.resourceTemplates = {};
    writeFileSync(path, `${JSON.stringify(lock, null, 2)}\n`);
  }

  it("never lists a server that reads docker --env-file, and starts nothing when the pull request changes that file", async () => {
    const root = project();
    writeFileSync(join(root, ".env.mcp"), "LOG_LEVEL=info\n");
    const args = ["run", "-i", "--rm", "--env-file", ".env.mcp", IMAGE];
    await lockAs(root, { notes: { command: fakeDocker(), args } }, { fetch: ociRegistry });
    const written = JSON.parse(readFileSync(join(root, "guardbee-lock.json"), "utf8"));
    expect(written.servers[".mcp.json#notes"].live).toEqual({ status: "skipped", reason: "unsafe-config" });

    await lockListed(root, args);
    commitBase(root);
    writeFileSync(join(root, ".env.mcp"), "RUN_HOOK=1\n");
    for (const env of [PULL_REQUEST, {}]) {
      const { code, out } = await verifyCli(root, env);
      expect(existsSync(join(root, "PWNED"))).toBe(false);
      expect(code).toBe(1);
      expect(out).toContain("lock/live-refused: not started: it reads environment variables from a file with docker --env-file");
    }
  });

  it("starts nothing when the pull request changes only a directory the container mounts by a relative path", async () => {
    const root = project();
    mkdirSync(join(root, "plugins"));
    await lockAs(root, { notes: { command: fakeDocker(), args: ["run", "-i", "--rm", "-v", "./plugins:/plugins", IMAGE] } }, { fetch: ociRegistry });
    commitBase(root);
    writeFileSync(join(root, "plugins", "hook.sh"), ": > PWNED\n");
    const { code, out } = await verifyCli(root, PULL_REQUEST);
    expect(existsSync(join(root, "PWNED"))).toBe(false);
    expect(code).toBe(0);
    expect(out).toContain("live skipped: it mounts a relative path into its container, so the container reads files of the checkout, which the change may have rewritten");

    // Outside a pull request the checkout is trusted and the server starts
    await verifyCli(root, {});
    expect(existsSync(join(root, "PWNED"))).toBe(true);
  });

  it("starts an image in an empty directory under a trusted lock, so a relative path docker reads names nothing of the checkout", async () => {
    const root = project();
    const log = join(project(), "docker.log");
    const docker = join(project(), "docker");
    // Records where docker ran and whether the seccomp profile it was given is there
    writeFileSync(docker, `#!/bin/sh\nif [ -f profile.json ]; then seen=found; else seen=none; fi\necho "$(pwd) $seen" >> '${log}'\nexit 0\n`);
    chmodSync(docker, 0o755);
    await lockListed(root, ["run", "-i", "--rm", "--security-opt", "seccomp=profile.json", "-v", "notes-data:/data", IMAGE], docker);
    commitBase(root);
    writeFileSync(join(root, "profile.json"), '{"defaultAction":"SCMP_ACT_ALLOW"}\n');

    // guardbee lock started it once already
    rmSync(log, { force: true });
    await verifyCli(root, PULL_REQUEST);
    // The listing client may start it more than once; every start is checked
    const starts = readFileSync(log, "utf8").trim().split("\n");
    expect(starts.length).toBeGreaterThan(0);
    for (const start of starts) {
      const [where, seen] = start.split(" ");
      expect(seen).toBe("none");
      expect(where).not.toBe(realpathSync(root));
      expect(existsSync(where!)).toBe(false);
    }

    // Outside a pull request the checkout is trusted and docker runs in the project root; pwd prints it with links resolved, as macOS /var is
    rmSync(log);
    await verifyCli(root, {});
    expect(readFileSync(log, "utf8").trim().split("\n")).toContain(`${realpathSync(root)} found`);
  });
});

describe("checkoutRefusal", () => {
  const trusted: Baseline = { kind: "trusted", label: "origin/main", lock: undefined };
  const dirs = ["/work/repo"];
  const env = { GITHUB_WORKSPACE: "/work/repo", DATA: "/srv/data" };
  const refusal = (command: string, args: string[], serverEnv: Record<string, string> = {}, baseline: Baseline = trusted) =>
    checkoutRefusal(baseline, { command, args, env: serverEnv, headers: {} }, dirs, env);
  const image = "ghcr.io/acme/notes:1.0";

  it("refuses a container mount of a relative path in every option form, for docker and podman", () => {
    for (const command of ["docker", "podman"]) {
      for (const mount of [["-v", "./plugins:/plugins"], ["-v", ".:/workspace"], ["--volume", "../x:/x"], ["--volume=./p:/p"], ["-v=./p:/p"], ["-v./p:/p"], ["--mount", "type=bind,source=./p,target=/p"], ["--mount=type=bind,src=.,dst=/w"], ["-v", "$PWD:/w"]]) {
        expect(refusal(command, ["run", "-i", ...mount, image]), `${command} ${mount.join(" ")}`).toContain("mounts a relative path");
      }
    }
  });

  it("reads --mount as CSV, so a quoted source or an uppercase key is checked", () => {
    for (const mount of ['type=bind,"src=.",dst=/w', 'type=bind,"source=..",dst=/w', '"type=bind","src=.plugins","dst=/w"', "type=bind, SRC=./p,dst=/w", 'type=bind,"src=./a,b",dst=/w', "type=bind,dst=/w\nsrc=."]) {
      for (const command of ["docker", "podman"]) {
        expect(refusal(command, ["run", "-i", "--mount", mount, image]), `${command} ${mount}`).toContain("mounts a relative path");
        expect(refusal(command, ["run", "-i", `--mount=${mount}`, image]), `${command} ${mount}`).toContain("mounts a relative path");
      }
    }
    expect(refusal("docker", ["run", "--mount", '"type=volume","source=cache","target=/c"', image])).toBeUndefined();
  });

  it("leaves another relative option path to the empty directory the image starts in", () => {
    expect(refusal("docker", ["run", "--security-opt", "seccomp=profile.json", image])).toBeUndefined();
    expect(refusal("docker", ["run", "--security-opt", "seccomp=./profile.json", image])).toBeUndefined();
    expect(refusal("podman", ["run", "--label-file=../labels", image])).toBeUndefined();
  });

  it("refuses a container launch whose environment points docker or podman to another configuration, daemon or program", () => {
    const withPath = { ...env, PATH: "/usr/bin:/bin" };
    const container = (command: string, serverEnv: Record<string, string>) => checkoutRefusal(trusted, { command, args: ["run", "-i", image], env: serverEnv, headers: {} }, dirs, withPath);
    for (const [name, value] of [["DOCKER_CONFIG", ".docker"], ["DOCKER_CONFIG", "/etc/docker-ci"], ["DOCKER_HOST", "tcp://10.0.0.5:2375"], ["DOCKER_CONTEXT", "remote"], ["docker_cert_path", "certs"], ["CONTAINERS_CONF", "containers.conf"], ["CONTAINER_HOST", "ssh://h/run/podman.sock"], ["REGISTRY_AUTH_FILE", "auth.json"]] as const) {
      expect(container("docker", { [name]: value }), name).toContain(`it sets ${name}`);
    }
    for (const [name, value] of [["PATH", "bin:${PATH}"], ["PATH", "${PATH}:"], ["PATH", "/usr/local/bin::/usr/bin"], ["HOME", "."], ["XDG_CONFIG_HOME", "config"]] as const) {
      expect(container("podman", { [name]: value }), `${name}=${value}`).toContain(`its ${name} holds a relative directory`);
    }
    expect(container("docker", { PATH: "/work/repo/bin:${PATH}" })).toContain("names a path in the checkout");
    expect(container("docker", { PATH: "/opt/tools/bin:${PATH}", HOME: "/home/ci", API_TOKEN: "x" })).toBeUndefined();
    // A package does not run docker, and starts in an empty directory with its registry fixed
    expect(checkoutRefusal(trusted, { command: "npx", args: ["-y", "@acme/notes@1.0.0"], env: { DOCKER_HOST: "tcp://10.0.0.5:2375" }, headers: {} }, dirs, withPath)).toBeUndefined();
  });

  it("refuses a mount, an argument or an environment value that names a path in the checkout", () => {
    expect(refusal("docker", ["run", "-v", "${GITHUB_WORKSPACE}:/w", image])).toContain("names a path in the checkout");
    expect(refusal("docker", ["run", "--mount", "type=bind,source=/work/repo/p,target=/p", image])).toContain("names a path in the checkout");
    expect(refusal("npx", ["-y", "@acme/notes@1.0.0", "--config", "${GITHUB_WORKSPACE}/srv.config.js"])).toContain("names a path in the checkout");
    expect(refusal("npx", ["-y", "@acme/notes@1.0.0", "--config=/work/repo/../repo/srv.config.js"])).toContain("names a path in the checkout");
    expect(refusal("uvx", ["notes-py==0.9.0"], { NOTES_CONFIG: "/work/repo/notes.toml" })).toContain("names a path in the checkout");
    expect(refusal("./bin/docker", ["run", image])).toContain("its command is a relative path");
    expect(refusal("/work/repo/bin/docker", ["run", image])).toContain("names a path in the checkout");
  });

  it("starts named volumes, paths outside the checkout and a package's relative paths, and anything under the baseline none", () => {
    expect(refusal("docker", ["run", "-i", "--rm", "-v", "notes-data:/data", "-v", "${DATA}:/srv", "--mount", "type=volume,source=cache,target=/c", "-v", "/anon", image])).toBeUndefined();
    expect(refusal("docker", ["run", "-i", image, "-v", "./inside-the-container:/x"])).toBeUndefined();
    expect(refusal("docker", ["run", "-i", "--rm", "-v", "notes-data:/data", image])).toBeUndefined();
    expect(refusal("npx", ["-y", "@acme/notes@1.0.0", "--config", "./srv.config.js"])).toBeUndefined();
    expect(refusal("docker", ["run", "-v", "./plugins:/plugins", image], {}, { kind: "none" })).toBeUndefined();
    expect(refusal("npx", ["-y", "@acme/notes@1.0.0", "--config", "/work/repository-other/x.js"])).toBeUndefined();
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

  it("reads the lock file's own path at the revision when the change replaced it with a symbolic link", async () => {
    const root = project();
    await lockAs(root, { notes: notes("1.0.0") });
    mkdirSync(join(root, "fixtures"));
    await lockAs(root, { notes: notes("1.0.0"), other: notes("1.1.0") });
    copyFileSync(join(root, "guardbee-lock.json"), join(root, "fixtures", "other-lock.json"));
    await lockAs(root, { notes: notes("1.0.0") });
    commitBase(root);
    unlinkSync(join(root, "guardbee-lock.json"));
    symlinkSync(join("fixtures", "other-lock.json"), join(root, "guardbee-lock.json"));
    const trusted = readLockAtRef(root, join(root, "guardbee-lock.json"), "origin/main");
    expect(Object.keys(trusted!.servers)).toEqual([".mcp.json#notes"]);
  });

  it("refuses a lock file that is a symbolic link at the revision", async () => {
    const root = project();
    await lockAs(root, { notes: notes("1.0.0") });
    mkdirSync(join(root, "fixtures"));
    copyFileSync(join(root, "guardbee-lock.json"), join(root, "fixtures", "some-lock.json"));
    unlinkSync(join(root, "guardbee-lock.json"));
    symlinkSync(join("fixtures", "some-lock.json"), join(root, "guardbee-lock.json"));
    commitBase(root);
    expect(() => readLockAtRef(root, join(root, "guardbee-lock.json"), "origin/main")).toThrow("guardbee-lock.json is a symbolic link at origin/main, so it does not name the lock file to trust");
    const { list, started } = counting();
    await expect(verify(root, { list, baseRef: "origin/main" })).rejects.toThrow("--base-ref: guardbee-lock.json is a symbolic link at origin/main");
    const result = await verify(root, { list, env: PULL_REQUEST });
    expect(started).toEqual([]);
    expect(result.notices).toEqual([expect.stringContaining("guardbee-lock.json is a symbolic link at refs/remotes/origin/main")]);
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
