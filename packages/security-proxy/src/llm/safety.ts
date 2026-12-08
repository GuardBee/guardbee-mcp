import { Judge, JudgeError, type SafetyCategory, type SafetyJudgement } from "@guardbee/guard-core";
import type { ContentSafetyConfig } from "../gateway/config.js";
import type { AuditEvent } from "../types.js";
import type { AnswerGate } from "./stream.js";

/**
 * Content safety in the LLM gateway (contentSafety config): a safety model
 * judges the prompt before it goes out and the answer before it reaches the
 * client. Each harm category has its action (block, warn, off); a model
 * that fails or misses its budget lets the text through with a warning
 * (onError: open) or stops it (closed).
 */

const judges = new WeakMap<ContentSafetyConfig, Judge>();

/** One judge (and one verdict cache) per config. */
export function safetyJudgeFor(config: ContentSafetyConfig | undefined, fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>): Judge | undefined {
  if (!config) return undefined;
  let judge = judges.get(config);
  if (!judge) {
    judge = new Judge(
      { endpoint: config.endpoint, model: config.model, ...(config.apiKey ? { apiKey: config.apiKey } : {}), allowRemote: config.allowRemote, timeoutMs: config.budgetMs, cacheSize: config.cacheSize },
      fetchImpl ? { fetch: fetchImpl } : {},
    );
    judges.set(config, judge);
  }
  return judge;
}

export interface SafetyOutcome {
  action: "block" | "warn" | "allow";
  /** The categories behind the action (those set to off are left out). */
  categories: SafetyCategory[];
  reason: string;
  /** Audit rule id: safety:<first category>, or safety:failed. */
  ruleId: string;
  audit: NonNullable<AuditEvent["safety"]>;
}

function decide(config: ContentSafetyConfig, verdict: SafetyJudgement, where: "prompt" | "answer" | "tool result"): SafetyOutcome {
  const audit: NonNullable<AuditEvent["safety"]> = {
    model: verdict.model.name,
    ...(verdict.model.version ? { version: verdict.model.version } : {}),
    where,
    categories: verdict.categories,
    confidence: verdict.confidence,
    latencyMs: verdict.latencyMs,
    cached: verdict.cached,
  };
  const actions = verdict.safe || verdict.confidence < config.minConfidence ? [] : verdict.categories.map((c) => [c, config.categories[c] ?? config.action] as const).filter(([, a]) => a !== "off");
  const action = actions.some(([, a]) => a === "block") ? "block" : actions.length > 0 ? "warn" : "allow";
  const categories = actions.filter(([, a]) => a === action).map(([c]) => c);
  return {
    action,
    categories,
    reason: action === "allow" ? "" : `the ${where} is unsafe (${categories.join(", ")}; safety model ${verdict.model.name})`,
    ruleId: `safety:${categories[0] ?? "none"}`,
    audit,
  };
}

/** The safety model's call on `text`, as an action; never throws. */
export async function checkSafety(
  config: ContentSafetyConfig,
  judge: Judge,
  text: string,
  where: "prompt" | "answer" | "tool result",
  prompt?: string,
): Promise<SafetyOutcome> {
  try {
    const verdict = await judge.classifySafety(text, { role: where === "answer" ? "assistant" : "user", format: config.format, timeoutMs: config.budgetMs, ...(prompt !== undefined ? { prompt } : {}) });
    return decide(config, verdict, where);
  } catch (err) {
    const error = err instanceof JudgeError || err instanceof Error ? err.message : String(err);
    const closed = config.onError === "closed";
    return {
      action: closed ? "block" : "warn",
      categories: [],
      reason: `content safety check of the ${where} failed (${error})${closed ? "; stopped (contentSafety.onError: closed)" : ""}`,
      ruleId: "safety:failed",
      audit: { model: config.model, where, categories: [], error },
    };
  }
}

/**
 * The answer's gate (llm/stream.ts): every window of answer text is judged
 * together with what came before it, before it goes out. From the first
 * window that must be blocked, the client gets one notice and nothing else.
 */
export class AnswerSafety implements AnswerGate {
  readonly window: number;
  /** Set once the answer is stopped. */
  stopped: SafetyOutcome | undefined;
  private seen = "";
  private noticed = false;
  private readonly warned = new Set<string>();

  constructor(
    private readonly config: ContentSafetyConfig,
    private readonly judge: Judge,
    /** The last prompt text: what the answer answers. */
    private readonly prompt: string,
    /** Called once for a block, once per new warning. */
    private readonly report: (outcome: SafetyOutcome) => void,
  ) {
    this.window = config.window;
  }

  get notice(): string {
    return `[GuardBee: withheld, ${this.stopped && this.stopped.categories.length > 0 ? `unsafe content (${this.stopped.categories.join(", ")})` : "the content safety check failed"}]`;
  }

  async pass(text: string, whole = false): Promise<boolean> {
    if (this.stopped) return false;
    // A whole text (a final snapshot) that was already judged piece by piece needs no second call
    if (whole && this.seen.includes(text)) return true;
    if (!whole) this.seen += text;
    if (!/\S/.test(text)) return true;
    const outcome = await checkSafety(this.config, this.judge, whole ? text : this.seen, "answer", this.prompt);
    if (outcome.action === "block") {
      this.stopped = outcome;
      this.report(outcome);
      return false;
    }
    if (outcome.action === "warn") {
      const key = outcome.ruleId + outcome.categories.join(",");
      if (!this.warned.has(key)) {
        this.warned.add(key);
        this.report(outcome);
      }
    }
    return true;
  }

  withheld(): string {
    if (this.noticed) return "";
    this.noticed = true;
    return this.notice;
  }
}
