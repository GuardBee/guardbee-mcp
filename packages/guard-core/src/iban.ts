/**
 * BBAN length (the part after the country code and check digits) per country,
 * from the SWIFT IBAN registry. An exact length keeps the match from running
 * into the next word. Turkey has its own pattern in pii.ts.
 */
const NUMERIC: Record<number, string> = {
  11: "NO", 12: "BE", 14: "DK FI FO GL SD", 15: "SI", 16: "AT BA EE LT MN XK", 17: "HR", 18: "CR DE ME RS VA",
  19: "AE IL SO TL", 20: "CZ ES SE SK TN", 21: "LY PT ST", 22: "IS", 23: "BI DJ MR", 24: "HU PL", 25: "EG",
};
const ALPHANUMERIC: Record<number, string> = {
  14: "FK NL", 15: "MK", 16: "KZ LU", 17: "CH LI LV", 18: "BG BH GB GE IE", 19: "GI IQ OM", 20: "AD MD PK SA VG",
  23: "FR GR IT MC SM", 24: "AL AZ BY CY DO GT HN LB NI SV", 25: "BR PS QA UA", 26: "JO KW MU YE", 27: "MT SC", 28: "LC", 29: "RU",
};

const GAP = "[^\\S\\r\\n]?-?";
const group = (table: Record<number, string>, char: string) =>
  Object.entries(table).map(([length, countries]) => `(?:${countries.replace(/ /g, "|")})\\d{2}(?:${GAP}${char}){${length}}`);

/** An IBAN of any country but Turkey, compact or in groups. Confirm with `isValidIban`. Never starts inside a UUID. */
export const FOREIGN_IBAN = new RegExp(`(?<![0-9A-F]{4}-)\\b(?=[A-Z]{2}\\d{2})(?:${[...group(NUMERIC, "\\d"), ...group(ALPHANUMERIC, "[A-Z0-9]")].join("|")})(?![A-Z0-9])`, "gi");
