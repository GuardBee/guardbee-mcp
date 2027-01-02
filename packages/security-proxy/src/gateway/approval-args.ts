/**
 * The arguments as the person who approves sees them. A cut at a fixed length
 * would let a long value push the rest out of view (a `bcc` after a long
 * `note`), so each value is shortened on its own and every field stays.
 */

interface Limits {
  /** Characters of one text. */
  text: number;
  /** Items of one list. */
  items: number;
}

/** Tried in order until the result fits. */
const LIMITS: Limits[] = [
  { text: 400, items: 200 },
  { text: 160, items: 50 },
  { text: 80, items: 12 },
  { text: 40, items: 6 },
];

const INCOMPLETE = "WARNING: too many arguments to show. Not everything this call sends is visible below.";

/** JSON text, with characters that show nothing or reorder the line written as \\u escapes. */
const quote = (text: string) =>
  JSON.stringify(text).replace(/[\p{Cf}\p{Zl}\p{Zp}\u115f\u1160\u3164\uffa0\u034f\ufe00-\ufe0f]/gu, (ch) => [...Array(ch.length).keys()].map((i) => `\\u${ch.charCodeAt(i).toString(16).padStart(4, "0")}`).join(""));

/** The start and the end of a text, with what is missing between them said outside the quotes. */
function shorten(text: string, max: number): string {
  if (text.length <= max) return quote(text);
  const tail = Math.floor(max / 4);
  return `${quote(text.slice(0, max - tail))} … ${text.length - max} characters not shown … ${quote(text.slice(-tail))}`;
}

function render(value: unknown, limits: Limits, indent: string): string {
  if (typeof value === "string") return shorten(value, limits.text);
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  const inner = `${indent}  `;
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    const lines = (items: unknown[]) => items.map((item) => `${inner}${render(item, limits, inner)}`);
    if (value.length <= limits.items) return `[\n${lines(value).join(",\n")}\n${indent}]`;
    const tail = Math.ceil(limits.items / 4);
    const shown = [...lines(value.slice(0, limits.items - tail)), `${inner}… ${value.length - limits.items} items not shown …`, ...lines(value.slice(-tail))];
    return `[\n${shown.join(",\n")}\n${indent}]`;
  }
  const entries = Object.entries(value);
  if (entries.length === 0) return "{}";
  return `{\n${entries.map(([key, item]) => `${inner}${shorten(key, limits.text)}: ${render(item, limits, inner)}`).join(",\n")}\n${indent}}`;
}

/** At most `max` characters. When even the shortest form does not fit, it says so first. */
export function describeArgs(args: unknown, max: number): string {
  // What is sent: toJSON applied, undefined fields gone
  const sent: unknown = JSON.parse(JSON.stringify(args) ?? "null");
  let text = "";
  for (const limits of LIMITS) {
    text = render(sent, limits, "");
    if (text.length <= max) return text;
  }
  const fields = sent !== null && typeof sent === "object" ? Object.keys(sent) : [];
  const head = `${INCOMPLETE}\nFields (${fields.length}): ${shorten(fields.join(", "), Math.floor(max / 4))}\n`;
  return `${head}${text.slice(0, max - head.length - 2)}\n…`;
}
