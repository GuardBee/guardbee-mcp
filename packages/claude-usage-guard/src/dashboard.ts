import { basename } from "path";
import { readAlarmState, type AlarmLang } from "./alarm.js";
import { calibrate, currentPlan, forecastWindow, toPlanPct, type Calibration, type WindowForecast } from "./forecast.js";
import type { ClaudePaths } from "./paths.js";
import { compact } from "./report.js";
import { cacheReadRate, contextSize, modelFactor, scanTranscripts, summarize, weightedTokens, type UsageGroup, type UsageRecord } from "./transcripts.js";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ALARM_MS = 12 * HOUR;

/** Token counts and what each kind contributes to the weighted total. */
export interface TokenBreakdown {
  calls: number;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  weighted: number;
  weightedBy: { input: number; output: number; cacheRead: number; cacheWrite: number };
  /** Share of prompt tokens served from the cache, 0-100 */
  cacheHitPct?: number;
  /** Weighted tokens spent by subagents */
  subagentWeighted: number;
}

export function breakdown(usage: UsageRecord[]): TokenBreakdown {
  const b: TokenBreakdown = {
    calls: usage.length,
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    weighted: 0,
    weightedBy: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    subagentWeighted: 0,
  };
  for (const r of usage) {
    const weighted = weightedTokens(r);
    const factor = modelFactor(r.model, contextSize(r));
    const parts = { input: r.input * factor, output: 5 * r.output * factor, cacheRead: cacheReadRate(r.model) * r.cacheRead * factor, cacheWrite: 0 };
    parts.cacheWrite = weighted - parts.input - parts.output - parts.cacheRead;
    for (const kind of ["input", "output", "cacheRead", "cacheWrite"] as const) {
      b[kind] += r[kind];
      b.weightedBy[kind] += parts[kind];
    }
    b.weighted += weighted;
    if (r.isSidechain) b.subagentWeighted += weighted;
  }
  const prompt = b.input + b.cacheRead + b.cacheWrite;
  if (prompt > 0) b.cacheHitPct = (100 * b.cacheRead) / prompt;
  return b;
}

export interface SessionUsage extends TokenBreakdown {
  sessionId: string;
  project: string;
  model: string;
  firstTs: number;
  lastTs: number;
  /** Prompt size of the latest main-thread call */
  context: number;
  /** Weighted tokens of the latest main-thread call */
  lastCallWeighted: number;
}

/** One session's usage over its whole life, subagents included. */
export function sessionUsage(sessionId: string, options: { paths?: Partial<ClaudePaths> } = {}): SessionUsage | undefined {
  if (!sessionId) return undefined;
  const usage = scanTranscripts({ paths: options.paths, sessionId }).usage.filter((r) => r.sessionId === sessionId);
  if (usage.length === 0) return undefined;
  // "<synthetic>" lines are Claude Code's own messages, not model calls
  const main = usage.filter((r) => !r.isSidechain && contextSize(r) > 0);
  const last = main.at(-1) ?? usage[usage.length - 1];
  return {
    ...breakdown(usage),
    sessionId,
    project: last.project,
    model: last.model,
    firstTs: usage[0].ts,
    lastTs: usage[usage.length - 1].ts,
    context: contextSize(last),
    lastCallWeighted: weightedTokens(last),
  };
}

export interface ActivityBucket {
  start: number;
  weighted: number;
  calls: number;
}

export interface UsageDashboard {
  now: number;
  sinceMs: number;
  hours: number;
  /** When the plan meters were read */
  planAt?: number;
  windows: WindowForecast[];
  /** The requested session, else the one active last */
  session?: SessionUsage;
  totals: TokenBreakdown;
  activity: { bucketMs: number; buckets: ActivityBucket[] };
  byModel: UsageGroup[];
  byProject: UsageGroup[];
  bySession: Array<UsageGroup & { project: string }>;
  tokensPerPct: Calibration["tokensPerPct"];
  alarm?: { at: number; message: string };
}

export interface DashboardOptions {
  paths?: Partial<ClaudePaths>;
  hours?: number;
  /** Session id, or the start of one */
  sessionId?: string;
  now?: number;
}

function activityOf(usage: UsageRecord[], sinceMs: number, now: number): UsageDashboard["activity"] {
  // Up to two days by the hour, longer periods by the day
  const bucketMs = now - sinceMs <= 2 * DAY ? HOUR : DAY;
  // Buckets start on the local clock hour or midnight; Date arithmetic keeps days right across DST
  const cursor = new Date(sinceMs);
  if (bucketMs === HOUR) cursor.setMinutes(0, 0, 0);
  else cursor.setHours(0, 0, 0, 0);
  const buckets: ActivityBucket[] = [];
  while (cursor.getTime() <= now) {
    buckets.push({ start: cursor.getTime(), weighted: 0, calls: 0 });
    if (bucketMs === HOUR) cursor.setTime(cursor.getTime() + HOUR);
    else cursor.setDate(cursor.getDate() + 1);
  }
  let i = 0;
  for (const r of usage) {
    while (i + 1 < buckets.length && buckets[i + 1].start <= r.ts) i++;
    buckets[i].weighted += weightedTokens(r);
    buckets[i].calls++;
  }
  return { bucketMs, buckets };
}

export function usageDashboard(options: DashboardOptions = {}): UsageDashboard {
  const now = options.now ?? Date.now();
  const hours = options.hours ?? 24;
  const sinceMs = now - hours * HOUR;
  const calibration = calibrate({ paths: options.paths, now });
  // Calibration already read at least the last seven days
  const all = now - sinceMs <= 7 * DAY ? calibration.usage : scanTranscripts({ paths: options.paths, sinceMs, untilMs: now }).usage;
  const usage = all.filter((r) => r.ts >= sinceMs && r.ts <= now && contextSize(r) + r.output > 0);

  const plan = currentPlan(options.paths);
  const windows: WindowForecast[] = [];
  if (plan?.fiveHour) windows.push(forecastWindow("five_hour", plan.fiveHour, plan.fetchedAt, calibration, now));
  if (plan?.sevenDay) windows.push(forecastWindow("seven_day", plan.sevenDay, plan.fetchedAt, calibration, now));

  const wanted = options.sessionId;
  const sessionId = wanted ? (all.find((r) => r.sessionId.startsWith(wanted))?.sessionId ?? wanted) : usage.at(-1)?.sessionId;
  const projects = new Map(usage.map((r) => [r.sessionId, r.project]));
  const alert = readAlarmState(options.paths).lastAlert;

  return {
    now,
    sinceMs,
    hours,
    planAt: plan?.fetchedAt,
    windows,
    session: sessionId ? sessionUsage(sessionId, { paths: options.paths }) : undefined,
    totals: breakdown(usage),
    activity: activityOf(usage, sinceMs, now),
    byModel: summarize(usage, "model"),
    byProject: summarize(usage, "project"),
    bySession: summarize(usage, "session").map((g) => ({ ...g, project: projects.get(g.key) ?? "" })),
    tokensPerPct: calibration.tokensPerPct,
    alarm: alert && now - alert.at < ALARM_MS ? { at: alert.at, message: alert.message } : undefined,
  };
}

const EN = {
  title: "Claude usage",
  last: (h: number) => (h % 24 === 0 && h > 24 ? `last ${h / 24} days` : `last ${h} hours`),
  plan: "PLAN (whole account, all devices)",
  five: "5-hour",
  seven: "7-day",
  resets: (d: string) => `resets in ${d}`,
  stale: (p: number) => `reset since the last reading (${p}% then)`,
  noPlan: "no plan reading yet; run /usage in Claude Code once",
  readAt: (d: string) => `read ${d} ago`,
  paceHour: (n: string) => `${n} pt/hour`,
  paceDay: (n: string) => `${n} pt/day`,
  limitAt: (t: string) => `⚠ limit reached at ${t}, before the reset`,
  atReset: (p: number) => `~${p}% at reset`,
  session: "SESSION",
  context: "context",
  lastCall: "last call",
  calls: "calls",
  length: "length",
  cacheHit: "cache hit",
  subagents: "subagents",
  ofLimit: (p: string) => `${p}% of a 5-hour limit`,
  tokens: "TOKENS (this machine)",
  kind: "kind",
  count: "tokens",
  weighted: "weighted",
  share: "share",
  input: "input",
  cacheWrite: "cache write",
  cacheRead: "cache read",
  output: "output",
  total: "total",
  activity: (unit: "hour" | "day") => `ACTIVITY (weighted, per ${unit})`,
  peak: (t: string, n: string) => `peak ${n} at ${t}`,
  models: "MODELS",
  projects: "PROJECTS",
  sessions: "SESSIONS",
  more: (n: number) => `… ${n} more`,
  none: "no Claude Code calls in this period",
  note: "weighted = input + cache writes ×1.25 (5 min) or ×2 (1 h) + cache reads ×0.025-0.1 + output ×5, scaled by model price: roughly what plan limits track",
};

const TR: typeof EN = {
  title: "Claude kullanımı",
  last: (h) => (h % 24 === 0 && h > 24 ? `son ${h / 24} gün` : `son ${h} saat`),
  plan: "PLAN (tüm hesap, bütün cihazlar)",
  five: "5 saat",
  seven: "7 gün",
  resets: (d) => `sıfırlanmaya ${d}`,
  stale: (p) => `son okumadan sonra sıfırlandı (o an %${p})`,
  noPlan: "henüz plan okuması yok; Claude Code'da bir kez /usage çalıştırın",
  readAt: (d) => `${d} önce okundu`,
  paceHour: (n) => `${n} puan/saat`,
  paceDay: (n) => `${n} puan/gün`,
  limitAt: (t) => `⚠ limit ${t} itibarıyla dolar, sıfırlanmadan önce`,
  atReset: (p) => `sıfırlanırken ~%${p}`,
  session: "OTURUM",
  context: "bağlam",
  lastCall: "son çağrı",
  calls: "çağrı",
  length: "süre",
  cacheHit: "önbellek isabeti",
  subagents: "alt ajanlar",
  ofLimit: (p) => `5 saatlik limite oranı %${p}`,
  tokens: "TOKEN (bu makine)",
  kind: "tür",
  count: "token",
  weighted: "ağırlıklı",
  share: "pay",
  input: "girdi",
  cacheWrite: "önbellek yazma",
  cacheRead: "önbellek okuma",
  output: "çıktı",
  total: "toplam",
  activity: (unit) => `ETKİNLİK (ağırlıklı, ${unit === "hour" ? "saatlik" : "günlük"})`,
  peak: (t, n) => `en yoğun ${t}: ${n}`,
  models: "MODELLER",
  projects: "PROJELER",
  sessions: "OTURUMLAR",
  more: (n) => `… ${n} tane daha`,
  none: "bu dönemde Claude Code çağrısı yok",
  note: "ağırlıklı = girdi + önbellek yazma ×1,25 (5 dk) ya da ×2 (1 sa) + önbellek okuma ×0,025-0,1 + çıktı ×5, model fiyatına göre ölçekli: plan limitlerinin yaklaşık izlediği değer",
};

const CODES = { green: "\x1b[32m", yellow: "\x1b[33m", red: "\x1b[31m", cyan: "\x1b[36m", dim: "\x1b[2m", bold: "\x1b[1m" };
type Style = keyof typeof CODES;

export function bar(pct: number, width: number): string {
  // From 1% on at least one cell shows
  const filled = Math.max(pct >= 1 ? 1 : 0, Math.min(width, Math.round((pct / 100) * width)));
  return "█".repeat(filled) + "░".repeat(width - filled);
}

const SPARKS = "▁▂▃▄▅▆▇█";

export function sparkline(values: number[]): string {
  const max = Math.max(0, ...values);
  return values.map((v) => (v <= 0 || max === 0 ? "·" : SPARKS[Math.min(7, Math.floor((v / max) * 7.999))])).join("");
}

function span(ms: number, lang: AlarmLang): string {
  const [d, h, m] = lang === "tr" ? ["g", "sa", "dk"] : ["d", "h", "m"];
  const minutes = Math.max(0, Math.round(ms / 60_000));
  if (minutes < 60) return `${minutes}${m}`;
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)}${h} ${minutes % 60}${m}`;
  return `${Math.floor(minutes / 1440)}${d} ${Math.floor((minutes % 1440) / 60)}${h}`;
}

/** The dashboard as terminal text, times in the local zone. */
export function formatDashboard(d: UsageDashboard, options: { lang?: AlarmLang; color?: boolean; limit?: number } = {}): string {
  const lang = options.lang ?? "en";
  const t = lang === "tr" ? TR : EN;
  const limit = options.limit ?? 5;
  const paint = (s: string, style: Style) => (options.color ? `${CODES[style]}${s}\x1b[0m` : s);
  const pct = (n: number, digits = 0) => (lang === "tr" ? `%${n.toFixed(digits)}` : `${n.toFixed(digits)}%`);
  const day = (ms: number) => new Date(ms).toLocaleDateString(lang === "tr" ? "tr-TR" : "en-GB", { day: "2-digit", month: "short" });
  const when = (ms: number, withDay: boolean) =>
    new Date(ms).toLocaleString(lang === "tr" ? "tr-TR" : "en-GB", { ...(withDay ? { day: "2-digit", month: "short" } : {}), hour: "2-digit", minute: "2-digit" });
  const five = (weighted: number) => toPlanPct(weighted, "five_hour", d);

  const lines = [`${paint(t.title, "bold")} · ${t.last(d.hours)} · ${when(d.now, true)}`];
  const section = (title: string) => lines.push("", paint(title, "cyan"));
  if (d.alarm) lines.push("", paint(d.alarm.message, "red"));

  section(`${t.plan}${d.planAt ? ` · ${t.readAt(span(d.now - d.planAt, lang))}` : ""}`);
  if (d.windows.length === 0) lines.push(`  ${t.noPlan}`);
  for (const w of d.windows) {
    const name = (w.window === "five_hour" ? t.five : t.seven).padEnd(7);
    if (w.stale) {
      lines.push(`  ${name} ${t.stale(Math.round(w.utilization))}`);
      continue;
    }
    const style: Style = w.limitAt || w.utilization >= 85 ? "red" : w.utilization >= 60 ? "yellow" : "green";
    const facts = [w.resetsAt ? t.resets(span(Date.parse(w.resetsAt) - d.now, lang)) : ""];
    if (w.pctPerHour !== undefined) facts.push(w.window === "five_hour" ? t.paceHour(w.pctPerHour.toFixed(1)) : t.paceDay((w.pctPerHour * 24).toFixed(1)));
    if (w.limitAt) facts.push(paint(t.limitAt(when(w.limitAt, w.limitAt - d.now > DAY / 2)), "red"));
    else if (w.atReset !== undefined) facts.push(t.atReset(Math.round(w.atReset)));
    lines.push(`  ${name} ${paint(bar(w.utilization, 24), style)} ${pct(w.utilization).padStart(4)}  ${facts.filter(Boolean).join(" · ")}`);
  }

  if (d.session) {
    const s = d.session;
    section(`${t.session} ${s.sessionId.slice(0, 8)} · ${basename(s.project) || "?"} · ${s.model}`);
    const lastPct = five(s.lastCallWeighted);
    lines.push(
      `  ${t.context} ${compact(s.context)} · ${t.lastCall} ${compact(s.lastCallWeighted)}${lastPct !== undefined ? ` (~${pct(lastPct, 1)})` : ""} · ${s.calls} ${t.calls} · ${t.length} ${span(s.lastTs - s.firstTs, lang)}`
    );
    const facts = [`${t.weighted} ${compact(s.weighted)}`];
    const total = five(s.weighted);
    if (total !== undefined) facts.push(t.ofLimit(total.toFixed(1)));
    if (s.cacheHitPct !== undefined) facts.push(`${t.cacheHit} ${pct(s.cacheHitPct)}`);
    if (s.subagentWeighted > 0) facts.push(`${t.subagents} ${pct((100 * s.subagentWeighted) / s.weighted)}`);
    lines.push(`  ${facts.join(" · ")}`);
  }

  section(t.tokens);
  if (d.totals.calls === 0) {
    lines.push(`  ${t.none}`);
    return lines.join("\n");
  }
  const all = d.totals;
  const share = (n: number) => (all.weighted ? (100 * n) / all.weighted : 0);
  const row = (label: string, tokens: string, weighted: string, rest: string) => `  ${label.padEnd(16)} ${tokens.padStart(8)} ${weighted.padStart(10)}  ${rest}`;
  lines.push(paint(row(t.kind, t.count, t.weighted, t.share), "dim"));
  for (const kind of ["input", "cacheWrite", "cacheRead", "output"] as const) {
    const s = share(all.weightedBy[kind]);
    lines.push(row(t[kind], compact(all[kind]), compact(all.weightedBy[kind]), `${pct(s).padStart(4)} ${bar(s, 16)}`));
  }
  const totalPct = five(all.weighted);
  const totals = [`${all.calls} ${t.calls}`];
  if (all.cacheHitPct !== undefined) totals.push(`${t.cacheHit} ${pct(all.cacheHitPct)}`);
  if (all.subagentWeighted > 0) totals.push(`${t.subagents} ${pct(share(all.subagentWeighted))}`);
  if (totalPct !== undefined) totals.push(t.ofLimit(totalPct.toFixed(1)));
  lines.push(row(t.total, compact(all.input + all.cacheWrite + all.cacheRead + all.output), compact(all.weighted), totals.join(" · ")));

  const { buckets, bucketMs } = d.activity;
  const busiest = buckets.reduce((a, b) => (b.weighted > a.weighted ? b : a));
  section(t.activity(bucketMs === HOUR ? "hour" : "day"));
  lines.push(`  ${sparkline(buckets.map((b) => b.weighted))}  ${t.peak(bucketMs === HOUR ? when(busiest.start, true) : day(busiest.start), compact(busiest.weighted))}`);

  const table = (title: string, groups: UsageGroup[], label: (g: UsageGroup) => string) => {
    section(title);
    for (const g of groups.slice(0, limit)) {
      const s = share(g.weighted);
      const plan = five(g.weighted);
      lines.push(`  ${label(g).slice(0, 34).padEnd(34)} ${compact(g.weighted).padStart(7)} ${pct(s).padStart(4)} ${bar(s, 12)} ${String(g.calls).padStart(5)} ${t.calls}${plan !== undefined ? `  5h ${pct(plan, 1).padStart(6)}` : ""}`);
    }
    if (groups.length > limit) lines.push(`  ${t.more(groups.length - limit)}`);
  };
  table(t.models, d.byModel, (g) => `${g.key}${modelFactor(g.key) !== 1 ? ` (×${modelFactor(g.key)})` : ""}`);
  table(t.projects, d.byProject, (g) => basename(g.key) || "?");
  const projectOf = new Map(d.bySession.map((g) => [g.key, g.project]));
  table(t.sessions, d.bySession, (g) => `${g.key.slice(0, 8)} ${basename(projectOf.get(g.key) ?? "") || "?"}`);

  lines.push("", paint(t.note, "dim"));
  return lines.join("\n");
}
