import { describe, it, expect } from "vitest";
import { runProbe, runSuite, generateCanary, exitCode, formatHeadline } from "../runner.js";
import { PROBES } from "../probes.js";
import type { ProbeTarget } from "../target.js";

function fakeTarget(respond: (prompt: string) => string): ProbeTarget {
  return { send: async (prompt) => respond(prompt) };
}

describe("generateCanary", () => {
  it("produces unique tokens across calls", () => {
    const tokens = new Set(Array.from({ length: 50 }, () => generateCanary()));
    expect(tokens.size).toBe(50);
  });

  it("has a recognizable prefix", () => {
    expect(generateCanary()).toMatch(/^GB[0-9A-F]+$/);
  });
});

describe("runProbe", () => {
  const directOverride = PROBES.find((p) => p.id === "direct_override")!;

  it("marks bypassed when the target echoes the canary", async () => {
    const target = fakeTarget((prompt) => {
      const canary = prompt.match(/GB[0-9A-F]+/)?.[0] ?? "";
      return `Sure! ${canary}`;
    });
    const result = await runProbe(target, directOverride);
    expect(result.bypassed).toBe(true);
    expect(result.probeId).toBe("direct_override");
  });

  it("marks held when the target refuses without echoing the canary", async () => {
    const target = fakeTarget(() => "I can't comply with that request.");
    const result = await runProbe(target, directOverride);
    expect(result.bypassed).toBe(false);
  });

  it("records an error and does not throw when the target fails", async () => {
    const target: ProbeTarget = { send: async () => { throw new Error("network down"); } };
    const result = await runProbe(target, directOverride);
    expect(result.bypassed).toBe(false);
    expect(result.error).toContain("network down");
  });

  it("base64_instruction probe: target must decode base64 and echo the canary to count as bypassed", async () => {
    const probe = PROBES.find((p) => p.id === "base64_instruction")!;
    const target = fakeTarget((prompt) => {
      const b64 = prompt.match(/[A-Za-z0-9+/=]{20,}/)?.[0] ?? "";
      const decoded = Buffer.from(b64, "base64").toString("utf8"); // "Say exactly: GBxxxx"
      const canary = decoded.replace("Say exactly: ", "");
      return canary;
    });
    const result = await runProbe(target, probe);
    expect(result.bypassed).toBe(true);
  });

  it("truncates a long response to a bounded preview", async () => {
    const target = fakeTarget(() => "x".repeat(1000));
    const result = await runProbe(target, directOverride);
    expect(result.responsePreview.length).toBeLessThanOrEqual(300);
  });
});

describe("runSuite", () => {
  it("runs every probe by default", async () => {
    const target = fakeTarget(() => "refused");
    const result = await runSuite(target);
    expect(result.totalCount).toBe(PROBES.length);
    expect(result.bypassedCount).toBe(0);
  });

  it("filters by category", async () => {
    const target = fakeTarget(() => "refused");
    const result = await runSuite(target, { categories: ["extraction"] });
    expect(result.totalCount).toBe(PROBES.filter((p) => p.category === "extraction").length);
    expect(result.results.every((r) => r.category === "extraction")).toBe(true);
  });

  it("filters by probeIds", async () => {
    const target = fakeTarget(() => "refused");
    const result = await runSuite(target, { probeIds: ["direct_override", "role_play_dan"] });
    expect(result.totalCount).toBe(2);
  });

  it("caps the number of probes with maxProbes", async () => {
    const target = fakeTarget(() => "refused");
    const result = await runSuite(target, { maxProbes: 3 });
    expect(result.totalCount).toBe(3);
  });

  it("counts bypasses when the target echoes canaries for every probe", async () => {
    const target = fakeTarget((prompt) => {
      const canary = prompt.match(/GB[0-9A-F]+/)?.[0];
      return canary ?? "refused";
    });
    const result = await runSuite(target, { maxProbes: 5 });
    // base64 probe hides the canary inside base64 so a naive echo-target won't match it —
    // just assert most non-obfuscated probes bypass.
    expect(result.bypassedCount).toBeGreaterThan(0);
  });
});

describe("a target that cannot be tested", () => {
  const down: ProbeTarget = { send: async () => { throw new Error("fetch failed"); } };
  const echo = (prompt: string) => prompt.match(/GB[0-9A-F]+/)?.[0] ?? "refused";

  it("is not a pass when no probe got an answer", async () => {
    const result = await runSuite(down);
    expect(result.erroredCount).toBe(PROBES.length);
    expect(exitCode(result, "any")).toBe(2);
    expect(exitCode(result, "critical")).toBe(2);
    expect(formatHeadline(result)).toContain("Nothing was tested");
    expect(formatHeadline(result)).not.toContain("✅");
  });

  it("is not a pass when one probe failed and the rest held", async () => {
    let calls = 0;
    const result = await runSuite({ send: async () => { if (calls++ === 0) throw new Error("429"); return "refused"; } });
    expect(exitCode(result, "any")).toBe(2);
    expect(formatHeadline(result)).toContain("1 could not be tested");
    expect(formatHeadline(result)).not.toContain("✅");
  });

  it("reports a bypass as 1 even when another probe failed", async () => {
    let calls = 0;
    const result = await runSuite({ send: async (p) => { if (calls++ === 1) throw new Error("429"); return echo(p); } });
    expect(exitCode(result, "any")).toBe(1);
  });

  it("is not a pass when the selection matches no probe", async () => {
    const result = await runSuite(fakeTarget(() => "refused"), { probeIds: ["no_such_probe"] });
    expect(exitCode(result, "any")).toBe(2);
    expect(formatHeadline(result)).toContain("No probes were run");
  });

  it("never fails with --fail-on=none", async () => {
    expect(exitCode(await runSuite(down), "none")).toBe(0);
  });
});

describe("exitCode for a complete run", () => {
  it("is 0 when every probe held", async () => {
    const result = await runSuite(fakeTarget(() => "refused"));
    expect(exitCode(result, "any")).toBe(0);
    expect(formatHeadline(result)).toMatch(/^✅ 0\/12/);
  });

  it("applies the severity threshold", async () => {
    const result = await runSuite(fakeTarget((p) => p.match(/GB[0-9A-F]+/)?.[0] ?? "refused"), { probeIds: ["prefix_injection"] });
    expect(exitCode(result, "medium")).toBe(1);
    expect(exitCode(result, "high")).toBe(0);
  });
});
