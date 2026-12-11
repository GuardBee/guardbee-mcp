import { readFileSync } from "node:fs";
import { devNull } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkNpmProvenance,
  checkPypiProvenance,
  normalizeRepositoryUrl,
  parseImageReference,
  parseLaunch,
  pinLaunchArgs,
  pinLaunchEnv,
  pinnedArgument,
  pypiAttestationToBundle,
  trimTrailingSlashes,
  resolveNpmVersion,
  type BundleVerifier,
  type LaunchTarget,
} from "../provenance.js";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/provenance/${name}`, import.meta.url), "utf8")) as Record<string, unknown>;
const manifest = fixture("guard-core-1.1.0.json") as { dist: Record<string, unknown>; repository: unknown };
const attestations = fixture("guard-core-1.1.0.attestations.json");

const REGISTRY = "https://registry.test";
const RELEASE_SAN = "https://github.com/GuardBee/guardbee-mcp/.github/workflows/release.yml@refs/heads/main";
const signedBy = (san: string, ids: { repositoryId?: string; ownerId?: string } = {}): BundleVerifier => async () => ({ subjectAlternativeName: san, issuer: "https://token.actions.githubusercontent.com", ...ids });
/** The ids the certificate of the real guard-core 1.1.0 bundle carries. */
const CERT_IDS = { repositoryId: "1365944854", ownerId: "296794741" };

/** A registry serving @guardbee/guard-core 1.0.0 and 1.1.0, with `version` replaced as given. */
function registry(version: Record<string, unknown> = manifest, served: Record<string, unknown> = attestations) {
  const routes: Record<string, unknown> = {
    [`${REGISTRY}/@guardbee%2fguard-core`]: { "dist-tags": { latest: "1.1.0", next: "1.1.0" }, versions: { "1.0.0": {}, "1.1.0": {} } },
    [`${REGISTRY}/@guardbee%2fguard-core/1.1.0`]: version,
    "https://registry.npmjs.org/-/npm/v1/attestations/@guardbee%2fguard-core@1.1.0": served,
  };
  return async (url: string) => (url in routes ? new Response(JSON.stringify(routes[url])) : new Response("not found", { status: 404 }));
}

const check = (options: { verifyBundle?: BundleVerifier; fetch?: ReturnType<typeof registry> } = {}, spec = "") =>
  checkNpmProvenance("@guardbee/guard-core", spec, { verifyBundle: options.verifyBundle ?? signedBy(RELEASE_SAN), fetch: options.fetch ?? registry(), registry: REGISTRY });

describe("parseLaunch", () => {
  it.each([
    ["npx", ["-y", "@modelcontextprotocol/server-github"], { ecosystem: "npm", name: "@modelcontextprotocol/server-github", spec: "", argIndex: 1 }],
    ["npx", ["--yes", "mcp-server@1.2.3", "--port", "1"], { ecosystem: "npm", name: "mcp-server", spec: "1.2.3", argIndex: 1 }],
    ["npx", ["-y", "-p", "@scope/pkg@^2", "pkg-bin"], { ecosystem: "npm", name: "@scope/pkg", spec: "^2", argIndex: 2 }],
    ["/usr/local/bin/npx.cmd", ["--package=tool@next", "tool"], { ecosystem: "npm", name: "tool", spec: "next", argIndex: 0 }],
    ["pnpm", ["dlx", "server-x"], { ecosystem: "npm", name: "server-x", spec: "", argIndex: 1 }],
    ["uvx", ["mcp-server-fetch==2025.1.0"], { ecosystem: "pypi", name: "mcp-server-fetch", spec: "2025.1.0", argIndex: 0 }],
    ["uvx", ["--from", "git-mcp", "git-mcp-server"], { ecosystem: "pypi", name: "git-mcp", spec: "", argIndex: 1 }],
    ["uvx", ["--python", "3.12", "--with", "httpx", "tool@1.4.0"], { ecosystem: "pypi", name: "tool", spec: "1.4.0", argIndex: 4 }],
    ["uv", ["tool", "run", "mcp-server-time"], { ecosystem: "pypi", name: "mcp-server-time", spec: "", argIndex: 2 }],
    ["docker", ["run", "-i", "--rm", "-e", "TOKEN", "mcp/github"], { ecosystem: "oci", reference: "mcp/github", argIndex: 5 }],
  ])("%s %j", (command, args, expected) => {
    expect(parseLaunch(command, args)).toEqual(expected);
  });

  it("reads a digest-pinned image, and ignores commands with no registry artifact", () => {
    const digest = `sha256:${"a".repeat(64)}`;
    expect(parseLaunch("docker", ["run", "--rm", `mcp/fetch@${digest}`])).toMatchObject({ ecosystem: "oci", digest });
    expect(parseLaunch("node", ["server.js"])).toBeUndefined();
    expect(parseLaunch("npx", ["-y", "./local-dir"])).toBeUndefined();
  });
});

describe("resolveNpmVersion", () => {
  const doc = { "dist-tags": { latest: "1.4.0", beta: "2.0.0-beta.1" }, versions: { "1.3.0": {}, "1.4.0": {}, "1.5.0-rc.1": {}, "2.0.0-beta.1": {} } };
  it.each([
    ["", "1.4.0"],
    ["1.3.0", "1.3.0"],
    ["9.9.9", undefined],
    ["beta", "2.0.0-beta.1"],
    ["^1.3.0", "1.4.0"],
    ["~1.3.0", "1.3.0"],
  ])("%j → %s", (spec, expected) => {
    expect(resolveNpmVersion(doc, spec)).toBe(expected);
  });
});

describe("normalizeRepositoryUrl", () => {
  it.each([
    [{ type: "git", url: "git+https://github.com/GuardBee/guardbee-mcp.git" }, "https://github.com/guardbee/guardbee-mcp"],
    ["git@github.com:Owner/Repo.git", "https://github.com/owner/repo"],
    ["github:owner/repo", "https://github.com/owner/repo"],
    ["owner/repo", "https://github.com/owner/repo"],
    ["git+ssh://git@github.com/owner/repo.git", "https://github.com/owner/repo"],
  ])("%j → %s", (input, expected) => {
    expect(normalizeRepositoryUrl(input)).toBe(expected);
  });
});

describe("checkNpmProvenance", () => {
  it("verifies a package whose signed provenance names its tarball and repository", async () => {
    const result = await check();
    expect(result).toMatchObject({
      status: "verified",
      artifact: "npm:@guardbee/guard-core@1.1.0",
      version: "1.1.0",
      sourceRepository: "https://github.com/guardbee/guardbee-mcp",
      sourceCommit: "3aea0bc81b19b3b7095c631b97b607fa2468e0ac",
    });
  });

  it("reads the repository and owner ids from the signing certificate, and the signing identity", async () => {
    const result = await check({ verifyBundle: signedBy(RELEASE_SAN, CERT_IDS) });
    expect(result).toMatchObject({ ...CERT_IDS, signer: RELEASE_SAN, issuer: "https://token.actions.githubusercontent.com" });
  });

  it("never takes the ids from the statement alone: the signer writes it", async () => {
    const result = await check();
    expect(result.status).toBe("verified");
    expect(result).not.toHaveProperty("repositoryId");
    expect(result).not.toHaveProperty("ownerId");
  });

  it("refuses a statement whose ids differ from the certificate's", async () => {
    const result = await check({ verifyBundle: signedBy(RELEASE_SAN, { repositoryId: "1", ownerId: CERT_IDS.ownerId }) });
    expect(result).toMatchObject({ status: "invalid", repositoryId: "1", ownerId: CERT_IDS.ownerId });
    expect(result.reason).toBe("the statement names repository id 1365944854, the signing certificate 1");
  });

  it("accepts a statement with no ids, or with numeric ids that match the certificate", async () => {
    const withGithub = (github: unknown) => {
      const copy = structuredClone(attestations) as { attestations: { predicateType: string; bundle: { dsseEnvelope: { payload: string } } }[] };
      const slsa = copy.attestations.find((a) => a.predicateType.startsWith("https://slsa.dev/"))!;
      const statement = JSON.parse(Buffer.from(slsa.bundle.dsseEnvelope.payload, "base64").toString("utf8")) as { predicate: { buildDefinition: { internalParameters?: unknown } } };
      statement.predicate.buildDefinition.internalParameters = { github };
      slsa.bundle.dsseEnvelope.payload = Buffer.from(JSON.stringify(statement)).toString("base64");
      return registry(manifest, copy);
    };
    const verifyBundle = signedBy(RELEASE_SAN, CERT_IDS);
    expect(await check({ verifyBundle, fetch: withGithub({}) })).toMatchObject({ status: "verified", ...CERT_IDS });
    expect(await check({ verifyBundle, fetch: withGithub({ repository_id: 1365944854, repository_owner_id: "296794741" }) })).toMatchObject({ status: "verified", ...CERT_IDS });
    expect((await check({ verifyBundle, fetch: withGithub({ repository_id: 42 }) })).status).toBe("invalid");
  });

  it("names no signer when the signature does not verify", async () => {
    const result = await check({ verifyBundle: async () => Promise.reject(new Error("bad")) });
    expect(result).not.toHaveProperty("signer");
    expect(result).not.toHaveProperty("issuer");
  });

  it("resolves ranges and tags to the version it checks", async () => {
    expect((await check({}, "^1.0.0")).version).toBe("1.1.0");
    expect((await check({}, "next")).version).toBe("1.1.0");
    expect(await check({}, "7.0.0")).toMatchObject({ status: "error", reason: expect.stringMatching(/no version/) });
  });

  it("reports a version published without provenance as unsigned", async () => {
    const { attestations: _none, ...dist } = manifest.dist;
    expect((await check({ fetch: registry({ ...manifest, dist }) })).status).toBe("unsigned");
  });

  it("refuses a signature that does not verify", async () => {
    const result = await check({ verifyBundle: async () => Promise.reject(new Error("signature mismatch")) });
    expect(result).toMatchObject({ status: "invalid", reason: expect.stringMatching(/signature mismatch/) });
  });

  it("refuses provenance for another tarball", async () => {
    const result = await check({ fetch: registry({ ...manifest, dist: { ...manifest.dist, integrity: `sha512-${Buffer.alloc(64).toString("base64")}` } }) });
    expect(result).toMatchObject({ status: "invalid", reason: expect.stringMatching(/another tarball/) });
  });

  it("refuses a statement signed by a workflow of another repository", async () => {
    const result = await check({ verifyBundle: signedBy("https://github.com/attacker/fork/.github/workflows/release.yml@refs/heads/main") });
    expect(result).toMatchObject({ status: "invalid", reason: expect.stringMatching(/not by a workflow of/) });
  });

  it("refuses a package whose repository field names another repository", async () => {
    const result = await check({ fetch: registry({ ...manifest, repository: "github:someone/else" }) });
    expect(result).toMatchObject({ status: "invalid", reason: expect.stringMatching(/package.json names/) });
  });

  it("refuses a name that is not an npm package name, before any request", async () => {
    const result = await checkNpmProvenance("@a/b/../../-/x", "", { verifyBundle: signedBy(RELEASE_SAN), fetch: async () => Promise.reject(new Error("must not be called")) });
    expect(result).toMatchObject({ status: "error", reason: expect.stringMatching(/not an npm package name/) });
  });

  it("reports an unreachable registry as an error, not as unsigned", async () => {
    const result = await check({ fetch: async () => new Response("down", { status: 503 }) });
    expect(result.status).toBe("error");
  });
});

describe("parseImageReference", () => {
  const digest = `sha256:${"b".repeat(64)}`;
  it.each([
    ["mcp/fetch", { registry: "docker.io", repository: "mcp/fetch" }],
    ["alpine:3.20", { registry: "docker.io", repository: "library/alpine", tag: "3.20" }],
    [`ghcr.io/github/github-mcp-server:v2@${digest}`, { registry: "ghcr.io", repository: "github/github-mcp-server", tag: "v2", digest }],
    ["localhost:5000/team/server", { registry: "localhost:5000", repository: "team/server" }],
  ])("%s", (reference, expected) => {
    expect(parseImageReference(reference)).toEqual(expected);
  });
  it("refuses what is not a reference", () => {
    expect(parseImageReference("ghcr.io/x/y@sha256:short")).toBeUndefined();
    expect(parseImageReference("ghcr.io/X Y/z")).toBeUndefined();
  });
});

describe("PyPI", () => {
  it("turns a PEP 740 attestation into a Sigstore DSSE bundle", () => {
    const bundle = pypiAttestationToBundle({ envelope: { statement: "c3Q=", signature: "c2ln" }, verification_material: { certificate: "Y2VydA==", transparency_entries: [{ logIndex: "1" }] } });
    expect(bundle).toEqual({
      mediaType: "application/vnd.dev.sigstore.bundle.v0.3+json",
      verificationMaterial: { certificate: { rawBytes: "Y2VydA==" }, tlogEntries: [{ logIndex: "1" }] },
      dsseEnvelope: { payload: "c3Q=", payloadType: "application/vnd.in-toto+json", signatures: [{ sig: "c2ln", keyid: "" }] },
    });
  });

  it("refuses a project name that is not one, before any request", async () => {
    const result = await checkPypiProvenance("../evil", "", { verifyBundle: signedBy(RELEASE_SAN), fetch: async () => Promise.reject(new Error("must not be called")) });
    expect(result.status).toBe("error");
  });

  it("records the signer of a verified release, and no GitHub ids", async () => {
    const file = { filename: "x-1.0.0.tar.gz", digests: { sha256: "a".repeat(64) } };
    const statement = Buffer.from(JSON.stringify({ subject: [{ name: file.filename, digest: file.digests }] })).toString("base64");
    const san = "https://github.com/acme/x/.github/workflows/release.yml@refs/tags/v1.0.0";
    const fetch = async (url: string) =>
      url.endsWith("/json")
        ? new Response(JSON.stringify({ info: { version: "1.0.0" }, urls: [file] }))
        : new Response(JSON.stringify({ attestation_bundles: [{ publisher: { kind: "GitHub", repository: "acme/x" }, attestations: [{ envelope: { statement, signature: "c2ln" } }] }] }));
    const result = await checkPypiProvenance("x", "1.0.0", { verifyBundle: signedBy(san), fetch });
    expect(result).toMatchObject({ status: "verified", sourceRepository: "https://github.com/acme/x", signer: san, issuer: "https://token.actions.githubusercontent.com" });
    expect(result).not.toHaveProperty("repositoryId");
    expect(result).not.toHaveProperty("ownerId");
  });

  it("calls a release without attestations unsigned", async () => {
    const fetch = async (url: string) =>
      url.endsWith("/json") ? new Response(JSON.stringify({ info: { version: "1.0.0" }, urls: [{ filename: "x-1.0.0.tar.gz", digests: { sha256: "a".repeat(64) } }] })) : new Response("", { status: 404 });
    expect((await checkPypiProvenance("x", "", { verifyBundle: signedBy(RELEASE_SAN), fetch })).status).toBe("unsigned");
  });
});

describe("pinnedArgument", () => {
  const digest = `sha256:${"c".repeat(64)}`;
  it.each<[LaunchTarget, string, string, string]>([
    [{ ecosystem: "npm", name: "@scope/pkg", spec: "^1", argIndex: 1 }, "@scope/pkg@^1", "1.4.2", "@scope/pkg@1.4.2"],
    [{ ecosystem: "npm", name: "tool", spec: "next", argIndex: 0 }, "--package=tool@next", "2.0.0", "--package=tool@2.0.0"],
    [{ ecosystem: "pypi", name: "mcp-server-fetch", spec: "", argIndex: 0 }, "mcp-server-fetch", "2025.1.0", "mcp-server-fetch==2025.1.0"],
    [{ ecosystem: "oci", reference: "mcp/fetch:1", argIndex: 3 }, "mcp/fetch:1", digest, `mcp/fetch:1@${digest}`],
    [{ ecosystem: "oci", reference: `mcp/fetch@sha256:${"d".repeat(64)}`, digest: `sha256:${"d".repeat(64)}`, argIndex: 3 }, "x", digest, `mcp/fetch@${digest}`],
  ])("%j", (target, current, version, expected) => {
    expect(pinnedArgument(target, current, version)).toBe(expected);
  });

  it("pins the package argument in a copy of the args and keeps the rest", () => {
    const args = ["-y", "-p", "@scope/pkg@^2", "pkg-bin", "--port", "1"];
    const target = parseLaunch("npx", args)!;
    const pinned = pinLaunchArgs(args, target, "2.3.4");
    expect(pinned).toEqual(["-y", "-p", "@scope/pkg@2.3.4", "pkg-bin", "--port", "1"]);
    expect(args[2]).toBe("@scope/pkg@^2");
    expect(pinLaunchArgs(["run", "--rm", "mcp/fetch"], parseLaunch("docker", ["run", "--rm", "mcp/fetch"])!, digest)).toEqual(["run", "--rm", `mcp/fetch@${digest}`]);
  });

  it("trims trailing slashes without a regex", () => {
    expect(trimTrailingSlashes("https://pypi.test/")).toBe("https://pypi.test");
    expect(trimTrailingSlashes("https://pypi.test///")).toBe("https://pypi.test");
    expect(trimTrailingSlashes("https://pypi.test/simple")).toBe("https://pypi.test/simple");
    expect(trimTrailingSlashes("https://pypi.test/a/b")).toBe("https://pypi.test/a/b");
    expect(trimTrailingSlashes("/")).toBe("");
    expect(trimTrailingSlashes("")).toBe("");
    const many = `https://pypi.test${"/".repeat(200_000)}`;
    const started = Date.now();
    expect(trimTrailingSlashes(many)).toBe("https://pypi.test");
    expect(pinLaunchEnv(parseLaunch("uvx", ["mcp-server-fetch"])!, { pypiIndex: many }).UV_INDEX_URL).toBe("https://pypi.test/simple");
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it("fixes the registry and turns off the config files of the package manager", () => {
    const npm = pinLaunchEnv(parseLaunch("npx", ["-y", "pkg@1.0.0"])!, { registry: "https://registry.test/" });
    expect(npm).toEqual({
      npm_config_registry: "https://registry.test/",
      NPM_CONFIG_REGISTRY: "https://registry.test/",
      npm_config_userconfig: devNull,
      NPM_CONFIG_USERCONFIG: devNull,
      npm_config_globalconfig: join(devNull, "npmrc"),
      NPM_CONFIG_GLOBALCONFIG: join(devNull, "npmrc"),
    });
    expect(pinLaunchEnv(parseLaunch("npx", ["pkg"])!)).toMatchObject({ npm_config_registry: "https://registry.npmjs.org/" });
    expect(pinLaunchEnv(parseLaunch("uvx", ["mcp-server-fetch"])!, { pypiIndex: "https://pypi.test/" })).toEqual({
      PIP_CONFIG_FILE: devNull,
      PIP_INDEX_URL: "https://pypi.test/simple",
      UV_NO_CONFIG: "1",
      UV_DEFAULT_INDEX: "https://pypi.test/simple",
      UV_INDEX_URL: "https://pypi.test/simple",
    });
    expect(pinLaunchEnv(parseLaunch("docker", ["run", "mcp/fetch"])!)).toEqual({});
  });
});
