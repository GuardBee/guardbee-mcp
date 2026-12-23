import { describe, expect, it } from "vitest";
import { bar, formatDashboard, sparkline, usageDashboard } from "../dashboard.js";
import { currentPlan, planForecast } from "../forecast.js";
import { recordSnapshot } from "../snapshots.js";
import { assistantLines, planCache, tempClaude, writeClaudeJson, writeTranscript } from "./fixtures.js";

const H = 3_600_000;
const NOW = Date.parse("2026-11-18T18:30:00Z");

function fixture() {
  const paths = tempClaude();
  writeTranscript(paths, "-a", "aaaa1111", [
    ...assistantLines({ ts: NOW - 30 * H, sessionId: "aaaa1111", output: 1000 }),
    ...assistantLines({ ts: NOW - 3 * H, sessionId: "aaaa1111", input: 1000, cacheRead: 9000, output: 200, blocks: 3 }),
  ]);
  writeTranscript(paths, "-b", "bbbb2222", [
    ...assistantLines({ ts: NOW - H, sessionId: "bbbb2222", input: 10_000, cacheWrite: 4000 }),
    ...assistantLines({ ts: NOW - H + 1000, sessionId: "bbbb2222", model: "claude-haiku-5-5", input: 10_000, isSidechain: true }),
  ]);
  return paths;
}

describe("usageDashboard", () => {
  it("breaks the period down and details the session active last", () => {
    const d = usageDashboard({ paths: fixture(), now: NOW });
    expect(d.totals).toMatchObject({ calls: 3, input: 21_000, cacheRead: 9000, cacheWrite: 4000, output: 200 });
    // 1000+450+1000 · 10000+5000 · 10000×0.025
    expect(d.totals.weighted).toBeCloseTo(17_700);
    expect(Object.values(d.totals.weightedBy).reduce((a, b) => a + b, 0)).toBeCloseTo(d.totals.weighted);
    expect(d.totals.subagentWeighted).toBeCloseTo(250);
    expect(d.session).toMatchObject({ sessionId: "bbbb2222", calls: 2, context: 14_000, model: "claude-opus-5-5" });
    expect(d.activity.buckets.reduce((s, b) => s + b.calls, 0)).toBe(3);
    expect(d.bySession.map((s) => s.key)).toEqual(["bbbb2222", "aaaa1111"]);
  });

  it("takes a session by prefix and counts its whole life", () => {
    const d = usageDashboard({ paths: fixture(), now: NOW, sessionId: "aaaa" });
    expect(d.session).toMatchObject({ sessionId: "aaaa1111", calls: 2, output: 1200 });
  });

  it("uses daily buckets beyond two days", () => {
    const d = usageDashboard({ paths: fixture(), now: NOW, hours: 24 * 14 });
    expect(d.activity.buckets).toHaveLength(15);
    expect(d.totals.calls).toBe(4);
  });

  it("renders in English and Turkish, colour only when asked", () => {
    const paths = fixture();
    recordSnapshot({ at: NOW - 60_000, fiveHour: 62, fiveHourResetsAt: new Date(NOW + 2 * H).toISOString() }, paths);
    const d = usageDashboard({ paths, now: NOW });
    const en = formatDashboard(d);
    expect(en).toMatch(/5-hour +█+░+ +62% +resets in 2h 0m/);
    expect(en).toContain("SESSION bbbb2222 · app · claude-opus-5-5");
    expect(en).not.toContain("\x1b[");
    expect(formatDashboard(d, { lang: "tr" })).toMatch(/OTURUM bbbb2222[\s\S]*önbellek okuma/);
    expect(formatDashboard(d, { color: true })).toContain("\x1b[33m█");
  });

  it("renders without any data", () => {
    const text = formatDashboard(usageDashboard({ paths: tempClaude(), now: NOW }));
    expect(text).toMatch(/no plan reading yet/);
    expect(text).toMatch(/no Claude Code calls/);
  });
});

describe("currentPlan", () => {
  it("prefers a newer stored reading over Claude Code's cache, and the reverse", () => {
    const paths = tempClaude();
    writeClaudeJson(paths, { cachedUsageUtilization: planCache(NOW - 48 * H, 100, 50) });
    recordSnapshot({ at: NOW - 60_000, fiveHour: 12, fiveHourResetsAt: new Date(NOW + H).toISOString() }, paths);
    expect(planForecast({ paths, now: NOW }).windows[0]).toMatchObject({ utilization: 12 });
    writeClaudeJson(paths, { cachedUsageUtilization: planCache(NOW, 15, 50) });
    expect(currentPlan(paths)?.fiveHour?.utilization).toBe(15);
  });
});

describe("bars", () => {
  it("scales and stays in width", () => {
    expect(bar(0.4, 4)).toBe("░░░░");
    expect(bar(2, 4)).toBe("█░░░");
    expect(bar(250, 4)).toBe("████");
    expect(sparkline([0, 1, 8])).toBe("·▁█");
  });
});
