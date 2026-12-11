/**
 * Personal data inside a base64, base64url or hex run ("token=MTAwMDAwMDAxNDY=",
 * a JWT payload, a hex dump) reads as noise to a regex. Every run is decoded
 * and its bytes are scanned, whatever they look like: a control byte, symbol
 * padding or invalid UTF-8 must not make a run uninteresting, because the
 * recipient strips them with one call. A run is encoded again the way it was
 * written, and only when something in it was masked, so a hash, an image or a
 * key with nothing personal in it passes unchanged.
 */

/** Long enough to hold an identifier (ten digits → 14 base64 characters); letters, digits and the base64 punctuation. */
const RUN = /(?<![A-Za-z0-9+/_-])[A-Za-z0-9+/_-]{12,}={0,2}(?![A-Za-z0-9+/_=-])/g;

/**
 * Decoded runs nest (base64 of a JSON with a base64 field). Runs are decoded
 * this many layers deep; a run at the last layer whose bytes still hold an
 * encoded run is masked whole, since nothing can be said about what it
 * carries. Real data seldom nests past two layers, and a word that only
 * looks like base64 decodes to noise with no run in it, so the bound is
 * reached on purpose, not by accident.
 */
export const MAX_ENCODED_DEPTH = 5;

type Encoding = "hex" | "base64" | "base64url";

interface Decoded {
  /** The bytes as UTF-8, each byte that is not part of valid UTF-8 as a lone surrogate U+DC80–U+DCFF. */
  text: string;
  encoding: Encoding;
  padded: boolean;
}

const UTF8 = new TextDecoder("utf-8", { fatal: true });

/** Length of the valid UTF-8 sequence at `at`, or 0. */
function sequenceAt(bytes: Buffer, at: number): number {
  const lead = bytes[at]!;
  if (lead < 0x80) return 1;
  const [length, min, max] = lead >= 0xc2 && lead <= 0xdf ? [2, 0x80, 0xbf] : lead === 0xe0 ? [3, 0xa0, 0xbf] : lead === 0xed ? [3, 0x80, 0x9f] : lead >= 0xe1 && lead <= 0xef ? [3, 0x80, 0xbf] : lead === 0xf0 ? [4, 0x90, 0xbf] : lead === 0xf4 ? [4, 0x80, 0x8f] : lead >= 0xf1 && lead <= 0xf3 ? [4, 0x80, 0xbf] : [0, 0, 0];
  if (length === 0 || at + length > bytes.length) return 0;
  const second = bytes[at + 1]!;
  if (second < min || second > max) return 0;
  for (let i = 2; i < length; i++) if ((bytes[at + i]! & 0xc0) !== 0x80) return 0;
  return length;
}

/**
 * The bytes as text, never refused and losing none of them: valid UTF-8 is
 * read as characters, so a zero-width character between digits is still
 * the one normalization removes, and every other byte becomes a lone
 * surrogate, which valid UTF-8 cannot hold, so the text maps back exactly.
 */
function view(bytes: Buffer): string {
  try {
    return UTF8.decode(bytes);
  } catch {
    let out = "";
    let start = 0;
    for (let at = 0; at < bytes.length; ) {
      const length = sequenceAt(bytes, at);
      if (length > 0) {
        at += length;
        continue;
      }
      out += bytes.subarray(start, at).toString("utf8") + String.fromCharCode(0xdc00 + bytes[at]!);
      start = ++at;
    }
    return out + bytes.subarray(start).toString("utf8");
  }
}

/** A byte view() escaped. */
const ESCAPED = /[\uDC80-\uDCFF]/u;
const ESCAPED_ALL = /([\uDC80-\uDCFF]+)/u;

/** The bytes view() read `text` from. */
function bytesFrom(text: string): Buffer {
  if (!ESCAPED.test(text)) return Buffer.from(text, "utf8");
  return Buffer.concat(text.split(ESCAPED_ALL).map((part, index) => (index % 2 === 0 ? Buffer.from(part, "utf8") : Buffer.from([...part].map((char) => char.charCodeAt(0) - 0xdc00)))));
}

/** Readable: valid UTF-8 with no control characters besides tab and line breaks. */
function readable(bytes: Buffer): string | null {
  let text: string;
  try {
    text = UTF8.decode(bytes);
  } catch {
    return null;
  }
  // eslint-disable-next-line no-control-regex
  return /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(text) ? null : text;
}

/** The bytes of a run and how it was written; null when it is not hex or base64. */
function bytesOf(run: string): { bytes: Buffer; encoding: Encoding; padded: boolean } | null {
  if (/^[0-9a-fA-F]+$/.test(run) && run.length % 2 === 0) return { bytes: Buffer.from(run, "hex"), encoding: "hex", padded: false };
  // Base64 of any bytes has upper-case letters (a third of the alphabet); a long
  // lower-case word or identifier does not, and is not worth decoding
  if (!/[A-Z]/.test(run)) return null;
  const urlSafe = /[-_]/.test(run);
  if (urlSafe && /[+/]/.test(run)) return null;
  const body = run.replace(/=+$/, "");
  if (body.length % 4 === 1) return null;
  return { bytes: Buffer.from(body, urlSafe ? "base64url" : "base64"), encoding: urlSafe ? "base64url" : "base64", padded: run.endsWith("=") };
}

/** A run decoded for scanning, whatever its bytes are. */
function decode(run: string): Decoded | null {
  const raw = bytesOf(run);
  return raw ? { text: view(raw.bytes), encoding: raw.encoding, padded: raw.padded } : null;
}

/** Text that is plainly text: readable, and mostly letters, digits, punctuation and spaces. */
function prose(run: string): string | null {
  const raw = bytesOf(run);
  if (!raw) return null;
  const text = readable(raw.bytes);
  if (text === null) return null;
  // Hex of text is text; base64 words and identifiers decode to short noise: ask for a printable majority
  if (raw.encoding !== "hex" && text.replace(/[^\p{L}\p{N}\p{P}\s]/gu, "").length < text.length * 0.9) return null;
  return text;
}

function encode(text: string, { encoding, padded }: Decoded): string {
  const bytes = bytesFrom(text);
  if (encoding === "hex") return bytes.toString("hex");
  const out = bytes.toString(encoding);
  if (encoding === "base64url") return out;
  return padded ? out : out.replace(/=+$/, "");
}

/**
 * Stretches the detectors can match in: no NUL or other control byte (tab,
 * line breaks, vertical tab and form feed are whitespace and stay), no byte
 * outside valid UTF-8, at least six characters, as every pattern needs. A
 * binary blob is mostly such bytes, so it is scanned in short pieces instead
 * of as one long text.
 */
const SCANNABLE = /[^\x00-\x08\x0E-\x1F\x7F\uDC80-\uDCFF]{6,}/gu;

/** Whether `value` is base64 or hex that decodes to readable text (data, not a random key). */
export function decodesToText(value: string): boolean {
  return prose(value) !== null;
}

/** Whether `text` holds a run that decodes. */
function holdsRun(text: string): boolean {
  for (const match of text.matchAll(RUN)) if (bytesOf(match[0])) return true;
  return false;
}

/** What maskEncodedRuns does at the last layer it decodes. */
export interface EncodedRunOptions {
  /**
   * The replacement of a run whose decoded bytes hold another encoded run:
   * at the last layer that is nesting past what is decoded, so the run is
   * masked whole instead of passed on unread.
   */
  tooDeep?: (run: string) => string;
}

/** `text` with every encoded run passed through `mask` (decoded) and encoded again when it changed. */
export function maskEncodedRuns(text: string, mask: (decoded: string) => string, options: EncodedRunOptions = {}): string {
  if (text.length < 12) return text;
  return text.replace(RUN, (run) => {
    const decoded = decode(run);
    if (!decoded) return run;
    if (options.tooDeep && holdsRun(decoded.text)) return options.tooDeep(run);
    const masked = decoded.text.replace(SCANNABLE, (piece) => mask(piece));
    return masked === decoded.text ? run : encode(masked, decoded);
  });
}
