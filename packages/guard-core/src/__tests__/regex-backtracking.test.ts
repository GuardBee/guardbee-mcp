import { describe, expect, it } from "vitest";
import { findInjections, scanForPromptInjection } from "../injection.js";
import { maskPiiInText } from "../pii.js";

// Each of these took seconds to hours: a pattern tried at every position rescanned the rest of the run
const n = 100_000;
const inputs: [string, string][] = [
  ["a run of spaces", `a${" ".repeat(n)}b`],
  ["whitespace and line breaks", `a${" \n\t".repeat(n / 3)}1`],
  ["a label and spaces before a number", `SGK${" ".repeat(n)}1234567`],
  ["an address label and spaces", `adres:${" ".repeat(n)}`],
  ["digits and dots", "1.".repeat(n / 2)],
  ["letters and dots", "a.".repeat(n / 2)],
  ["digits and dashes", "1-".repeat(n / 2)],
  ["a run of dots before an e-mail", `${".".repeat(n)}a@b.co`],
  ["blank lines", "\n".repeat(n)],
  ["spaced blank lines", " \n".repeat(n / 2)],
  ["private key headers with no end", "-----BEGIN RSA PRIVATE KEY-----\n".repeat(n / 32)],
];

describe("detectors stay linear on adversarial text", () => {
  it.each(inputs)("%s", (_name, text) => {
    const started = performance.now();
    maskPiiInText(text);
    findInjections(text);
    scanForPromptInjection(text);
    // Linear work here is well under 100 ms; the budget leaves room for a slow CI runner
    expect(performance.now() - started).toBeLessThan(1500);
  });
});

describe("label-gated patterns still find their values", () => {
  it.each([
    ["SGK sicil no: 1234567890", "SGK sicil no: [SGK-NO]"],
    ["MERSİS no: 0123 4567 8901 2345", "MERSİS no: [MERSİS]"],
    ["Pasaport No: U12345678", "Pasaport No: [PASAPORT]"],
    ["VKN: 1234567890", "VKN: [VKN]"],
    ["Doğum tarihi: 12.05.1990", "Doğum tarihi: [DOĞUM-TARİHİ]"],
    ["mail --ahmet.yilmaz@example.com bitti", "mail --***@[EMAIL] bitti"],
    ["(ahmet [at] example [dot] com)", "(***@[EMAIL])"],
  ])("%s", (text, masked) => {
    expect(maskPiiInText(text)).toBe(masked);
  });
});
