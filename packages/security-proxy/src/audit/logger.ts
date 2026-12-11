import fs from "fs";
import { createHash } from "crypto";
import { maskPiiInValue, MODEL_PII, PERSONAL_DATA_CATEGORIES, PII_PATTERNS, SPECIAL_CATEGORIES } from "@guardbee/guard-core";
import type { AuditConfig, AuditEvent } from "../types.js";
import { stable } from "../interceptors/definition-drift.js";
import { DashboardSink } from "./dashboard-sink.js";
import { Exporter } from "./exporters.js";
import path from "path";

function packageVersion(): string {
  try {
    return (JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "package.json"), "utf8")) as { version: string }).version;
  } catch {
    return "1";
  }
}

const GENESIS = "";

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

/** Hash of an event line without its own `hash` field (key order as written). */
function chainHash(unhashed: Omit<AuditEvent, "hash">): string {
  return sha256(JSON.stringify(unhashed));
}

/** The last event hash in an existing JSONL file, so a restart continues the chain. */
function lastHashIn(filePath: string): string {
  let raw: string;
  try {
    raw = fs.readFileSync(filePath, "utf8");
  } catch {
    return GENESIS;
  }
  const lines = raw.split("\n").filter((line) => line.trim() !== "");
  const last = lines[lines.length - 1];
  if (!last) return GENESIS;
  try {
    const hash = (JSON.parse(last) as AuditEvent).hash;
    return typeof hash === "string" ? hash : GENESIS;
  } catch {
    return GENESIS;
  }
}

/**
 * Append events to a JSONL audit log at once, continuing its hash chain: for
 * one-off writers such as `init`, which runs before any proxy does. Events
 * carry no payloads, so nothing is redacted.
 */
export function appendAuditEventsSync(filePath: string, events: Omit<AuditEvent, "hash" | "prevHash">[]): void {
  let prev = lastHashIn(filePath);
  const lines = events.map((event) => {
    const unhashed: Omit<AuditEvent, "hash"> = { ...event, prevHash: prev };
    prev = chainHash(unhashed);
    return JSON.stringify({ ...unhashed, hash: prev }) + "\n";
  });
  fs.appendFileSync(filePath, lines.join(""), { mode: 0o600 });
}

export class AuditLogger {
  private config: AuditConfig;
  private stream: fs.WriteStream | null = null;
  private lastHash = GENESIS;
  private readonly dashboard: DashboardSink | null = null;
  private readonly exporters: Exporter[] = [];

  constructor(config: AuditConfig, fetchImpl?: typeof fetch) {
    this.config = config;
    if (config.sink === "file" && config.filePath) {
      this.lastHash = lastHashIn(config.filePath);
      this.stream = fs.createWriteStream(config.filePath, { flags: "a" });
    }
    if (config.enabled && config.dashboard) this.dashboard = new DashboardSink(config.dashboard, fetchImpl);
    if (config.enabled && config.exporters?.length) {
      const version = packageVersion();
      this.exporters = config.exporters.map((exporter) => new Exporter(exporter, { version, ...(fetchImpl ? { fetchImpl } : {}) }));
    }
  }

  log(event: AuditEvent): void {
    if (!this.config.enabled) return;
    const unhashed: Omit<AuditEvent, "hash"> = { ...this.redact(event), prevHash: this.lastHash };
    const hash = chainHash(unhashed);
    this.lastHash = hash;
    const hashed = { ...unhashed, hash };
    this.dashboard?.push(hashed);
    for (const exporter of this.exporters) exporter.push(hashed);
    const line = JSON.stringify(hashed);
    if (this.config.sink === "file" && this.stream) {
      this.stream.write(line + "\n");
    } else {
      process.stderr.write("[guardbee-proxy] " + line + "\n");
    }
  }

  /** Flush the dashboard queue and close the file. */
  async close(): Promise<void> {
    await Promise.all([this.dashboard?.close(), ...this.exporters.map((exporter) => exporter.close())]);
    await new Promise<void>((resolve) => (this.stream ? this.stream.end(resolve) : resolve()));
  }

  private redact(event: AuditEvent): AuditEvent {
    if (this.config.includePayloads !== false) {
      // Payloads are logged as they were, personal data included, but never a credential
      const { input, output } = event;
      return {
        ...event,
        ...(input !== undefined ? { input: maskCredentials(input) } : {}),
        ...(output !== undefined ? { output: maskCredentials(output) } : {}),
      };
    }
    const { input, output: _output, ...rest } = event;
    return input === undefined ? rest : { ...rest, inputHash: sha256(stable(input)) };
  }
}

const PERSONAL = new Set<string>([...PERSONAL_DATA_CATEGORIES, ...MODEL_PII, ...SPECIAL_CATEGORIES]);
const CREDENTIAL_PLACEHOLDER = new Map(PII_PATTERNS.map((p) => [p.name, p.replacement] as const));

const CREDENTIAL_PLACEHOLDERS = [...new Set([...CREDENTIAL_PLACEHOLDER.entries()].filter(([name]) => !PERSONAL.has(name)).map(([, replacement]) => replacement)), "[REDACTED]"];

/**
 * Whether a logged payload had a credential masked out of it: its strings
 * hold a placeholder the logger writes for one. Such arguments are not the
 * ones the gateway decided on, so a rule cannot be matched on them again.
 */
export function holdsMaskedCredential(value: unknown): boolean {
  let found = false;
  const visit = (node: unknown, depth: number): void => {
    if (found) return;
    // Too deep to look through: taken as masked, which only costs certainty
    if (depth > 64) found = true;
    else if (typeof node === "string") found = CREDENTIAL_PLACEHOLDERS.some((placeholder) => node.includes(placeholder));
    else if (Array.isArray(node)) for (const item of node) visit(item, depth + 1);
    else if (node && typeof node === "object") for (const [key, item] of Object.entries(node)) visit(key, depth + 1), visit(item, depth + 1);
  };
  visit(value, 0);
  return found;
}

/** Provider keys, private keys, tokens and passwords in URLs replaced; personal data left for the log's owner. */
function maskCredentials<T>(value: T): T {
  return maskPiiInValue(value, (name, match) => (PERSONAL.has(name) ? match : (CREDENTIAL_PLACEHOLDER.get(name) ?? "[REDACTED]"))) as T;
}

export type ChainVerification =
  | { ok: true; events: number }
  | { ok: false; line: number; reason: string };

/**
 * Checks a hash chain one line at a time, for a log too large to hold in
 * memory. Feed it every line in order; the first break is kept and later
 * lines are no longer checked.
 */
export class AuditChainVerifier {
  private expectedPrev = GENESIS;
  private events = 0;
  private broken: { line: number; reason: string } | null = null;

  /** Check one line; returns the parsed event, or undefined when the line is not a JSON object. Blank lines are skipped. */
  push(line: string, lineNo: number): AuditEvent | undefined {
    if (line.trim() === "") return undefined;
    let event: unknown;
    try {
      event = JSON.parse(line);
    } catch {
      this.broken ??= { line: lineNo, reason: "not valid JSON" };
      return undefined;
    }
    if (typeof event !== "object" || event === null || Array.isArray(event)) {
      this.broken ??= { line: lineNo, reason: "not an audit event" };
      return undefined;
    }
    if (this.broken) return event as AuditEvent;
    const { hash, ...unhashed } = event as AuditEvent;
    if (unhashed.prevHash !== this.expectedPrev) {
      this.broken = { line: lineNo, reason: "prevHash does not match the previous event (a line was removed or reordered)" };
    } else if (hash !== chainHash(unhashed)) {
      this.broken = { line: lineNo, reason: "hash does not match the event contents (the line was edited)" };
    } else {
      this.expectedPrev = hash;
      this.events++;
    }
    return event as AuditEvent;
  }

  get ok(): boolean {
    return this.broken === null;
  }

  /** The hash of the last event checked; what the next event's prevHash must be. */
  get lastHash(): string {
    return this.expectedPrev;
  }

  get result(): ChainVerification {
    return this.broken ? { ok: false, ...this.broken } : { ok: true, events: this.events };
  }
}

/** Recompute the hash chain of a JSONL audit log. A deleted, inserted or edited line breaks it. */
export function verifyAuditChain(jsonl: string): ChainVerification {
  const verifier = new AuditChainVerifier();
  for (const [index, line] of jsonl.split("\n").entries()) {
    verifier.push(line, index + 1);
    if (!verifier.ok) break;
  }
  return verifier.result;
}
