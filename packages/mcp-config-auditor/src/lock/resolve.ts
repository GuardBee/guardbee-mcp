import {
  checkNpmProvenance,
  checkOciProvenance,
  checkPypiProvenance,
  lockedProvenance,
  parseLaunch,
  withoutDigest,
  type BundleVerifier,
  type LaunchTarget,
  type LockedArtifact,
  type LockedProvenance,
  type ProvenanceResult,
} from "@guardbee/guard-core";

/** Where and how registries are asked. Every field has a default for real use; tests pass their own. */
export interface RegistryOptions {
  /** npm registry; default https://registry.npmjs.org. */
  registry?: string;
  /** PyPI index; default https://pypi.org. */
  pypiIndex?: string;
  /** Per-request timeout in milliseconds; default 30000. */
  timeoutMs?: number;
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
  /** Sigstore check of attestations; default the public-good verifier from `@guardbee/guard-core/sigstore`. */
  verifyBundle?: BundleVerifier;
  /** Loads `@guardbee/guard-core/sigstore`; tests pass one that fails, as when the packages are not installed. */
  loadSigstore?: () => Promise<typeof import("@guardbee/guard-core/sigstore")>;
}

/** The registry target of a stdio server, or undefined for a command with no registry artifact. */
export function launchTarget(command: string | undefined, args: readonly string[]): LaunchTarget | undefined {
  return command ? parseLaunch(command, args) : undefined;
}

import { isModuleNotFound, missingSigstoreMessage, SIGNATURE_CHECK_PREFIX } from "./optional.js";

let defaultVerifier: BundleVerifier | undefined;
/** Why the Sigstore packages could not load, once they failed to. */
let sigstoreUnavailable: string | undefined;

/**
 * A verifier that loads the Sigstore packages on the first attestation: a run
 * that meets none never loads the crypto packages, so the rest works on
 * Node.js 18 and without the optional packages. They need Node.js 20.17 or
 * 22.9 and later.
 */
function lazySigstore(load: () => Promise<typeof import("@guardbee/guard-core/sigstore")>, cache: boolean): BundleVerifier {
  return async (bundle, artifact) => {
    let verifier = cache ? defaultVerifier : undefined;
    if (!verifier) {
      try {
        verifier = (await load()).sigstoreVerifier();
        if (cache) defaultVerifier = verifier;
      } catch (err) {
        sigstoreUnavailable = isModuleNotFound(err)
          ? missingSigstoreMessage()
          : `${SIGNATURE_CHECK_PREFIX}Node.js 20.17 or 22.9 and later; the Sigstore packages did not load: ${err instanceof Error ? err.message : String(err)}`;
        throw new Error(sigstoreUnavailable);
      }
    }
    return verifier(bundle, artifact);
  };
}

/** Why the Sigstore packages did not load on this Node.js, once they failed to; a check that needs them could not run. */
export function sigstoreLoadFailure(): string | undefined {
  return sigstoreUnavailable;
}

/** A signature the verifier could not load to check is not an invalid one: nothing was checked. */
function unchecked(result: ProvenanceResult): ProvenanceResult {
  if (result.status !== "invalid" || sigstoreUnavailable === undefined || !result.reason.includes(sigstoreUnavailable)) return result;
  return { ...result, status: "error", reason: sigstoreUnavailable };
}

function timedFetch(options: RegistryOptions): (url: string, init?: RequestInit) => Promise<Response> {
  const base = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? 30_000;
  return (url, init) => base(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
}

/**
 * Resolves `spec` of the target's package, or the image reference, on its
 * registry: the exact version or digest, the integrity and the provenance
 * check, as one `ProvenanceResult`. `spec` overrides the configured one, so
 * a locked version can be checked again.
 */
export async function checkTarget(target: LaunchTarget, options: RegistryOptions, spec?: string): Promise<ProvenanceResult> {
  return unchecked(await checkRegistry(target, options, spec));
}

function checkRegistry(target: LaunchTarget, options: RegistryOptions, spec?: string): Promise<ProvenanceResult> {
  const verifyBundle = options.verifyBundle ?? (options.loadSigstore ? lazySigstore(options.loadSigstore, false) : lazySigstore(() => import("@guardbee/guard-core/sigstore"), true));
  const fetchImpl = timedFetch(options);
  if (target.ecosystem === "npm") {
    return checkNpmProvenance(target.name, spec ?? target.spec, { verifyBundle, fetch: fetchImpl, ...(options.registry ? { registry: options.registry } : {}) });
  }
  if (target.ecosystem === "pypi") {
    return checkPypiProvenance(target.name, spec ?? target.spec, { verifyBundle, fetch: fetchImpl, ...(options.pypiIndex ? { index: options.pypiIndex } : {}) });
  }
  const reference = spec === undefined ? target.reference : `${withoutDigest(target.reference)}@${spec}`;
  return checkOciProvenance(reference, { verifyBundle, fetch: fetchImpl });
}

/** The artifact a lock records for a resolved target. */
export function lockedArtifact(target: LaunchTarget, result: ProvenanceResult): LockedArtifact {
  if (target.ecosystem === "oci") return { ecosystem: "oci", reference: target.reference, digest: result.version! };
  return { ecosystem: target.ecosystem, name: target.name, spec: target.spec, version: result.version!, ...(result.integrity ? { integrity: result.integrity } : {}) };
}

export interface ResolvedArtifact {
  artifact: LockedArtifact;
  provenance?: LockedProvenance;
  /** The registry's answer, for messages. */
  result?: ProvenanceResult;
}

/**
 * The artifact a stdio server runs, resolved for the lock. A command with no
 * registry artifact is `local`. Throws with the registry's reason when the
 * spec cannot be resolved: the lock is then written all or not at all.
 */
export async function resolveArtifact(command: string | undefined, args: readonly string[], options: RegistryOptions): Promise<ResolvedArtifact> {
  const target = launchTarget(command, args);
  if (!target) return { artifact: { ecosystem: "local" } };
  const result = await checkTarget(target, options);
  if (result.status === "error" || !result.version) throw new Error(result.reason);
  const provenance = lockedProvenance(result);
  return { artifact: lockedArtifact(target, result), ...(provenance ? { provenance } : {}), result };
}

/** `npm:name`, `pypi:name`, `oci:reference`, `local`: how a summary names an artifact. */
export function artifactLabel(artifact: LockedArtifact | undefined): string {
  if (!artifact) return "";
  if (artifact.ecosystem === "local") return "local";
  if (artifact.ecosystem === "oci") return `oci:${withoutDigest(artifact.reference)}`;
  return `${artifact.ecosystem}:${artifact.name}`;
}

/** The exact version, or a short image digest. */
export function artifactVersion(artifact: LockedArtifact | undefined): string {
  if (!artifact || artifact.ecosystem === "local") return "";
  if (artifact.ecosystem === "oci") return `${artifact.digest.slice(0, 19)}…`;
  return artifact.version;
}
