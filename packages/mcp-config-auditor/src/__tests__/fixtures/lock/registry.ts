import { createHash } from "crypto";
import type { BundleVerifier } from "@guardbee/guard-core";

/** A published npm version as the fake registry serves it. */
export interface FakeVersion {
  /** Tarball bytes stand-in: the integrity is derived from it. */
  tarball: string;
  /** Signed provenance: the repository it was built from and its GitHub ids. */
  provenance?: { repository: string; repositoryId: string; ownerId: string; workflow?: string };
}

export interface FakePackage {
  versions: Record<string, FakeVersion>;
  latest: string;
}

export const integrityOf = (tarball: string) => `sha512-${createHash("sha512").update(tarball).digest("base64")}`;

/** A Sigstore stand-in: the signer and its certificate's ids are written into the fake bundle, so no real signature is needed. */
export const fakeVerifier: BundleVerifier = async (bundle) => {
  const { fakeSigner, fakeCertificate } = bundle as { fakeSigner?: string; fakeCertificate?: { repositoryId: string; ownerId: string } };
  if (!fakeSigner) throw new Error("bad signature");
  return { subjectAlternativeName: fakeSigner, issuer: "https://token.actions.githubusercontent.com", ...fakeCertificate };
};

/**
 * Answers the npm registry requests `checkNpmProvenance` makes, from
 * `packages`. `status` forces an HTTP status on every request. Each URL asked
 * is pushed to `requests`.
 */
export function npmRegistry(packages: Record<string, FakePackage>, options: { base?: string; status?: number; requests?: string[] } = {}) {
  const base = options.base ?? "https://registry.test";
  return async (url: string): Promise<Response> => {
    options.requests?.push(url);
    if (options.status) return new Response("unavailable", { status: options.status });
    const path = decodeURIComponent(url.slice(base.length + 1));
    const json = (value: unknown) => new Response(JSON.stringify(value), { status: 200, headers: { "content-type": "application/json" } });
    const attestation = /^-\/attestations\/(.+)@([^@]+)$/.exec(path);
    if (attestation) {
      const [, name, version] = attestation as unknown as [string, string, string];
      const published = packages[name]?.versions[version];
      if (!published?.provenance) return new Response("not found", { status: 404 });
      const { repository, repositoryId, ownerId, workflow } = published.provenance;
      const statement = {
        subject: [{ name: `pkg:npm/${name}@${version}`, digest: { sha512: Buffer.from(integrityOf(published.tarball).slice(7), "base64").toString("hex") } }],
        predicateType: "https://slsa.dev/provenance/v1",
        predicate: {
          buildDefinition: {
            externalParameters: { workflow: { repository } },
            internalParameters: { github: { repository_id: repositoryId, repository_owner_id: ownerId } },
            resolvedDependencies: [{ uri: `git+${repository}`, digest: { gitCommit: "0123456789abcdef0123456789abcdef01234567" } }],
          },
        },
      };
      const bundle = { fakeSigner: `${repository}/${workflow ?? ".github/workflows/release.yml"}@refs/tags/v${version}`, fakeCertificate: { repositoryId, ownerId }, dsseEnvelope: { payload: Buffer.from(JSON.stringify(statement)).toString("base64") } };
      return json({ attestations: [{ predicateType: "https://slsa.dev/provenance/v1", bundle }] });
    }
    for (const [name, pkg] of Object.entries(packages)) {
      if (path === name) return json({ "dist-tags": { latest: pkg.latest }, versions: Object.fromEntries(Object.keys(pkg.versions).map((v) => [v, {}])) });
      const prefix = `${name}/`;
      if (path.startsWith(prefix)) {
        const version = path.slice(prefix.length);
        const published = pkg.versions[version];
        if (!published) return new Response("not found", { status: 404 });
        return json({
          name,
          version,
          dist: { integrity: integrityOf(published.tarball), ...(published.provenance ? { attestations: { url: `${base}/-/attestations/${name}@${version}` } } : {}) },
        });
      }
    }
    return new Response("not found", { status: 404 });
  };
}
