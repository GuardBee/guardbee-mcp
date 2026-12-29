import { describe, expect, it } from "vitest";
import { notALeak } from "../not-a-leak.js";
import { scanText } from "../scanner.js";

// Built from parts, so scanners (this one included) do not stop at this file
const url = (scheme: string, user: string, password: string, rest: string) => `${scheme}://${user}:${password}@${rest}`;
const header = (kind = "") => `-----BEGIN ${kind}PRIVATE KEY-----`;
const BODY = "MIIEowIBAAKCAQEAu1SU1LfVLPHCozMxH2Mo4lgOEePzNm0tRgeLezV6ffAt0gun";
const jwt = (payload: object) => [{ alg: "HS256" }, payload].map((p) => Buffer.from(JSON.stringify(p)).toString("base64url")).join(".") + ".c2lnbmF0dXJlLW5vdC1yZWFsLWJ1dC1sb25nLWVub3Vn";
const googleKey = "AIza" + "SyB6q1w2E3r4T5y6U7i8O9p0a1S2d3F4g5H";
const found = (text: string) => scanText(text, "src/a.js", undefined, { entropy: false }).map((f) => `${f.patternId}:${f.severity}`);

describe("database addresses", () => {
  it.each([
    url("postgres", "user", "pass", "host:5432/dbname"),
    url("postgresql", "user", "pw", "host/db"),
    url("mongodb", "user", "password", "host:27017"),
    url("mysql", "u", "p", "h/db"),
    url("postgresql", "{user}", "{password}", "{host}:{port}/{db}"),
    url("postgresql", "admin", "***", "db.acme.io/prod"),
    url("postgres", "app", "hunter2", "db.internal:5432/app"),
    url("mysql", "root", "pw", "host:3306"),
    url("postgresql", "umami", "umami", "db:5432/umami"),
  ])("ignores the example %s", (text) => {
    expect(found(`"${text}"`)).toEqual([]);
  });

  it.each([
    ["a real user with a weak password", url("postgres", "admin", "password", "db.acme.io/prod")],
    ["a placeholder user with a real password", url("postgres", "user", "tR4x9Lq2", "db.acme.io/prod")],
    ["a password with an @ in it", url("postgres", "user", "pass@Lq2x", "db.acme.io/prod")],
    ["a real password for a private host", url("postgresql", "root", "tR4x9Lq2vB", "10.0.4.12:5432/prod")],
    ["a weak password for a public host", url("postgres", "app", "hunter2", "db.acme.io/prod")],
    ["a real password with a templated host", url("postgresql", "app", "tR4x9Lq2", "{host}/prod")],
  ])("reports %s", (_, text) => {
    expect(found(`"${text}"`)).toEqual(["db_url_postgres:critical"]);
  });
});

describe("private keys", () => {
  it.each([
    `if (key.indexOf('${header()}') !== 0) {`,
    `{ name: "RSA key", regex: /${header("RSA ")}/, severity: "critical" }`,
    `console.error('export KEY="${header()}\\\\n..."');`,
    `return "${header()}[REDACTED]";`,
    `<textarea placeholder="Paste it here: ${header()}" spellcheck="false"></textarea>`,
    `"contains only the first line '${header("RSA ")}'. If you set it in a file, use one line"`,
  ])("ignores a header with no key: %s", (text) => {
    expect(found(text)).toEqual([]);
  });

  it.each([
    ["on separate lines", `${header()}\n${BODY}\n`],
    ["with escaped line breaks", `"${header()}\\n${BODY}\\n"`],
    ["joined from strings", `"${header()}\\n" +\n  "${BODY}\\n"`],
    ["encrypted", `${header("RSA ")}\nProc-Type: 4,ENCRYPTED\nDEK-Info: AES-128-CBC,00\n\n${BODY}`],
    ["cut off at the header, as when a log is read line by line", header()],
  ])("reports a key %s", (_, text) => {
    expect(found(text).map((f) => f.split(":")[1])).toEqual(["critical"]);
  });
});

describe("tokens and keys that open nothing", () => {
  const now = Date.parse("2026-12-24T00:00:00Z");

  it("rates expired and public JWTs low, and others high", () => {
    const rate = (payload: object) => notALeak("jwt", jwt(payload), "", 0, now);
    expect(rate({ sub: "a", exp: 1_590_010_143 })).toBe("low");
    expect(rate({ role: "anon", exp: 4_000_000_000 })).toBe("low");
    expect(rate({ role: "service_role", exp: 4_000_000_000 })).toBeNull();
    expect(rate({ sub: "a" })).toBeNull();
  });

  it("rates a Google key low only in a Firebase web configuration", () => {
    expect(found(`{ apiKey: "${googleKey}", authDomain: "x.firebaseapp.com" }`)).toContain("google_api_key:low");
    expect(found(`const key = "${googleKey}";`)).toEqual(["google_api_key:critical"]);
  });
});

describe("tokens made of words", () => {
  const bearer = (token: string) => found(`const h = { Authorization: "Bearer ${token}" };`).filter((f) => f.startsWith("bearer_token"));

  it("ignores a token written for a test", () => {
    expect(bearer("expired-token-for-this-check")).toEqual([]);
    expect(bearer("YOUR_API_TOKEN_GOES_HERE")).toEqual([]);
  });

  it("reports a random one", () => {
    expect(bearer("q7Vz2LmX9tRb4KpW8sYc3NdF")).toEqual(["bearer_token:high"]);
  });
});
