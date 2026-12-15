import fs from "fs";
import { createHash } from "crypto";
import { maskPiiInValue, MODEL_PII, PERSONAL_DATA_CATEGORIES, PII_PATTERNS, SPECIAL_CATEGORIES } from "@guardbee/guard-core";
import type { AuditConfig, AuditEvent } from "../types.js";
import { stable } from "../interceptors/definition-drift.js";
import { DashboardSink } from "./dashboard-sink.js";
import { Exporter } from "./exporters.js";
import { applyRetention, listRotated, rotatedName, utcDay } from "./rotation.js";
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

/** How much of the end of a log is read to find its last event: one event line fits many times over. */
const TAIL_BYTES = 1 << 20;

/**
 * The last event hash in an existing JSONL file, so a restart continues the
 * chain. Reads only the end of the file: a log of any size opens at once.
 */
function lastHashIn(filePath: string): string {
  let fd: number;
  try {
    fd = fs.openSync(filePath, "r");
  } catch {
    return GENESIS;
  }
  try {
    const size = fs.fstatSync(fd).size;
    const length = Math.min(size, TAIL_BYTES);
    const buffer = Buffer.alloc(length);
    fs.readSync(fd, buffer, 0, length, size - length);
    const lines = buffer.toString("utf8").split("\n").filter((line) => line.trim() !== "");
    // The first line of a partial read may be cut; the last one is whole
    const last = lines[lines.length - 1];
    if (!last) return GENESIS;
    const hash = (JSON.parse(last) as AuditEvent).hash;
    return typeof hash === "string" ? hash : GENESIS;
  } catch {
    return GENESIS;
  } finally {
    fs.closeSync(fd);
  }
}

/** The previous chain's last hash when the live file is empty but rotated files exist. */
function lastHashOfChain(filePath: string): string {
  const live = lastHashIn(filePath);
  if (live !== GENESIS) return live;
  const rotated = listRotated(filePath);
  return rotated.length ? lastHashIn(rotated[rotated.length - 1]!.file) : GENESIS;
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
  /** File sink with rotation: bytes in the live file and the UTC day it was started on. */
  private bytes = 0;
  private day = "";
  private retentionTimer: ReturnType<typeof setInterval> | null = null;
  private rotateWarned = false;

  constructor(config: AuditConfig, fetchImpl?: typeof fetch) {
    this.config = config;
    if (config.sink === "file" && config.filePath) {
      this.lastHash = config.rotation ? lastHashOfChain(config.filePath) : lastHashIn(config.filePath);
      this.openLive(config.filePath);
      if (config.rotation?.retainDays !== undefined) {
        this.retain();
        // Also when nothing is logged: a quiet gateway still drops expired files
        this.retentionTimer = setInterval(() => this.retain(), 3_600_000);
        this.retentionTimer.unref?.();
      }
    }
    if (config.enabled && config.dashboard) this.dashboard = new DashboardSink(config.dashboard, fetchImpl);
    if (config.enabled && config.exporters?.length) {
      const version = packageVersion();
      this.exporters = config.exporters.map((exporter) => new Exporter(exporter, { version, ...(fetchImpl ? { fetchImpl } : {}) }));
    }
  }

  log(event: AuditEvent): void {
    if (!this.config.enabled) return;
    const unhashed: Omit<AuditEvent, "hash"> = { ...(this.config.tenant ? { tenant: this.config.tenant } : {}), ...this.redact(event), prevHash: this.lastHash };
    const hash = chainHash(unhashed);
    this.lastHash = hash;
    const hashed = { ...unhashed, hash };
    this.dashboard?.push(hashed);
    for (const exporter of this.exporters) exporter.push(hashed);
    const line = JSON.stringify(hashed);
    if (this.config.sink === "file" && this.stream) {
      const bytes = Buffer.byteLength(line) + 1;
      this.rotateIfDue(bytes);
      this.stream.write(line + "\n");
      this.bytes += bytes;
    } else if (this.config.sink === "stdout") {
      // Bare JSON per line: Cloud Logging and other collectors parse it as a structured entry
      process.stdout.write(line + "\n");
    } else {
      process.stderr.write("[guardbee-proxy] " + line + "\n");
    }
  }

  private openLive(filePath: string): void {
    let size = 0;
    let started = new Date();
    try {
      const stat = fs.statSync(filePath);
      size = stat.size;
      started = stat.birthtimeMs > 0 ? stat.birthtime : stat.mtime;
    } catch {
      // a new file
    }
    this.bytes = size;
    this.day = utcDay(started);
    // Opened now, not on the next tick: a rotation right after start renames a file that exists
    const fd = fs.openSync(filePath, "a", 0o600);
    this.stream = fs.createWriteStream("", { fd });
  }

  /** Start a new live file when this line would pass maxBytes or a new UTC day began. The chain continues across files. */
  private rotateIfDue(nextBytes: number): void {
    const rotation = this.config.rotation;
    const filePath = this.config.filePath;
    if (!rotation || !filePath || !this.stream || this.bytes === 0) return;
    const now = new Date();
    const full = rotation.maxBytes !== undefined && this.bytes + nextBytes > rotation.maxBytes;
    const newDay = rotation.daily === true && utcDay(now) !== this.day;
    if (!full && !newDay) return;
    // Never over an earlier rotated file, even two rotations in one millisecond
    let at = now.getTime();
    while (fs.existsSync(rotatedName(filePath, new Date(at)))) at++;
    const target = rotatedName(filePath, new Date(at));
    try {
      // Rename first: writes still queued on the old stream land in the rotated file (same inode)
      fs.renameSync(filePath, target);
    } catch (err) {
      if (!this.rotateWarned) {
        this.rotateWarned = true;
        process.stderr.write(`[guardbee-proxy] audit log rotation failed (${(err as Error).message}); writing on to ${filePath}\n`);
      }
      return;
    }
    this.stream.end();
    this.openLive(filePath);
    this.bytes = 0;
    this.day = utcDay(now);
    if (rotation.retainDays !== undefined) this.retain();
  }

  private retain(): void {
    const { filePath, rotation } = this.config;
    if (!filePath || rotation?.retainDays === undefined) return;
    applyRetention(filePath, rotation.retainDays);
  }

  /** Flush the dashboard queue and close the file. */
  async close(): Promise<void> {
    if (this.retentionTimer) clearInterval(this.retentionTimer);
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
  private expectedPrev: string | undefined = GENESIS;
  /** With `continued`: the first event's prevHash, accepted as where this part of the chain starts. */
  startsAfter: string | undefined;

  /** `continued`: the first event may continue a chain whose earlier files were rotated away or archived. */
  constructor(options: { continued?: boolean } = {}) {
    if (options.continued) this.expectedPrev = undefined;
  }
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
    if (this.expectedPrev === undefined) {
      this.expectedPrev = unhashed.prevHash ?? GENESIS;
      if (this.expectedPrev !== GENESIS) this.startsAfter = this.expectedPrev;
    }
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
    return this.expectedPrev ?? GENESIS;
  }

  get result(): ChainVerification {
    return this.broken ? { ok: false, ...this.broken } : { ok: true, events: this.events };
  }
}

/** Recompute the hash chain of a JSONL audit log. A deleted, inserted or edited line breaks it. */
/** One chain over several files in order (rotated files oldest first, then the live one). */
export function verifyAuditFiles(
  files: { name: string; text: string }[],
  options: { continued?: boolean } = {},
): ({ ok: true; events: number; startsAfter?: string } | { ok: false; file: string; line: number; reason: string }) {
  const verifier = new AuditChainVerifier(options);
  for (const { name, text } of files) {
    for (const [index, line] of text.split("\n").entries()) {
      verifier.push(line, index + 1);
      if (!verifier.ok) {
        const broken = verifier.result as { ok: false; line: number; reason: string };
        return { ok: false, file: name, line: broken.line, reason: broken.reason };
      }
    }
  }
  const result = verifier.result as { ok: true; events: number };
  return { ok: true, events: result.events, ...(verifier.startsAfter ? { startsAfter: verifier.startsAfter } : {}) };
}

export function verifyAuditChain(jsonl: string): ChainVerification {
  const verifier = new AuditChainVerifier();
  for (const [index, line] of jsonl.split("\n").entries()) {
    verifier.push(line, index + 1);
    if (!verifier.ok) break;
  }
  return verifier.result;
}
