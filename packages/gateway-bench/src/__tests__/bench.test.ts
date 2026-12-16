import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_PROXY, run } from "../bench.js";
import { percentile, summarize } from "../measure.js";

describe("percentiles", () => {
  it("uses the nearest rank", () => {
    const values = Array.from({ length: 100 }, (_, i) => 100 - i);
    expect(percentile(values, 50)).toBe(50);
    expect(percentile(values, 95)).toBe(95);
    expect(percentile(values, 99)).toBe(99);
    expect(percentile([7], 99)).toBe(7);
    expect(summarize([1, 2, 3, 10])).toMatchObject({ n: 4, mean: 4, p50: 2, max: 10 });
  });
});

describe.skipIf(!fs.existsSync(DEFAULT_PROXY))("through the gateway", () => {
  const options = { calls: 20, warmup: 2 };

  it("measures the direct path and the gateway on the same server", async () => {
    const direct = await run("direct", "echo", options);
    const gateway = await run("gateway-stdio", "echo", options);
    for (const r of [direct, gateway]) {
      expect(r.latencyMs.n).toBe(20);
      expect(r.latencyMs.p99).toBeGreaterThanOrEqual(r.latencyMs.p50);
      expect(r.cpuMsPerCall).toBeGreaterThanOrEqual(0);
      expect(r.rssMiB.peak).toBeGreaterThan(10);
      expect(r.sample).toEqual({ isError: false, text: "Toplantı yarın saat 10:00'da, gündem ekte." });
    }
  });

  // Without these, the benchmark could time a gateway that does nothing
  it("masks the document and refuses the injected result on every gateway path", async () => {
    for (const path of ["gateway-stdio", "gateway-http"] as const) {
      const document = await run(path, "document", { ...options, concurrency: 2 });
      expect(document.sample.text).not.toContain("10000000146");
      expect(document.sample.text).toContain("Talep #4100");
      const injected = await run(path, "injected", options);
      expect(injected.sample.isError).toBe(true);
    }
    const direct = await run("direct", "document", options);
    expect(direct.sample.text).toContain("10000000146");
  });
});
