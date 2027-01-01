// Checksum validators — run after a regex match to keep false positives low.

/** Turkish national ID (TC Kimlik No) checksum — the standard 11-digit algorithm. */
export function isValidTcKimlik(raw: string): boolean {
  const d = raw.replace(/\D/g, "");
  if (d.length !== 11 || d[0] === "0") return false;
  const digits = d.split("").map(Number);
  const oddSum = digits[0] + digits[2] + digits[4] + digits[6] + digits[8];
  const evenSum = digits[1] + digits[3] + digits[5] + digits[7];
  const d10 = ((oddSum * 7 - evenSum) % 10 + 10) % 10;
  const first10Sum = digits.slice(0, 10).reduce((a, b) => a + b, 0);
  const d11 = first10Sum % 10;
  return d10 === digits[9] && d11 === digits[10];
}

/** Luhn checksum for credit card numbers. */
export function isValidLuhn(raw: string): boolean {
  const d = raw.replace(/[\s-]/g, "");
  if (!/^\d{13,19}$/.test(d)) return false;
  let sum = 0;
  let double = false;
  for (let i = d.length - 1; i >= 0; i--) {
    let digit = Number(d[i]);
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
}

/** IBAN mod-97 checksum (ISO 7064 MOD97-10), computed in chunks to avoid precision loss. */
export function isValidIban(raw: string): boolean {
  const iban = raw.replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  const numeric = rearranged.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let remainder = "";
  for (const ch of numeric) {
    remainder = (Number(remainder + ch) % 97).toString();
  }
  return Number(remainder) === 1;
}

/** Turkish tax number (Vergi Kimlik No, 10 digits) — the Gelir İdaresi check-digit algorithm. */
export function isValidVkn(raw: string): boolean {
  const d = raw.replace(/\D/g, "");
  if (d.length !== 10) return false;
  const digits = d.split("").map(Number);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    const tmp = (digits[i] + 10 - (i + 1)) % 10;
    sum += tmp === 9 ? 9 : (tmp * 2 ** (10 - (i + 1))) % 9;
  }
  return (10 - (sum % 10)) % 10 === digits[9];
}

/**
 * Turkish phone number: after an optional +90 / 0090 / 0 prefix, 10 digits
 * starting with a mobile (5xx), landline (2xx–4xx) or 850 code. Any other
 * 10-digit run (an order number) is not a phone number.
 */
export function isValidTrPhone(raw: string): boolean {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("0090")) d = d.slice(4);
  else if (d.startsWith("90") && d.length === 12) d = d.slice(2);
  else if (d.startsWith("0") && d.length === 11) d = d.slice(1);
  return d.length === 10 && /^(?:5\d|[234][1-9]|850)/.test(d);
}

/** A number in international form (+ and a country code in use), from any country but Turkey. */
export function isValidForeignPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, "");
  if (!raw.startsWith("+") || digits.length < 10 || digits.length > 15 || digits.startsWith("90")) return false;
  if (digits.startsWith("1")) return /^1[2-9]\d{2}[2-9]\d{6}$/.test(digits);
  if (digits.startsWith("7")) return digits.length === 11;
  return /^(?:2[07]|3[0-469]|4[013-9]|5[1-8]|6[0-6]|8[1246]|9[1-58]|2[1-689]\d|3[578]\d|42\d|5[09]\d|6[7-9]\d|8[0578]\d|9[679]\d)/.test(digits);
}
