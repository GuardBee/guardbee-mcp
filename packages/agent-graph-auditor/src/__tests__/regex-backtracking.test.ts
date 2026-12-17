import { describe, expect, it } from "vitest";
import { scanText } from "../scanner.js";

// A pattern that could start anywhere inside a long word rescanned the rest of it from each position: 1 MB took over an hour
describe("scanText stays linear", () => {
  it.each([
    ["one long word", "a".repeat(200_000)],
    ["one long number", "1".repeat(200_000)],
    ["letters and dots", "a.".repeat(100_000)],
  ])("%s", (_name, text) => {
    const started = performance.now();
    scanText(text, "x.py");
    expect(performance.now() - started).toBeLessThan(1500);
  });
});
