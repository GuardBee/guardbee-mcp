import { describe, expect, it } from "vitest";
import { MAX_ENCODED_DEPTH } from "../encoded.js";
import { maskPiiInText, maskPiiInValue } from "../pii.js";

const TC = "10000000146";
const b64 = (s: string) => Buffer.from(s).toString("base64");
const unb64 = (s: string) => Buffer.from(s, "base64").toString("utf8");
const mask = (text: string) => maskPiiInText(text);

describe("base64 and hex runs", () => {
  it("masks the decoded text and encodes it again as it was written", () => {
    const value = mask(`token=${b64(TC)}`);
    expect(value).toMatch(/^token=[A-Za-z0-9+/]+=*$/);
    expect(unb64(value.slice(6))).toBe("[TC-KİMLİK]");

    const sentence = mask(`payload ${b64(`TC: ${TC}, mail ahmet@example.com`)}`).slice(8);
    expect(unb64(sentence)).toBe("TC: [TC-KİMLİK], mail ***@[EMAIL]");

    const unpadded = mask(`v=${b64(TC).replace(/=+$/, "")}`).slice(2);
    expect(unpadded).not.toContain("=");
    expect(unb64(unpadded)).toBe("[TC-KİMLİK]");
  });

  it("reads base64url and hex", () => {
    const state = Buffer.from(JSON.stringify({ tc: TC })).toString("base64url");
    const masked = mask(`/callback?state=${state}`).split("=")[1]!;
    expect(masked).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Buffer.from(masked, "base64url").toString("utf8")).toBe('{"tc":"[TC-KİMLİK]"}');

    const hex = mask(`data=${Buffer.from(`tc=${TC}`).toString("hex")}`).slice(5);
    expect(Buffer.from(hex, "hex").toString("utf8")).toBe("tc=[TC-KİMLİK]");
  });

  it("goes MAX_ENCODED_DEPTH encodings deep, and masks a run nested deeper whole", () => {
    expect(unb64(unb64(mask(`blob=${b64(b64(TC))}`).slice(5)))).toBe("[TC-KİMLİK]");
    let deepest = TC;
    for (let i = 0; i < MAX_ENCODED_DEPTH; i++) deepest = b64(deepest);
    let out = mask(`blob=${deepest}`).slice(5);
    for (let i = 0; i < MAX_ENCODED_DEPTH; i++) out = unb64(out);
    expect(out).toBe("[TC-KİMLİK]");
    // One layer more: what the last layer holds is still encoded, so the run is not passed on unread
    for (const extra of [1, 2]) {
      let nested = deepest;
      for (let i = 0; i < extra; i++) nested = b64(nested);
      let back = mask(`blob=${nested}`).slice(5);
      for (let i = 0; i < MAX_ENCODED_DEPTH - 1; i++) back = unb64(back);
      expect(back).toBe("[ENCODED]");
    }
  });

  // GHSA-x3q4-3f9x-73g5: a run was passed on as written when its bytes did not look like prose
  describe("bytes that do not look like prose", () => {
    const PII = "contact jane.doe@acme-canary.example card 4111111111111111";
    // Whatever comes out, decoding every run in it must not give the data back
    const leaks = (out: string, decode: (s: string) => string) => {
      if (/acme-canary|4111111111111111/.test(out)) return true;
      return [...out.matchAll(/[A-Za-z0-9+/=_-]{12,}/g)].some(([run]) => /acme-canary|4111111111111111/.test(decode(run)));
    };

    it.each([
      ["a control byte in front", "\x01" + PII],
      ["a NUL and DEL inside", PII.replace(" card", "\x00 card\x7F")],
      ["symbols past a tenth", `${PII} ========`],
      ["dollar padding", `${PII}$$$$$$$$`],
      ["caret padding", `${PII}^^^^^^^^`],
    ])("masks the data under %s", (_name, payload) => {
      // Not under a secret-sounding name, which would mask the run whole as a key
      const out = mask(`payload ${b64(payload)}`);
      expect(leaks(out, unb64)).toBe(false);
      expect(unb64(out.slice(8))).toContain("***@[EMAIL]");
      // Under one, it is masked either way
      expect(leaks(mask(`token=${b64(payload)}`), unb64)).toBe(false);
    });

    it("masks invalid UTF-8 and keeps every other byte as it was", () => {
      const bytes = Buffer.concat([Buffer.from([0xff, 0xfe, 0x00]), Buffer.from(PII), Buffer.from([0xc3])]);
      const out = mask(`payload ${bytes.toString("base64")}`);
      const back = Buffer.from(out.slice(8), "base64");
      expect(back.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xfe, 0x00]));
      expect(back[back.length - 1]).toBe(0xc3);
      expect(back.toString("latin1")).not.toMatch(/acme-canary|4111111111111111/);
    });

    it("reads valid UTF-8 between invalid bytes as characters, so zero-width characters are still removed", () => {
      const card = [..."4111111111111111"].join("​");
      const bytes = Buffer.concat([Buffer.from([0xff]), Buffer.from(`card ${card} 💀 ok`), Buffer.from([0x80])]);
      const back = Buffer.from(mask(`payload ${bytes.toString("base64")}`).slice(8), "base64");
      expect(back.toString("utf8").replace(/​/g, "")).not.toContain("4111111111111111");
      expect(back[0]).toBe(0xff);
      expect(back[back.length - 1]).toBe(0x80);
      expect(back.toString("utf8")).toContain("💀 ok");
    });

    it("masks hex with a control byte", () => {
      const out = mask(`payload ${Buffer.from("\x01" + PII).toString("hex")}`);
      expect(leaks(out, (s) => Buffer.from(s, "hex").toString("utf8"))).toBe(false);
    });

    it("masks base64url with symbol padding", () => {
      const out = mask(`payload ${Buffer.from(`${PII}========`).toString("base64url")}`);
      expect(leaks(out, (s) => Buffer.from(s, "base64url").toString("utf8"))).toBe(false);
    });

    it("masks three layers deep, which went out unmasked before", () => {
      const out = mask(`payload ${b64(b64(b64(PII)))}`);
      expect(leaks(out, (s) => unb64(unb64(unb64(s))))).toBe(false);
    });

    it("hides the data from the approval preview too", () => {
      const preview = JSON.stringify(maskPiiInValue({ note: `payload ${b64("\x01" + PII)}` }));
      expect(preview).not.toMatch(/acme-canary/);
      expect(leaks(JSON.parse(preview).note, unb64)).toBe(false);
    });
  });

  it("leaves hashes, binary blobs, ids and encoded text with nothing personal", () => {
    for (const text of [
      "sha256 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
      `note=${b64("Toplantı yarın saat 10'da.")}`,
      "src/components/UserProfileSettingsPanel.tsx",
      "Muvaffakiyetsizleştiricileştiriveremeyebileceklerimizdenmişsinizcesine",
    ]) {
      expect(mask(text)).toBe(text);
    }
  });

  it("hands the replacer the decoded value, so a vault gives it the same token as the plain one", () => {
    const seen: string[] = [];
    maskPiiInText(`a ${TC} b ${b64(TC)}`, (name, match) => (seen.push(`${name}:${match}`), undefined));
    expect(seen).toEqual([`tc_kimlik:${TC}`, `tc_kimlik:${TC}`]);
  });

  it("does not ask the model's span lookup about decoded text it never saw", () => {
    const text = `Ayşe ${b64(TC)}`;
    const spans = (scanned: string) => {
      if (scanned !== text) throw new Error(`unscanned: ${scanned}`);
      return [{ start: 0, end: 4, detector: "person_name" }];
    };
    expect(maskPiiInText(text, undefined, undefined, undefined, spans)).toMatch(/^\[KİŞİ\] [A-Za-z0-9+/]+=*$/);
  });
});

describe("character escapes", () => {
  it.each([
    ["HTML decimal entities", `TC &#49;&#48;&#48;&#48;&#48;&#48;&#48;&#48;&#49;&#52;&#54; bitti`, "TC [TC-KİMLİK] bitti"],
    ["HTML hex entities and named @", "mail ahmet&#x2e;yilmaz&commat;example.com", "mail ***@[EMAIL]"],
    ["JSON \\u escapes", '{"tc":"\\u0031\\u0030\\u0030\\u0030\\u0030\\u0030\\u0030\\u0030\\u0031\\u0034\\u0036","n":1}', '{"tc":"[TC-KİMLİK]","n":1}'],
    ["URL escapes", "?email=ahmet%2Eyilmaz%40example.com&page=2", "?email=***@[EMAIL]&page=2"],
    ["URL escapes, every character", `q=${[...TC].map((c) => `%${c.charCodeAt(0).toString(16)}`).join("")}`, "q=[TC-KİMLİK]"],
  ])("%s", (_name, text, masked) => {
    expect(mask(text)).toBe(masked);
  });

  it("keeps escapes of ordinary text, and percentages, as written", () => {
    for (const text of ["Kampanyada %50 indirim, %20 ek.", "https://example.com/ara?q=%C3%A7ilek%20re%C3%A7eli", "Fiyat &lt; 100 TL &amp; kargo &#252;cretsiz", '{"t":"\\u00c7al\\u0131\\u015fma"}']) {
      expect(mask(text)).toBe(text);
    }
  });
});

describe("other scripts' digits", () => {
  it.each([
    ["Arabic-Indic", "TC: ١٠٠٠٠٠٠٠١٤٦", "TC: [TC-KİMLİK]"],
    ["Extended Arabic-Indic", "TC: ۱۰۰۰۰۰۰۰۱۴۶", "TC: [TC-KİMLİK]"],
    ["Devanagari", "tel ०५३२१२३४५६७", "tel +90-***-***-**[TELEFON]"],
  ])("%s", (_name, text, masked) => {
    expect(mask(text)).toBe(masked);
  });

  it("leaves numbers that are not identifiers", () => {
    expect(mask("السعر ١٢٥ ريال")).toBe("السعر ١٢٥ ريال");
  });
});

describe("separators and spelled-out forms", () => {
  it.each([
    ["TC: 100 000 001 46", "TC: [TC-KİMLİK]"],
    ["T.C. Kimlik No: 100-000-001-46", "T.C. Kimlik No: [TC-KİMLİK]"],
    ["TCKN 1 0 0 0 0 0 0 0 1 4 6", "TCKN [TC-KİMLİK]"],
    ["+90.532.123.45.67", "+90-***-***-**[TELEFON]"],
    ["0532.123.45.67 arayın", "+90-***-***-**[TELEFON] arayın"],
    ["ahmet.yilmaz [at] example [dot] com", "***@[EMAIL]"],
    ["ahmet(at)example.com", "***@[EMAIL]"],
    ["ahmet at example dot com", "***@[EMAIL]"],
    ["ayse {at} firma [nokta] com [nokta] tr", "***@[EMAIL]"],
  ])("finds %s", (text, masked) => {
    expect(mask(text)).toBe(masked);
  });

  it.each(["TC: 100 000 001 47", "Sipariş 100 000 001 46 kargoda", "Versiyon 1.532.123.45.67", "look at the cat. Then go home.", "meet at noon dot"])("leaves %s", (text) => {
    expect(mask(text)).toBe(text);
  });
});
