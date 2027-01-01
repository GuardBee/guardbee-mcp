import { describe, it, expect } from "vitest";
import { maskPiiInText, maskPiiInValue } from "../pii.js";

describe("maskPiiInText — checksum doğrulamalı", () => {
  it("geçerli TC kimliği maskeler", () => {
    const result = maskPiiInText("TC: 10000000146");
    expect(result).toBe("TC: [TC-KİMLİK]");
  });

  it("checksum'ı tutmayan 11 haneli sayıyı (sipariş no vb.) maskelemez", () => {
    const text = "Sipariş no: 12345678901";
    expect(maskPiiInText(text)).toBe(text);
  });

  it("geçerli IBAN'ı maskeler, kontrol hanesi yanlış olanı maskelemez", () => {
    expect(maskPiiInText("IBAN: TR330006100519786457841326")).toBe("IBAN: TR**[IBAN]");
    expect(maskPiiInText("IBAN: TR340006100519786457841326")).not.toContain("[IBAN]");
  });

  it.each([
    "DE89 3704 0044 0532 0130 00", "GB29 NWBK 6016 1331 9268 19", "FR14 2004 1010 0505 0001 3M02 606", "NL91 ABNA 0417 1643 00",
    "NO93 8601 1117 947", "MT84 MALT 0110 0001 2345 MTLC AST0 01S", "CH93 0076 2011 6238 5295 7", "IT60 X054 2811 1010 0000 0123 456",
    "ES91 2100 0418 4502 0005 1332", "AT61 1904 3002 3457 3201", "BE68 5390 0754 7034", "PL61 1090 1014 0000 0712 1981 2874",
    "SA03 8000 0000 6080 1016 7519", "AE07 0331 2345 6789 0123 456", "AZ21 NABZ 0000 0000 1370 1000 1944", "UA21 3223 1300 0002 6007 2335 6600 1",
  ])("yabancı IBAN'ı maskeler: %s", (iban) => {
    for (const form of [iban, iban.replace(/ /g, ""), iban.replace(/ /g, "-"), iban.toLowerCase()]) {
      expect(maskPiiInText(`Pay ${form} by Friday, ref 42.`)).toBe("Pay [IBAN] by Friday, ref 42.");
    }
  });

  it("IBAN'a benzeyen ama kontrol hanesi, uzunluğu ya da ülkesi tutmayan değere dokunmaz", () => {
    for (const text of ["DE88370400440532013000", "DE8937040044053201300", "DE893704004405320130000", "ZZ89370400440532013000", "xDE89370400440532013000", "DE89 3704 0044\n0532 0130 00", "0f3a1b2c-77aa-ba39-7340-112345673589"]) {
      expect(maskPiiInText(text)).toBe(text);
    }
  });

  it("art arda yazılan IBAN'ların hepsini maskeler, uzun metinde yavaşlamaz", () => {
    expect(maskPiiInText("DE89370400440532013000, TR330006100519786457841326 NL91ABNA0417164300")).toBe("[IBAN], TR**[IBAN] [IBAN]");
    const start = performance.now();
    maskPiiInText("DE89 3704 0044 0532 GB29 NWBK ".repeat(5_000));
    expect(performance.now() - start).toBeLessThan(2_000);
  });

  it("Luhn'u tutan kartı maskeler, tutmayan 16 haneli sayıyı maskelemez", () => {
    expect(maskPiiInText("Kart: 4111 1111 1111 1111")).toBe("Kart: ****-****-****-[KART]");
    expect(maskPiiInText("Takip: 4111 1111 1111 1112")).not.toContain("[KART]");
  });

  it("bir metindeki birden fazla PII türünü birlikte maskeler", () => {
    const result = maskPiiInText("10000000146 / ahmet@example.com");
    expect(result).toBe("[TC-KİMLİK] / ***@[EMAIL]");
  });
});

describe("maskPiiInValue", () => {
  it("iç içe JSON'daki geçerli PII'yi maskeler, geri kalanı korur", () => {
    const result = maskPiiInValue({
      musteri: { tc: "10000000146", siparis: "12345678901", adet: 3 },
    });
    expect(result).toEqual({
      musteri: { tc: "[TC-KİMLİK]", siparis: "12345678901", adet: 3 },
    });
  });
});

describe("maskPiiInText — custom replacer", () => {
  it("passes the pattern name and the validated match, skipping invalid ones", () => {
    const seen: string[] = [];
    const result = maskPiiInText("10000000146 12345678901 a@b.co", (name, match) => {
      seen.push(`${name}:${match}`);
      return `<${name}>`;
    });
    expect(result).toBe("<tc_kimlik> 12345678901 <email>");
    expect(seen).toEqual(["tc_kimlik:10000000146", "email:a@b.co"]);
  });
});
