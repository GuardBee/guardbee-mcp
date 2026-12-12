import os from "node:os";
import path from "node:path";
import { bundleFromJSON, type Bundle } from "@sigstore/bundle";
import { TrustedRoot } from "@sigstore/protobuf-specs";
import { getTrustedRoot } from "@sigstore/tuf";
import { Verifier, toSignedEntity, toTrustMaterial } from "@sigstore/verify";
import { fulcioIdentity, verificationMaterialCount } from "./fulcio.js";
import type { BundleVerifier } from "./provenance.js";

/**
 * The Sigstore signature check the provenance functions take as
 * `verifyBundle`, shared by the proxy and `guardbee lock`.
 *
 * Import it from `@guardbee/guard-core/sigstore`. The main entry point stays
 * free of crypto dependencies: the `@sigstore/*` packages are optional peer
 * dependencies, which a package importing this path lists as its own
 * dependencies. They need Node.js 20.17 or 22.9 and later.
 */

export interface SigstoreVerifierOptions {
  /** Use only the trust root already in the cache: no TUF request. */
  offline?: boolean;
  /** Where the TUF client keeps the trust root; default ~/.guardbee/sigstore. */
  cachePath?: string;
  /**
   * A trust root in its JSON form, used as it is instead of the one from
   * TUF. Tests pass a saved copy so the real check runs without a network.
   */
  trustedRoot?: unknown;
}

/** The certificate in the one-of field the verifier read: the leaf of a chain, or the single certificate. */
function verifiedCertificate(bundle: Bundle): Uint8Array | undefined {
  const content = bundle.verificationMaterial.content;
  if (content?.$case === "certificate") return content.certificate.rawBytes;
  if (content?.$case === "x509CertificateChain") return content.x509CertificateChain.certificates[0]?.rawBytes;
  return undefined;
}

/**
 * Sigstore verification with the public-good trust root, fetched through TUF
 * the first time a bundle needs it. Every bundle needs a transparency-log
 * entry and an SCT for its certificate. The verifier reports the
 * certificate's SAN, OIDC issuer and GitHub repository and owner ids, and
 * throws when the bundle does not hold.
 */
export function sigstoreVerifier(options: SigstoreVerifierOptions = {}): BundleVerifier {
  let verifier: Promise<Verifier> | undefined;
  const load = async () => {
    const root = options.trustedRoot
      ? TrustedRoot.fromJSON(options.trustedRoot)
      : await getTrustedRoot({ cachePath: options.cachePath ?? path.join(os.homedir(), ".guardbee", "sigstore"), forceCache: options.offline ?? false });
    return new Verifier(toTrustMaterial(root), { tlogThreshold: 1, ctlogThreshold: 1 });
  };
  return async (json, artifact) => {
    // The parser keeps one of the one-of fields and drops the rest: a second one could only mislead a reader
    if (verificationMaterialCount(json) > 1) throw new Error("the bundle holds both a certificate and a certificate chain, or a public key with either; only one can be what was verified");
    verifier ??= load();
    const bundle = bundleFromJSON(json);
    const signer = (await verifier).verify(toSignedEntity(bundle, artifact ? Buffer.from(artifact) : undefined));
    // The certificate the verifier checked, so its extensions are Fulcio's word
    const certificate = verifiedCertificate(bundle);
    return {
      ...(signer.identity?.subjectAlternativeName ? { subjectAlternativeName: signer.identity.subjectAlternativeName } : {}),
      ...(signer.identity?.extensions?.issuer ? { issuer: signer.identity.extensions.issuer } : {}),
      ...(certificate ? fulcioIdentity(certificate) : {}),
    };
  };
}
