/**
 * The identity a Fulcio signing certificate carries in its extensions. The
 * certificate is what a Sigstore verifier checks, so what it says about the
 * build comes from Fulcio, not from the signer: a workflow can write any
 * statement, but not its own certificate.
 *
 * This is a small DER reader for the extensions of one certificate, with
 * every length checked against its parent. It verifies nothing: read a
 * certificate only after its bundle verified.
 */

/** Source Repository Identifier: GitHub's numeric id of the repository the workflow ran in. */
const SOURCE_REPOSITORY_ID = "1.3.6.1.4.1.57264.1.15";
/** Source Repository Owner Identifier: GitHub's numeric id of the account that owns it. */
const SOURCE_REPOSITORY_OWNER_ID = "1.3.6.1.4.1.57264.1.17";

const SEQUENCE = 0x30;
const EXTENSIONS = 0xa3;
const OBJECT_IDENTIFIER = 0x06;
const OCTET_STRING = 0x04;
const UTF8_STRING = 0x0c;

interface Element {
  tag: number;
  /** First byte of the value. */
  start: number;
  /** One past the last byte of the value. */
  end: number;
}

/** The element at `at`, within `limit`; undefined when it does not fit or uses a form a certificate does not need. */
function element(der: Uint8Array, at: number, limit: number): Element | undefined {
  if (at + 2 > limit) return undefined;
  const tag = der[at]!;
  // High tag numbers do not occur in the parts read here
  if ((tag & 0x1f) === 0x1f) return undefined;
  let length = der[at + 1]!;
  let start = at + 2;
  if (length & 0x80) {
    const bytes = length & 0x7f;
    if (bytes === 0 || bytes > 4 || start + bytes > limit) return undefined;
    length = 0;
    for (let i = 0; i < bytes; i++) length = length * 256 + der[start++]!;
  }
  if (start + length > limit) return undefined;
  return { tag, start, end: start + length };
}

/** The elements inside a constructed element, or undefined when they do not fill it exactly. */
function children(der: Uint8Array, parent: Element): Element[] | undefined {
  const found: Element[] = [];
  for (let at = parent.start; at < parent.end; ) {
    const child = element(der, at, parent.end);
    if (!child) return undefined;
    found.push(child);
    at = child.end;
  }
  return found;
}

/** A DER object identifier's value as dotted text. */
function objectIdentifier(der: Uint8Array, oid: Element): string | undefined {
  if (oid.end <= oid.start) return undefined;
  const first = der[oid.start]!;
  const arcs = first < 80 ? [Math.floor(first / 40), first % 40] : [2, first - 80];
  let value = 0;
  for (let at = oid.start + 1; at < oid.end; at++) {
    const byte = der[at]!;
    value = value * 128 + (byte & 0x7f);
    if (value > Number.MAX_SAFE_INTEGER / 128) return undefined;
    if (!(byte & 0x80)) {
      arcs.push(value);
      value = 0;
    }
  }
  return arcs.join(".");
}

/** Extension OID → its `extnValue` bytes, for the extensions of a DER certificate. */
function extensions(der: Uint8Array): Map<string, Uint8Array> {
  const found = new Map<string, Uint8Array>();
  const certificate = element(der, 0, der.length);
  if (certificate?.tag !== SEQUENCE) return found;
  const tbs = children(der, certificate)?.[0];
  if (tbs?.tag !== SEQUENCE) return found;
  const wrapper = children(der, tbs)?.find((item) => item.tag === EXTENSIONS);
  const list = wrapper ? children(der, wrapper)?.[0] : undefined;
  if (list?.tag !== SEQUENCE) return found;
  for (const extension of children(der, list) ?? []) {
    const parts = extension.tag === SEQUENCE ? children(der, extension) : undefined;
    const oid = parts?.[0];
    const value = parts?.[parts.length - 1];
    if (oid?.tag !== OBJECT_IDENTIFIER || value?.tag !== OCTET_STRING) continue;
    const id = objectIdentifier(der, oid);
    if (id) found.set(id, der.subarray(value.start, value.end));
  }
  return found;
}

/** The text of an extension whose value is a DER UTF8String, as Fulcio writes every extension from `.1.8` on. */
function utf8Extension(value: Uint8Array | undefined): string | undefined {
  if (!value) return undefined;
  const text = element(value, 0, value.length);
  if (text?.tag !== UTF8_STRING || text.end !== value.length) return undefined;
  return new TextDecoder("utf-8", { fatal: false }).decode(value.subarray(text.start, text.end));
}

/** The GitHub ids a Fulcio certificate names, each only when present and a decimal number. */
export interface FulcioIdentity {
  repositoryId?: string;
  ownerId?: string;
}

/** The source repository and owner ids in a DER certificate's Fulcio extensions. Never throws: bytes that are not a certificate give `{}`. */
export function fulcioIdentity(der: Uint8Array): FulcioIdentity {
  const found = extensions(der);
  const id = (oid: string) => {
    const text = utf8Extension(found.get(oid));
    return text !== undefined && /^\d+$/.test(text) ? text : undefined;
  };
  const repositoryId = id(SOURCE_REPOSITORY_ID);
  const ownerId = id(SOURCE_REPOSITORY_OWNER_ID);
  return { ...(repositoryId ? { repositoryId } : {}), ...(ownerId ? { ownerId } : {}) };
}

type VerificationMaterial = { certificate?: { rawBytes?: unknown }; x509CertificateChain?: { certificates?: { rawBytes?: unknown }[] }; publicKey?: unknown } | null | undefined;

/**
 * How many of the verification material's one-of fields a bundle in its
 * JSON form sets: `certificate`, `x509CertificateChain` and `publicKey`. A
 * verifier reads one of them, so a bundle that sets two can show a reader
 * another certificate than the one that was checked.
 */
export function verificationMaterialCount(bundle: unknown): number {
  const material = (bundle as { verificationMaterial?: VerificationMaterial } | null)?.verificationMaterial;
  if (!material || typeof material !== "object") return 0;
  return (["certificate", "x509CertificateChain", "publicKey"] as const).filter((field) => material[field] !== undefined && material[field] !== null).length;
}

/**
 * The signing certificate of a Sigstore bundle in its JSON form: the leaf of
 * a chain, or the single certificate of a v0.3 bundle. Undefined when there
 * is none, or when the bundle sets both, since a verifier checks only one of
 * them.
 */
export function bundleCertificate(bundle: unknown): Uint8Array | undefined {
  if (verificationMaterialCount(bundle) > 1) return undefined;
  const material = (bundle as { verificationMaterial?: VerificationMaterial } | null)?.verificationMaterial;
  const raw = material?.certificate?.rawBytes ?? material?.x509CertificateChain?.certificates?.[0]?.rawBytes;
  if (typeof raw !== "string" || raw === "") return undefined;
  return new Uint8Array(Buffer.from(raw, "base64"));
}
