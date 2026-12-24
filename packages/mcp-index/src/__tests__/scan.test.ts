import { describe, expect, it } from "vitest";
import { scanFiles } from "../scan.js";

const scan = (path: string, code: string) => scanFiles([{ path, data: Buffer.from(code) }] as Parameters<typeof scanFiles>[0]).map((f) => `${f.id}:${f.severity}`);

describe("findings that decide a published grade", () => {
  it("does not let a Google API key alone decide it: the code does not show whether it is a public one", () => {
    expect(scan("lib/api.js", `const key = "${"AIza" + "SyB6q1w2E3r4T5y6U7i8O9p0a1S2d3F4g5H"}";`)).toContain("google_api_key:medium");
  });

  it("has no critical finding for a server that starts a child process with its own environment", () => {
    expect(scan("dist/client.js", "spawn(process.execPath, [bin], { env: { ...process.env, SESSION: id } });")).toEqual([]);
  });

  it("keeps a real credential critical", () => {
    expect(scan("dist/pay.js", `stripe.apiKey = "${"sk_" + "live_" + "4eC39HqLyjWDarjtT1zdp7dcQm8"}";`)).toContain("stripe_secret:critical");
  });
});
