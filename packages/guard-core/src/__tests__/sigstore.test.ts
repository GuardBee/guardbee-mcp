import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bundleCertificate, fulcioIdentity } from "../fulcio.js";
import { checkNpmProvenance } from "../provenance.js";
import { sigstoreVerifier } from "../sigstore.js";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")) as unknown;
const manifest = fixture("provenance/guard-core-1.1.0.json");
const attestations = fixture("provenance/guard-core-1.1.0.attestations.json") as { attestations: { predicateType: string; bundle: { dsseEnvelope: { payload: string } } }[] };
// The Sigstore public-good trust root, so the real signature check runs offline
const verifyBundle = sigstoreVerifier({ trustedRoot: fixture("sigstore-trusted-root.json") });
const slsa = () => structuredClone(attestations.attestations.find((a) => a.predicateType.startsWith("https://slsa.dev/"))!);

describe("sigstoreVerifier", () => {
  it("verifies a real npm provenance bundle and names the signing workflow", async () => {
    const signer = await verifyBundle(slsa().bundle);
    expect(signer).toEqual({
      subjectAlternativeName: "https://github.com/GuardBee/guardbee-mcp/.github/workflows/release.yml@refs/heads/main",
      issuer: "https://token.actions.githubusercontent.com",
      repositoryId: "1365944854",
      ownerId: "296794741",
    });
  });

  it("rejects a bundle whose statement was changed after signing", async () => {
    const tampered = slsa();
    const statement = JSON.parse(Buffer.from(tampered.bundle.dsseEnvelope.payload, "base64").toString("utf8")) as { subject: { name: string }[] };
    statement.subject[0]!.name = "pkg:npm/evil@1.0.0";
    tampered.bundle.dsseEnvelope.payload = Buffer.from(JSON.stringify(statement)).toString("base64");
    await expect(verifyBundle(tampered.bundle)).rejects.toThrow();
  });

  /** The SLSA bundle in the v0.2 form, whose certificate travels as a chain. */
  const asChain = () => {
    const bundle = slsa().bundle as { mediaType?: string; verificationMaterial: Record<string, unknown> & { certificate?: { rawBytes: string } } };
    bundle.mediaType = "application/vnd.dev.sigstore.bundle+json;version=0.2";
    bundle.verificationMaterial["x509CertificateChain"] = { certificates: [{ rawBytes: bundle.verificationMaterial.certificate!.rawBytes }] };
    delete bundle.verificationMaterial.certificate;
    return bundle;
  };

  it("reads the ids of a v0.2 bundle from its certificate chain", async () => {
    await expect(verifyBundle(asChain())).resolves.toMatchObject({ repositoryId: "1365944854", ownerId: "296794741" });
  });

  it("refuses a bundle with both a certificate and a chain, so no id comes from a certificate that was not verified", async () => {
    // The chain holds the real certificate, which the verifier checks; the single certificate is forged with other ids
    const bundle = asChain();
    const forged = Buffer.from(bundleCertificate(slsa().bundle)!);
    for (let at = forged.indexOf("1365944854"); at !== -1; at = forged.indexOf("1365944854", at + 1)) Buffer.from("9999999999").copy(forged, at);
    bundle.verificationMaterial.certificate = { rawBytes: forged.toString("base64") };
    await expect(verifyBundle(bundle)).rejects.toThrow(/both a certificate and a certificate chain/);
    expect(bundleCertificate(bundle)).toBeUndefined();
  });

  it("gives checkNpmProvenance the identity a lock file records", async () => {
    const REGISTRY = "https://registry.test";
    const routes: Record<string, unknown> = {
      [`${REGISTRY}/@guardbee%2fguard-core`]: { "dist-tags": { latest: "1.1.0" }, versions: { "1.1.0": {} } },
      [`${REGISTRY}/@guardbee%2fguard-core/1.1.0`]: manifest,
      "https://registry.npmjs.org/-/npm/v1/attestations/@guardbee%2fguard-core@1.1.0": attestations,
    };
    const fetch = async (url: string) => (url in routes ? new Response(JSON.stringify(routes[url])) : new Response("not found", { status: 404 }));
    const result = await checkNpmProvenance("@guardbee/guard-core", "", { verifyBundle, fetch, registry: REGISTRY });
    expect(result).toMatchObject({
      status: "verified",
      sourceRepository: "https://github.com/guardbee/guardbee-mcp",
      repositoryId: "1365944854",
      ownerId: "296794741",
      signer: "https://github.com/GuardBee/guardbee-mcp/.github/workflows/release.yml@refs/heads/main",
      issuer: "https://token.actions.githubusercontent.com",
    });
  });
});

describe("fulcioIdentity", () => {
  const certificate = () => bundleCertificate(slsa().bundle)!;
  /** The certificate with each occurrence of `from` replaced by `to`, of the same length: DER lengths stay valid. */
  const patched = (from: number[], to: number[]) => {
    const der = Buffer.from(certificate());
    for (let at = der.indexOf(Buffer.from(from)); at !== -1; at = der.indexOf(Buffer.from(from), at + 1)) Buffer.from(to).copy(der, at);
    return new Uint8Array(der);
  };
  // 1.3.6.1.4.1.57264.1.15 and .17, DER-encoded
  const REPOSITORY_ID_OID = [0x06, 0x0a, 0x2b, 0x06, 0x01, 0x04, 0x01, 0x83, 0xbf, 0x30, 0x01, 0x0f];
  const OWNER_ID_OID = [0x06, 0x0a, 0x2b, 0x06, 0x01, 0x04, 0x01, 0x83, 0xbf, 0x30, 0x01, 0x11];

  it("reads the source repository and owner ids from a real Fulcio certificate", () => {
    expect(fulcioIdentity(certificate())).toEqual({ repositoryId: "1365944854", ownerId: "296794741" });
  });

  it("reads what the certificate says, not what the statement says", () => {
    const der = patched([...Buffer.from("1365944854")], [...Buffer.from("9999999999")]);
    expect(fulcioIdentity(der)).toEqual({ repositoryId: "9999999999", ownerId: "296794741" });
  });

  it("leaves out an id the certificate has no extension for", () => {
    expect(fulcioIdentity(patched(REPOSITORY_ID_OID, [...REPOSITORY_ID_OID.slice(0, -1), 0x7f]))).toEqual({ ownerId: "296794741" });
    expect(fulcioIdentity(patched(OWNER_ID_OID, [...OWNER_ID_OID.slice(0, -1), 0x7e]))).toEqual({ repositoryId: "1365944854" });
  });

  it("gives nothing for bytes that are not a certificate, without throwing", () => {
    expect(fulcioIdentity(new Uint8Array([0x30, 0x82, 0xff, 0xff, 0x01]))).toEqual({});
    expect(fulcioIdentity(certificate().slice(0, 200))).toEqual({});
    expect(bundleCertificate({})).toBeUndefined();
  });
});
