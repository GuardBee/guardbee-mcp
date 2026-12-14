import { mkdtempSync, mkdirSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { describe, it, expect } from "vitest";
import { readBaseline } from "../baseline.js";

const dir = mkdtempSync(join(tmpdir(), "secret-baseline-"));
const file = (name: string, body: string) => {
  const path = join(dir, name);
  writeFileSync(path, body);
  return path;
};

describe("readBaseline", () => {
  it("reads a baseline", () => {
    const path = file("ok.json", JSON.stringify({ version: 1, generatedAt: "", findings: [{ fingerprint: "abc" }] }));
    expect([...readBaseline(path)]).toEqual(["abc"]);
  });

  it("does not quote a file that is not one", () => {
    for (const [body, why] of [
      ["root:x:0:0:cnryRootGecos:/root:/bin/bash\n", "not valid JSON"],
      ["OPENAI_API_KEY=sk-cnryValue\n", "not valid JSON"],
      ['{"token":"cnryValue"}', "not version 1"],
    ]) {
      const path = file("leak.json", body);
      expect(() => readBaseline(path)).toThrow(`${path} is not a GuardBee secrets baseline (${why})`);
      try {
        readBaseline(path);
      } catch (err) {
        expect((err as Error).message).not.toMatch(/cnry|root:x|OPENAI/);
      }
    }
  });

  it("refuses a directory and a missing file without reading them", () => {
    const sub = join(dir, "sub.json");
    mkdirSync(sub);
    expect(() => readBaseline(sub)).toThrow("(not a regular file)");
    expect(() => readBaseline(join(dir, "missing.json"))).toThrow("baseline not found");
  });
});
