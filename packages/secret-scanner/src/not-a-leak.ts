/**
 * Matches of a provider format that are not a leaked credential. Only this
 * scanner uses it: the runtime proxy masks on the format alone, where a value
 * masked by mistake costs less than a missed one.
 */

/** Words people write where a password goes, or a template that is filled in later. */
const PLACEHOLDER_PASSWORD = /^(?:p|pw|pwd|pass|passwd|password|secret|supersecret|\*+|\.{3}|x{3,}|%s|\{[^{}]*\}|\[[^[\]]*\]|\$\w+)$/i;
const TEMPLATE_PASSWORD = /^(?:\*+|\.{3}|%s|\{[^{}]*\}|\[[^[\]]*\]|\$\w+)$/;
const PLACEHOLDER_USER = /^(?:u|user|usr|default|username|dbuser|db_user|myuser|\*+|\.{3}|%s|\{[^{}]*\}|\[[^[\]]*\]|\$\w+)$/i;

/** Passwords that documentation and redaction rules are written with. */
const SAMPLE_PASSWORD = /^(?:p|pw|pwd|p[a@]ss(?:w[o0]rd)?\d{0,3}|passwd|s[e3]cr[e3]t!?|super-?s[e3]cr[e3]t|hunter2|change-?me|letmein|test|tripwire|root|admin|postgres|p@ss)$/i;
/** Hosts nobody can reach from outside: a container name, a reserved name, a private address. */
const UNREACHABLE_HOST = /^(?:[\w-]+|(?:[\w-]+\.)+(?:internal|interno|local|localhost|test|example|invalid|corp|lan)|(?:[\w-]+\.)*example\.(?:com|org|net)|10(?:\.\d+){3}|127(?:\.\d+){3}|192\.168(?:\.\d+){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d+){2}|\[[^\]]+\])$/i;

/** `postgres://user:pass@host/db`: both halves are placeholders. A real user with a weak password is still reported. */
function isExampleUrl(url: string): boolean {
  const authority = /^[a-z+]+:\/\/([^:]+):([^\s/]+)@/i.exec(url);
  if (!authority) return false;
  const [, user, password] = authority;
  const afterUser = url.slice(url.lastIndexOf("@") + 1);
  const host = (afterUser.startsWith("[") ? /^\[[^\]]{1,64}\]/ : /^[^/:?\s"'`]{1,253}/).exec(afterUser)?.[0];
  if (host && UNREACHABLE_HOST.test(host) && (SAMPLE_PASSWORD.test(password!) || password === user)) return true;
  return TEMPLATE_PASSWORD.test(password!) || (PLACEHOLDER_USER.test(user!) && PLACEHOLDER_PASSWORD.test(password!));
}

/**
 * The header of a private key with no key after it: a check for the format, a
 * help text, a detection rule. When the text ends at the header the rest may
 * be on a line this call does not see, so that still counts as a key.
 */
function isHeaderOnly(after: string): boolean {
  if (after.trim() === "") return false;
  return !/^(?:\\+[nr]|[\s"'`+,])*(?:(?=[a-z]*[A-Z0-9+/])[A-Za-z0-9+/]{10,}|Proc-Type|DEK-Info|Version:|Comment:)/.test(after);
}

function jwtPayload(token: string): Record<string, unknown> | null {
  try {
    const payload: unknown = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"));
    return payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** A signature too short to be one, or the example of RFC 7519. */
function isSampleJwt(token: string): boolean {
  const signature = token.split(".")[2] ?? "";
  return signature.length < 40 || signature.startsWith("dBjftJeZ4CVP");
}

/** `Bearer expired-token-for-tests`: words, not a random value. */
function isWordyToken(match: string): boolean {
  const token = match.replace(/^.*bearer\s+/i, "");
  return !/\d/.test(token) && (/[-_]/.test(token) || token === token.toLowerCase() || token === token.toUpperCase());
}

/** A token that opens nothing: expired, Supabase's public `anon` key, or the sample from jwt.io. */
function isHarmlessJwt(token: string, now: number): boolean {
  const payload = jwtPayload(token);
  if (!payload) return false;
  if (payload.role === "anon" || payload.sub === "1234567890") return true;
  return typeof payload.exp === "number" && payload.exp * 1000 < now;
}

/** Firebase web configuration, which every visitor of the app gets: access is set by Firebase rules, not by this key. */
const FIREBASE_WEB_CONFIG = /\bauthDomain\b|\.firebaseapp\.com\b/;

/** The token in GitHub's own documentation. */
const DOCUMENTED_GITHUB_TOKEN = /^ghp_16C7e42F292c6912E7/;

/** `skip`: not a credential. `low`: a real value that is meant to be public or no longer works. */
export function notALeak(ruleId: string, match: string, text: string, index: number, now = Date.now()): "skip" | "low" | null {
  if (ruleId.startsWith("db_url_")) return isExampleUrl(match) ? "skip" : null;
  if (ruleId.startsWith("private_key_") || ruleId === "pgp_private_key") {
    const end = index + match.length;
    return isHeaderOnly(text.slice(end, end + 400)) ? "skip" : null;
  }
  if (ruleId === "github_pat") return DOCUMENTED_GITHUB_TOKEN.test(match) ? "skip" : null;
  if (ruleId === "bearer_token") return isWordyToken(match) ? "skip" : null;
  if (ruleId === "jwt") return isSampleJwt(match) ? "skip" : isHarmlessJwt(match, now) ? "low" : null;
  if (ruleId === "google_api_key") return FIREBASE_WEB_CONFIG.test(text.slice(Math.max(0, index - 300), index + 300)) ? "low" : null;
  return null;
}
