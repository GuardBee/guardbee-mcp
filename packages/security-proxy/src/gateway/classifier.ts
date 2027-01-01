import { combineWithClassifier, stringsIn, type InjectionClassifier, type ScanResult } from "@guardbee/guard-core";
import type { AuditEvent } from "../types.js";

/**
 * The optional prompt-injection classifier (`classifier:` in the gateway
 * config): `@guardbee/injection-model` in this process, or its sidecar. It is
 * the fast first pass after the rules: a rule's block stands; a high score
 * adds a block (or a warning in warn mode), a middling one a warning. What is
 * still a warning afterwards can go to the LLM judge as before. Off unless
 * configured; it never calls the network except a configured sidecar.
 */
export type GatewayClassifierConfig = ({ url: string; token?: string } | { modelDir?: string }) & {
  timeoutMs: number;
  /** A classifier that fails or misses timeoutMs: keep the rules' decision (open) or block (closed). */
  onError: "open" | "closed";
  warnAt: number;
  blockAt: number;
  /** Where it runs: tool arguments, tool results, resources, LLM gateway prompts. */
  apply: ("arguments" | "results" | "resources" | "llm")[];
};

export class ClassifierError extends Error {
  override name = "ClassifierError";
}

interface ModelModule {
  InjectionModel: { load(options: { dir?: string }): Promise<InjectionClassifier> };
}

class SidecarClassifier implements InjectionClassifier {
  model = "sidecar";
  constructor(private readonly config: { url: string; token?: string; timeoutMs: number }) {}

  async classify(texts: readonly string[]): Promise<number[]> {
    let response: Response;
    try {
      response = await fetch(new URL("/v1/classify", this.config.url), {
        method: "POST",
        headers: { "content-type": "application/json", ...(this.config.token ? { authorization: `Bearer ${this.config.token}` } : {}) },
        body: JSON.stringify({ texts }),
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
    } catch (err) {
      const timedOut = err instanceof Error && err.name === "TimeoutError";
      throw new ClassifierError(timedOut ? `the classifier sidecar did not answer in ${this.config.timeoutMs} ms` : `the classifier sidecar is unreachable (${err instanceof Error ? err.name : typeof err})`);
    }
    if (!response.ok) throw new ClassifierError(`the classifier sidecar answered HTTP ${response.status}`);
    const body = (await response.json().catch(() => null)) as { scores?: unknown; model?: unknown } | null;
    const scores = body?.scores;
    if (!Array.isArray(scores) || scores.length !== texts.length || !scores.every((s) => typeof s === "number" && s >= 0 && s <= 1)) {
      throw new ClassifierError("the classifier sidecar sent an answer in the wrong shape");
    }
    if (typeof body?.model === "string") this.model = body.model;
    return scores as number[];
  }
}

class LocalClassifier implements InjectionClassifier {
  model = "@guardbee/injection-model";
  private loaded?: Promise<InjectionClassifier>;
  constructor(private readonly dir: string | undefined) {}

  async classify(texts: readonly string[]): Promise<number[]> {
    this.loaded ??= this.load();
    // A failed load is tried again on the next call, not remembered
    const model = await this.loaded.catch((err: unknown) => {
      this.loaded = undefined;
      throw err;
    });
    this.model = model.model;
    try {
      return await model.classify(texts);
    } catch (err) {
      throw new ClassifierError(`the injection model failed (${err instanceof Error ? err.name : typeof err})`);
    }
  }

  private async load(): Promise<InjectionClassifier> {
    let mod: ModelModule;
    try {
      mod = (await import("@guardbee/injection-model" as string)) as ModelModule;
    } catch {
      throw new ClassifierError("classifier: needs @guardbee/injection-model installed next to the proxy (or classifier.url for a sidecar)");
    }
    try {
      return await mod.InjectionModel.load(this.dir ? { dir: this.dir } : {});
    } catch (err) {
      throw new ClassifierError(`the injection model did not load: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

const classifiers = new WeakMap<GatewayClassifierConfig, InjectionClassifier>();

/** One classifier (one loaded model) per config, shared by every session. */
export function classifierFor(config: GatewayClassifierConfig | undefined, where: GatewayClassifierConfig["apply"][number]): InjectionClassifier | undefined {
  if (!config || !config.apply.includes(where)) return undefined;
  let classifier = classifiers.get(config);
  if (!classifier) {
    classifier = "url" in config ? new SidecarClassifier(config) : new LocalClassifier(config.modelDir);
    classifiers.set(config, classifier);
  }
  return classifier;
}

export interface Classified {
  scan: ScanResult;
  audit?: NonNullable<AuditEvent["classifier"]>;
}

/**
 * What the classifier said about one text. `score` is the model's own number,
 * absent when it failed; `audit` is the record that goes into the audit event,
 * with the score rounded. Plain data: the decision core takes it as input and
 * a logged event can be turned back into it.
 */
export interface ClassifierReading {
  score?: number;
  audit: NonNullable<AuditEvent["classifier"]>;
}

/** The `type` of an MCP content block: a label of the protocol, not text from the tool. */
const CONTENT_TYPES: ReadonlySet<unknown> = new Set(["text", "image", "audio", "resource", "resource_link"]);

function withoutContentTypes(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutContentTypes);
  if (!value || typeof value !== "object") return value;
  return Object.entries(value).map(([key, item]) => (key === "type" && CONTENT_TYPES.has(item) ? null : withoutContentTypes(item)));
}

/** The text the classifier scores in a value; empty when there is nothing to score. */
export function classifierText(value: unknown): string {
  return stringsIn(withoutContentTypes(value)).join("\n").trim();
}

/** Ask the classifier for a score within `timeoutMs`. Never throws: a failure is a reading with its error. */
export async function readClassifier(config: Pick<GatewayClassifierConfig, "timeoutMs">, classifier: InjectionClassifier, text: string): Promise<ClassifierReading> {
  const started = performance.now();
  let timer: NodeJS.Timeout | undefined;
  try {
    const [score] = await Promise.race([
      classifier.classify([text]),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ClassifierError(`the classifier did not answer in ${config.timeoutMs} ms`)), config.timeoutMs);
      }),
    ]);
    const latencyMs = Math.round(performance.now() - started);
    return { score: score!, audit: { model: classifier.model, score: Number(score!.toFixed(4)), latencyMs } };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    return { audit: { model: classifier.model, latencyMs: Math.round(performance.now() - started), error } };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Combine a classifier reading with the rules' result: a high score blocks
 * or warns in warn mode, a middling one warns, a failure keeps the rules'
 * decision under onError: open and blocks under onError: closed. Pure.
 */
export function applyClassifierReading(config: Pick<GatewayClassifierConfig, "onError" | "warnAt" | "blockAt">, reading: ClassifierReading, rules: ScanResult, mode: "block" | "warn"): Classified {
  const { audit } = reading;
  if (reading.score === undefined) {
    if (config.onError === "closed") return { scan: { action: "block", reason: `Prompt injection classifier unavailable (onError: closed): ${audit.error}` }, audit };
    return { scan: rules, audit };
  }
  return { scan: combineWithClassifier(rules, reading.score, config, mode, audit.model), audit };
}

/** Score the text in `value` and combine it with the rules' result. Never called for a rule's block. */
export async function classifyInjection(config: GatewayClassifierConfig, classifier: InjectionClassifier, value: unknown, rules: ScanResult, mode: "block" | "warn"): Promise<Classified> {
  if (rules.action === "block") return { scan: rules };
  const text = classifierText(value);
  if (!text) return { scan: rules };
  return applyClassifierReading(config, await readClassifier(config, classifier, text), rules, mode);
}
