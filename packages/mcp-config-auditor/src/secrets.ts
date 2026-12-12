import { CONFIG_TOKEN_PATTERNS, looksLikeSecret, sensitiveEnvValue } from "@guardbee/guard-core";

export { looksLikeSecret, sensitiveEnvValue };

export function redactSecret(value: string): string {
  if (value.length <= 4) return "****";
  return `${value.slice(0, 4)}…`;
}

const TOKEN_PATTERN = new RegExp(CONFIG_TOKEN_PATTERNS.map((pattern) => pattern.source).join("|"), "g");

export function findSecretTokens(text: string): Array<{ index: number; redacted: string }> {
  const re = new RegExp(TOKEN_PATTERN.source, "g");
  const found: Array<{ index: number; redacted: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (looksLikeSecret(match[0])) found.push({ index: match.index, redacted: redactSecret(match[0]) });
    if (match.index === re.lastIndex) re.lastIndex++;
  }
  return found;
}
