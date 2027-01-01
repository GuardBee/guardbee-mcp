import { describe, it, expect } from "vitest";
import { maskPiiInText } from "../pii.js";

describe("maskPiiInText — Turkish identifiers", () => {
  it("masks a labeled tax number that passes the checksum", () => {
    expect(maskPiiInText("VKN: 1234567890")).toBe("VKN: [VKN]");
    expect(maskPiiInText("Vergi No 1234567890")).toBe("Vergi No [VKN]");
    expect(maskPiiInText("Vergi kimlik numarası: 1234567890")).toBe("Vergi kimlik numarası: [VKN]");
  });

  it("leaves a wrong check digit and an unlabeled 10-digit number alone", () => {
    expect(maskPiiInText("VKN: 1234567891")).toBe("VKN: 1234567891");
    expect(maskPiiInText("Sipariş 1234567890 hazır")).toBe("Sipariş 1234567890 hazır");
  });

  it.each([
    "+1 415 555 2671", "+1 (415) 555-2671", "+14155552671", "+1-415-555-2671", "+44 20 7946 0958", "+44 (0)20 7946 0958", "+49 151 12345678",
    "+33 6 12 34 56 78", "+33.6.12.34.56.78", "+31 6 12345678", "+47 412 34 567", "+971 50 123 4567", "+994 50 123 45 67", "+86 138 0013 8000", "+7 912 345 67 89",
  ])("masks a phone number of another country whole: %s", (phone) => {
    expect(maskPiiInText(`Call ${phone}, room 42.`)).toBe("Call [TELEFON], room 42.");
  });

  it("leaves numbers with a plus sign that are not phone numbers", () => {
    for (const text of ["+1234567890", "+100 200 300 400", "+1 155 555 2671", "a+14155552671", "+2026-10-01 12:00", "12:00:00.123456+03:00", "+999999999999999999"]) {
      expect(maskPiiInText(text), text).toBe(text);
    }
  });

  it("masks Turkish phone numbers but not other 10-digit runs", () => {
    expect(maskPiiInText("Tel: 0532 123 45 67")).toBe("Tel: +90-***-***-**[TELEFON]");
    expect(maskPiiInText("Tel: +90 532 123 45 67")).toBe("Tel: +90-***-***-**[TELEFON]");
    expect(maskPiiInText("Kargo takip 1234567890")).toBe("Kargo takip 1234567890");
  });
});

describe("maskPiiInText — secrets", () => {
  it.each([
    ["GitHub token", "ghp_" + "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8", "[API-KEY]"],
    ["AWS access key", "AKIA" + "ABCDEFGHIJKLMNOP", "[API-KEY]"],
    ["Anthropic key", "sk-ant-" + "api03-abcdefghijklmnopqrstuvwxyz012345", "[API-KEY]"],
    ["Stripe live key", "sk_live_" + "abcdefghijklmnopqrstuvwx", "[API-KEY]"],
    ["Slack token", "xoxb-" + "1234567890-1234567890123-AbCdEfGhIjKlMnOpQrStUvWx", "[API-KEY]"],
  ])("masks a %s", (_, secret, expected) => {
    expect(maskPiiInText(`key=${secret} end`)).toBe(`key=${expected} end`);
  });

  it("masks a whole private key block, not only its first line", () => {
    const key = "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAA\nAAAABG5vbmUAAAAEbm9uZQ==\n-----END OPENSSH PRIVATE KEY-----";
    expect(maskPiiInText(`id_rsa:\n${key}\ndone`)).toBe("id_rsa:\n[PRIVATE-KEY]\ndone");
  });

  it("masks a connection string with a password before the email rule sees user@host", () => {
    expect(maskPiiInText("DATABASE_URL=postgres://app:" + "s3cretPass@db.internal:5432/prod")).toBe(
      "DATABASE_URL=[CONNECTION-STRING]",
    );
  });

  it("does not stitch a connection string across lines or quotes", () => {
    // Shape found in a real binary: a docs placeholder, then an npm URL several strings later.
    const docs = 'env: { "DATABASE_URL": "postgresql://..." }\n}\n@guardbee/mcp-security-proxy\nhttps://www.npmjs.com/package/@guardbee/mcp-security-proxy';
    expect(maskPiiInText(docs)).toBe(docs);
  });

  it("honors the secret rule's allowlist (localhost connection strings)", () => {
    const local = "postgres://app:app@localhost:5432/dev";
    expect(maskPiiInText(local)).toBe(local);
  });

  it("the generic key rule needs a separator and letters plus digits", () => {
    expect(maskPiiInText("api_" + "k3y9x8c7v6b5n4m3q2")).toBe("[API-KEY]");
    expect(maskPiiInText("tokenization1234567890ab")).toBe("tokenization1234567890ab");
    expect(maskPiiInText("secret_management_overview")).toBe("secret_management_overview");
  });

  it("does not mask a publishable Stripe key (broad rule)", () => {
    const publishable = "pk_live_" + "abcdefghijklmnopqrstuvwx";
    expect(maskPiiInText(publishable)).toBe(publishable);
  });
});

describe("maskPiiInText — random values assigned to secret names", () => {
  // Built at runtime so the repo's own secret scan ignores this file
  const awsSecret = ["JBd0Kh8oOOL8", "dKLzdocJ2isAj", "IhKtJ0RlgLKOmxg"].join("");
  const webhook = ["q8Fz2LmN0pR7", "sT4vX9yB1cD6eG3hJ5kW"].join("");

  it("masks keys in no provider format", () => {
    expect(maskPiiInText(`AWS_SECRET_ACCESS_KEY=${awsSecret}`)).toBe("AWS_SECRET_ACCESS_KEY=[API-KEY]");
    expect(maskPiiInText(`{"webhookSecret": "${webhook}"}`)).toBe('{"webhookSecret": "[API-KEY]"}');
  });

  it("leaves hashes, ids and plain words alone", () => {
    for (const text of ["commit_sha=3f9236e6a1b2c3d4e5f60718293a4b5c6d7e8f90", "APP_NAME=my-service-production-eu-west", "auth_mode=oauth2-client-credentials"]) {
      expect(maskPiiInText(text)).toBe(text);
    }
  });

  it("is a detector that a selection can leave out", () => {
    const text = `API_SECRET=${webhook}`;
    expect(maskPiiInText(text, (name) => `<${name}>`)).toBe("API_SECRET=<assigned_secret>");
    expect(maskPiiInText(text, undefined, Object.assign(new Set(["email"]), { exact: true }))).toBe(text);
  });
});

describe("maskPiiInText — phone false positives from real READMEs", () => {
  it.each([
    "https://user-images.githubusercontent.com/8784712/49065552-49dc8500-f25a.png",
    "The inet_aton form 2130706433 is 127.0.0.1",
    "// 3232235777n",
    "build 5321234567",
  ])("leaves %s alone", (text) => {
    expect(maskPiiInText(text)).toBe(text);
  });

  it("still masks a grouped number without a prefix", () => {
    expect(maskPiiInText("Tel 532 123 45 67")).toBe("Tel +90-***-***-**[TELEFON]");
  });
});
