import fs from "fs";
import { createHash } from "crypto";
import type { Readable } from "stream";
import { AuditChainVerifier } from "../audit/logger.js";
import { SIMULATION_FIELDS } from "../audit/simulation.js";
import { stable } from "../interceptors/definition-drift.js";
import type { ApprovalOutcome } from "../gateway/approval.js";
import type { AuditEvent } from "../types.js";

/**
 * Reads a JSONL audit log for the policy simulator, line by line. The hash
 * chain is checked on the way; a line that is not an audit event, has a
 * field of the wrong type, or is too long or too deeply nested is counted
 * as malformed and skipped. The events are put back together into tool
 * calls, per session.
 *
 * Today a log does not say which events belong to one call. The gateway
 * writes them in a fixed order, though: checks before the call, then
 * tool_call when it forwards, then checks on the result and tool_response.
 * The reader follows that order per session and tool, and tells calls
 * apart by their argument hash when several of the same tool overlap. A
 * log that carries `callId` is grouped by it instead, exactly.
 */

/** Fields a newer gateway may add to each event; every one is optional, and a log without them reads the same. */
export interface SimulationFields {
  /** SHA-256 of the policy the decision was made under. */
  policyHash?: string;
  policyVersion?: number | string;
  /** Ties the events of one tool call together. */
  callId?: string;
  /** The check that wrote the event, e.g. policy or toxic-flow. */
  stage?: string;
  /** The action the gateway took at that stage. */
  action?: string;
  /** The caller's groups, hashed or in clear, as the gateway logs them. */
  groups?: string[];
  /** Keyed hashes of the topics found in what was checked. */
  topics?: string[];
  /** Names the salt groups and topics were hashed with. */
  saltId?: string;
  /** The gateway process that wrote the event. */
  processId?: string;
  /** The event's number among those its process wrote, from 1. */
  seq?: number;
}

export type LoggedEvent = AuditEvent & SimulationFields;

export interface LogEntry {
  /** 1-based line number in the file. */
  line: number;
  event: LoggedEvent;
}

export type CallOutcome =
  /** The upstream answered: a tool_response was logged. */
  | "answered"
  /** Refused before or after the upstream: blocked, a strict toxic flow, a refused approval. */
  | "refused"
  /** Forwarded, but the log ends before an answer. */
  | "forwarded"
  /** Only checks were logged, nothing decided, e.g. a hook that asked the person. */
  | "open";

export interface CallRecord {
  /** The logged callId, or `<session>#<n>` in log order. */
  id: string;
  /** How the events were grouped: by callId, or by the order the gateway writes them. */
  pairing: "callId" | "sequence";
  sessionId?: string;
  user?: string;
  tool: string;
  upstream?: string;
  labels: string[];
  /** When the first event of the call was written. */
  ts: string;
  events: LogEntry[];
  /** The tool_call event: the gateway forwarded the call. */
  call?: LogEntry;
  response?: LogEntry;
  /** The event that ended the call without an answer. */
  refusal?: LogEntry;
  /** Whether the refusal came after the upstream answered: a check on the result. */
  refusedAfterCall?: boolean;
  /** Written by guardbee-hook rather than the gateway: decided by the hook's own checks, in the hook's order. */
  hook?: boolean;
  outcome: CallOutcome;
  /** The last approval answer logged for the call; `asked` is a hook that left it to the client. */
  approval?: ApprovalOutcome | "asked";
  /** The arguments, when the log carries payloads. */
  args?: Record<string, unknown>;
  /** SHA-256 of the arguments as the logger writes it; computed from `args` when those are logged. */
  inputHash?: string;
  /** The result as the agent got it, masked; only with payloads on. */
  output?: unknown;
  /** Taint before the call: the snapshot on its first event. */
  taint?: { sawUntrusted: boolean; sawSensitive: boolean };
  groups?: string[];
  topics?: string[];
  saltId?: string;
  policyHash?: string;
  policyVersion?: number | string;
}

export interface SessionRecord {
  /** Absent for a stdio log: the whole file is one session, as the process was. */
  sessionId?: string;
  calls: CallRecord[];
  /** Events that are not part of a tool call: tools/list findings, resources, prompts, sampling. */
  other: LogEntry[];
  /** Answers inside the period to calls that started before it: they reached the agent, decided as the log says. */
  history: LogEntry[];
  /**
   * Whether every event of the session came from one known process. False
   * for a log without session ids or process ids, where processes that
   * appended to one file cannot be told apart: the session may restart.
   */
  oneProcess: boolean;
  /**
   * Whether the read log holds the session from its start: one process wrote
   * it, the log holds that process's first event, and the period does not
   * cut into the session. Counters such as the anomaly checks then start
   * from zero at the session's first event.
   */
  complete: boolean;
}

/**
 * The hash chain: absent when no event carries a hash, as in a log written
 * by something other than AuditLogger. `lastHash` is the hash of the file's
 * last event, to pin the log a report was made from.
 */
export type AuditChainStatus =
  | { status: "absent" }
  | { status: "intact"; events: number; lastHash: string }
  | { status: "broken"; line: number; reason: string; lastHash?: string };

export interface AuditLogRead {
  /** Events read, broken lines left out. */
  events: number;
  /** Events inside the period, the ones grouped into sessions. */
  inPeriod: number;
  malformed: { count: number; lines: number[] };
  chain: AuditChainStatus;
  /** Call events with arguments in clear, with only their hash, and with a result in clear. */
  payloads: { input: number; inputHash: number; output: number };
  /**
   * Call events inside the period, and how many carry none of the
   * simulation fields: written with `audit.simulationFields` off, its
   * default, or by a gateway from before the fields existed.
   */
  simulationFields: { calls: number; without: number };
  /** Distinct policyHash values, in the order they appear. More than one: the policy changed during the log. */
  policyHashes: string[];
  /**
   * The policy in force over the period: an entry at the first event that
   * names one, then one each time its hash or its dashboard version changes.
   * The first MAX_POLICY_CHANGES are kept; `policyChanges` counts them all.
   */
  policies: PolicySpan[];
  policyChanges: number;
  /** First and last timestamp inside the period. */
  period?: { from: string; to: string };
  /**
   * The gateway processes that wrote the calls of the period. `known` is
   * false when some call event carries no processId, as in a log from before
   * processes were told apart: how many there were is not known then.
   * `fromStart`: the period holds every one of them from its first event,
   * so counters kept in a process start at zero inside the period.
   */
  processes: { count: number; known: boolean; fromStart: boolean };
  /**
   * The tools a definition change was logged for, by a pin store, a lock
   * baseline or the drift check, anywhere in the log up to the end of the
   * period. `locked` holds those a lock baseline named. `complete`: the log
   * holds every process of the period from its first event, so it holds
   * every change those processes found; a log that starts later, such as
   * a rotated file, may miss one.
   */
  definitionChanges: { tools: string[]; locked: string[]; complete: boolean };
  sessions: SessionRecord[];
}

/** Where a policy took over in the log: the event that first carries its hash and version. */
export interface PolicySpan {
  line: number;
  ts: string;
  policyHash?: string;
  policyVersion?: number | string;
}

/** Policy changes kept for the report; a log that changes policy more often is counted, not listed. */
export const MAX_POLICY_CHANGES = 20;

export interface ReadOptions {
  /** Inclusive. */
  from?: Date;
  /** Exclusive. */
  to?: Date;
  /** How many malformed line numbers to keep for the report; all are counted. */
  maxMalformedLines?: number;
  /** Longest line read, in bytes; a longer one is skipped without being held in memory and counted as malformed. Default 16 MiB. */
  maxLineLength?: number;
  /** Deepest nesting of objects and arrays read; a deeper line is malformed. Default 256. */
  maxDepth?: number;
}

const EVENT_TYPES = new Set<AuditEvent["type"]>(["tool_call", "tool_response", "blocked", "warn", "toxic_flow", "resource_read", "approval"]);
const APPROVAL = /^(approved|declined|timed-out|unavailable|input-required|asked):/;

const isString = (value: unknown): value is string => typeof value === "string";
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isStringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every(isString);
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const optional = (test: (value: unknown) => boolean) => (value: unknown) => value === undefined || test(value);

/** The type of every field the simulator reads; a line with any other is malformed. */
const FIELDS: Record<string, (value: unknown) => boolean> = {
  hash: optional(isString),
  prevHash: optional(isString),
  sessionId: optional(isString),
  user: optional(isString),
  tool: optional(isString),
  server: optional(isString),
  upstream: optional(isString),
  ruleId: optional(isString),
  reason: optional(isString),
  inputHash: optional(isString),
  policyHash: optional(isString),
  callId: optional(isString),
  stage: optional(isString),
  action: optional(isString),
  saltId: optional(isString),
  processId: optional(isString),
  seq: optional(isNumber),
  policyVersion: optional((value) => isString(value) || isNumber(value)),
  labels: optional(isStringArray),
  groups: optional(isStringArray),
  topics: optional(isStringArray),
  taint: optional((value) => isObject(value) && typeof value["sawUntrusted"] === "boolean" && typeof value["sawSensitive"] === "boolean"),
  piiHits: optional((value) => isObject(value) && Object.values(value).every(isNumber)),
  judge: optional(
    (value) =>
      isObject(value) &&
      isString(value["model"]) &&
      optional(isString)(value["version"]) &&
      optional((verdict) => verdict === "malicious" || verdict === "suspicious" || verdict === "benign")(value["verdict"]) &&
      optional(isNumber)(value["confidence"]) &&
      optional(isNumber)(value["latencyMs"]) &&
      optional((cached) => typeof cached === "boolean")(value["cached"]) &&
      optional(isString)(value["error"]) &&
      optional(isString)(value["outcome"]),
  ),
  pin: optional(
    (value) =>
      isObject(value) &&
      (value["kind"] === "changed" || value["kind"] === "added" || value["kind"] === "duplicate") &&
      optional((action) => action === "block" || action === "approve" || action === "warn")(value["action"]),
  ),
  classifier: optional((value) => isObject(value) && isString(value["model"]) && optional(isNumber)(value["score"]) && optional(isNumber)(value["latencyMs"]) && optional(isString)(value["error"])),
};

/** The event, or null when it is not one the simulator can read safely. */
function normalize(raw: AuditEvent): LoggedEvent | null {
  if (typeof raw.ts !== "string" || !Number.isFinite(Date.parse(raw.ts)) || !EVENT_TYPES.has(raw.type)) return null;
  const event = raw as unknown as Record<string, unknown>;
  for (const [key, valid] of Object.entries(FIELDS)) if (!valid(event[key])) return null;
  return raw as LoggedEvent;
}

/** How deeply objects and arrays nest in a JSON text, strings skipped; stops counting past `limit`. */
function nesting(text: string, limit: number): number {
  let depth = 0;
  let deepest = 0;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    if (inString) {
      if (ch === 92) i++;
      else if (ch === 34) inString = false;
    } else if (ch === 34) inString = true;
    else if (ch === 123 || ch === 91) {
      if (++depth > deepest && (deepest = depth) > limit) return deepest;
    } else if (ch === 125 || ch === 93) depth--;
  }
  return deepest;
}

/**
 * Whether an event belongs to a tool call. The events the gateway writes
 * while deciding a call and checking its result carry the tool's labels,
 * except those of PII detection on the result, whose rule ids start with
 * `pii:`. Tools/list findings, resource reads, prompts and sampling carry
 * no labels either.
 */
function isCallEvent(event: LoggedEvent): boolean {
  // Sampling runs inside a call but is the server's request, not the agent's call
  if (event.tool?.startsWith("sampling:")) return false;
  // A tools/list the call made itself carries its callId, but its findings are about the list, not the call.
  // PII detection on the result logs only where the result came from, and a failure there withholds the result
  if (event.callId !== undefined) return event.labels !== undefined || (event.ruleId?.startsWith("pii:") ?? false);
  // A gateway that writes processId also writes callId on every event of a call
  if (event.processId !== undefined) return false;
  return event.tool !== undefined && event.labels !== undefined && event.type !== "resource_read";
}

/** The rules a pin store and a lock baseline name a tool definition change by, at tools/list and at the call. */
const PIN_RULE = /^pin:(changed|added|duplicate)$/;
const LOCK_RULE = /^lock:(tool-changed|tool-added|duplicate-name)$/;

/** The definition drift check's findings, at tools/list and at the call: a tool that changed during the session. */
const DRIFT_FINDING = /\(MCP03:2025\)\.?$/;

/**
 * Whether an event reports a change of a tool's definition: one since it
 * was pinned, found by a pin store or a lock baseline, or one during the
 * session, found by the drift check. A lock baseline's are told apart.
 */
function definitionChangeOf(event: LoggedEvent): "pin" | "lock" | undefined {
  if (event.tool === undefined || event.tool.startsWith("prompt:")) return undefined;
  if (event.ruleId === undefined) return (event.type === "blocked" || event.type === "warn") && DRIFT_FINDING.test(event.reason ?? "") ? "pin" : undefined;
  if (PIN_RULE.test(event.ruleId)) return "pin";
  return LOCK_RULE.test(event.ruleId) ? "lock" : undefined;
}

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

/**
 * The key two events of one call share: the hash of their arguments, the
 * same one AuditLogger writes when payloads are off, so a log that mixes
 * both settings still pairs.
 */
function inputKey(event: LoggedEvent): string | undefined {
  // An egress-secrets event logs the arguments with the credential masked: not the call's own
  if (event.ruleId === "egress:credential") return undefined;
  if (event.input !== undefined) return sha256(stable(event.input));
  return event.inputHash;
}

/** Ends the call: blocked, a strict toxic flow, or an approval that was not given. */
function refuses(event: LoggedEvent): boolean {
  if (event.type === "blocked") return true;
  if (event.type === "toxic_flow") return /taint\.mode=strict\)$/.test(event.reason ?? "");
  if (event.type === "approval") {
    const outcome = APPROVAL.exec(event.reason ?? "")?.[1];
    return outcome !== undefined && outcome !== "approved" && outcome !== "asked";
  }
  return false;
}

/** guardbee-hook writes no `server` and no callId: the agent runs the tool, not a gateway. */
const isHookEvent = (event: LoggedEvent) => event.server === undefined && event.callId === undefined;

/** A check on what came back rather than on the call. */
const onResult = (event: LoggedEvent) => event.stage === "result" || event.stage === "topic";

/**
 * Calls of one tool that are waiting for their next event, oldest first. A
 * call a log never ends, such as a hook question nobody answered, would
 * slow down every later event of the tool; past MAX_OPEN the oldest is left
 * open for good and no longer matched.
 */
const MAX_OPEN = 256;

interface OpenCalls {
  /** Not forwarded yet: only checks logged. */
  pending: CallRecord[];
  /** Forwarded, waiting for the answer. */
  forwarded: CallRecord[];
}

/** Puts one session's call events back together. */
class SessionGrouper {
  readonly record: SessionRecord;
  private readonly open = new Map<string, OpenCalls>();
  private readonly byCallId = new Map<string, CallRecord>();
  /** Calls that started before the period: grouped so their later events are not taken for new calls, never reported. */
  private readonly before = new WeakSet<CallRecord>();
  /** The last call that ended, per tool: where a refusal's anomaly follow-up goes. */
  private readonly lastEnded = new Map<string, CallRecord>();
  /** The entry last added to a call, to tell what directly follows a refusal. */
  private lastEntry: LogEntry | undefined;
  private readonly processes = new Set<string | undefined>();
  private count = 0;

  constructor(sessionId: string | undefined) {
    this.record = { ...(sessionId !== undefined ? { sessionId } : {}), calls: [], other: [], history: [], oneProcess: true, complete: false };
  }

  /** The line of the session's first event, and whether any came before the period, from any process. */
  firstLine: number | undefined;
  startedBefore = false;
  readonly writers = new Set<string | undefined>();

  /** `inPeriod` false: an event before the period, read only to know which calls were already running. */
  add(entry: LogEntry, inPeriod: boolean): void {
    const { event } = entry;
    if (inPeriod) this.processes.add(event.processId);
    this.firstLine ??= entry.line;
    if (!inPeriod) this.startedBefore = true;
    this.writers.add(event.processId);
    if (!isCallEvent(event)) {
      if (inPeriod) this.record.other.push(entry);
      return;
    }
    let call: CallRecord;
    if (event.callId !== undefined) {
      const known = this.byCallId.get(event.callId);
      call = known ?? this.start(entry, inPeriod, "callId");
      if (!known) this.byCallId.set(event.callId, call);
    } else {
      call = this.sequenced(entry, inPeriod);
    }
    // An answer inside the period to a call decided before it still reaches the agent
    if (this.before.has(call)) {
      if (inPeriod && event.type === "tool_response" && !call.response) this.record.history.push(entry);
    }
    this.attach(call, entry);
  }

  /** Close what the log left open. */
  finish(): SessionRecord {
    for (const call of this.record.calls) {
      if (call.outcome === "open" && call.call) call.outcome = "forwarded";
    }
    // Without session ids, only a process id says that one process wrote the session
    this.record.oneProcess = this.record.sessionId !== undefined || (this.processes.size <= 1 && !this.processes.has(undefined));
    return this.record;
  }

  private index(tool: string): OpenCalls {
    let open = this.open.get(tool);
    if (!open) this.open.set(tool, (open = { pending: [], forwarded: [] }));
    return open;
  }

  /** The call an event without callId belongs to, by the order the gateway writes them. */
  private sequenced(entry: LogEntry, inPeriod: boolean): CallRecord {
    const { event } = entry;
    const tool = event.tool!;
    const key = inputKey(event);
    const { pending, forwarded } = this.index(tool);
    const sameInput = (call: CallRecord) => key === undefined || call.inputHash === undefined || call.inputHash === key;
    // A check that already ran for a pending call starts the next call of the same tool
    const repeats = (call: CallRecord) =>
      call.events.some((e) => e.event.type === event.type && e.event.ruleId === event.ruleId && e.event.reason === event.reason);
    const ended = this.lastEnded.get(tool);
    const follows = ended !== undefined && ended.events[ended.events.length - 1] === this.lastEntry;

    if (event.type === "tool_call") return pending.find(sameInput) ?? this.start(entry, inPeriod);
    if (event.type === "tool_response") {
      // A hook logs the answer after its checks on it, even when one of them stopped the agent
      if (isHookEvent(event) && follows && ended!.refusedAfterCall && !ended!.response) return ended!;
      return forwarded[0] ?? pending[0] ?? this.start(entry, inPeriod);
    }

    // A refused call counts toward anomaly.repeatedBlocks: that warning follows the refusal, without arguments
    if (event.ruleId?.startsWith("anomaly:") && key === undefined && event.output === undefined) {
      if (ended?.outcome === "refused" && follows) return ended;
    }
    // Before the call, checks log the arguments; after it, the result or nothing
    if (key !== undefined) return pending.find((call) => sameInput(call) && !repeats(call)) ?? this.start(entry, inPeriod);
    if (event.output !== undefined) return forwarded[0] ?? this.start(entry, inPeriod);
    // A hook's checks on a result: the call the person allowed has no tool_call event
    if (isHookEvent(event) && onResult(event)) return forwarded[0] ?? pending[0] ?? this.start(entry, inPeriod);
    return forwarded[0] ?? pending.find((call) => !repeats(call)) ?? this.start(entry, inPeriod);
  }

  private start(entry: LogEntry, inPeriod: boolean, pairing: CallRecord["pairing"] = "sequence"): CallRecord {
    const { event } = entry;
    const call: CallRecord = {
      id: event.callId ?? `${this.record.sessionId ?? "stdio"}#${++this.count}`,
      pairing,
      ...(event.sessionId !== undefined ? { sessionId: event.sessionId } : {}),
      ...(event.user !== undefined ? { user: event.user } : {}),
      tool: event.tool ?? "",
      ...(event.upstream !== undefined ? { upstream: event.upstream } : {}),
      labels: event.labels ?? [],
      ts: event.ts,
      events: [],
      outcome: "open",
      ...(isHookEvent(event) ? { hook: true } : {}),
      ...(event.taint ? { taint: event.taint } : {}),
    };
    if (inPeriod) this.record.calls.push(call);
    else this.before.add(call);
    if (pairing === "sequence") {
      const { pending } = this.index(call.tool);
      pending.push(call);
      if (pending.length > MAX_OPEN) pending.shift();
    }
    return call;
  }

  private attach(call: CallRecord, entry: LogEntry): void {
    const { event } = entry;
    const answered = call.response !== undefined || call.outcome === "refused";
    this.lastEntry = entry;
    call.events.push(entry);
    if (answered) {
      if (event.type === "tool_response" && !call.response) {
        call.response = entry;
        if (event.output !== undefined) call.output = event.output;
      }
      return;
    }

    const key = inputKey(event);
    if (key !== undefined && call.inputHash === undefined) call.inputHash = key;
    if (event.input !== undefined && event.ruleId !== "egress:credential" && call.args === undefined && typeof event.input === "object" && event.input !== null && !Array.isArray(event.input)) {
      call.args = event.input as Record<string, unknown>;
    }
    if (event.user !== undefined && call.user === undefined) call.user = event.user;
    if (event.groups && !call.groups) call.groups = event.groups;
    if (event.topics && !call.topics && !onResult(event)) call.topics = event.topics;
    if (event.saltId && !call.saltId) call.saltId = event.saltId;
    if (event.policyHash && !call.policyHash) call.policyHash = event.policyHash;
    if (event.policyVersion !== undefined && call.policyVersion === undefined) call.policyVersion = event.policyVersion;
    if (event.labels && call.labels.length === 0) call.labels = event.labels;
    // Taint as the decision saw it: the result of the call itself is in a tool_response's snapshot
    if (!call.taint && event.taint && !call.call && event.type !== "tool_response") call.taint = event.taint;

    if (event.type === "approval") {
      const outcome = APPROVAL.exec(event.reason ?? "")?.[1];
      if (outcome) call.approval = outcome as CallRecord["approval"];
    }
    if (event.type === "tool_call") {
      call.call = entry;
      this.move(call);
    }
    if (event.output !== undefined && event.type === "tool_response") call.output = event.output;
    if (event.type === "tool_response") {
      call.response = entry;
      call.outcome = "answered";
      this.end(call);
    } else if (refuses(event)) {
      call.refusal = entry;
      call.outcome = "refused";
      call.refusedAfterCall = call.call !== undefined || onResult(event);
      this.end(call);
    }
  }

  /** Forwarded: from the pending calls of its tool to the forwarded ones. */
  private move(call: CallRecord): void {
    if (call.pairing !== "sequence") return;
    const open = this.index(call.tool);
    const at = open.pending.indexOf(call);
    if (at !== -1) open.pending.splice(at, 1);
    open.forwarded.push(call);
    if (open.forwarded.length > MAX_OPEN) open.forwarded.shift();
  }

  private end(call: CallRecord): void {
    // A call from before the period is never reported: keep only what pairs a follow-up
    if (this.before.has(call)) call.events = call.events.slice(-1);
    if (call.pairing === "sequence") {
      const open = this.index(call.tool);
      for (const list of [open.pending, open.forwarded]) {
        const at = list.indexOf(call);
        if (at !== -1) list.splice(at, 1);
      }
    }
    this.lastEnded.set(call.tool, call);
  }
}

/**
 * Reads an audit log pushed to it line by line. readAuditLog drives it from
 * a file; a caller with lines already at hand can drive it directly.
 */
export class AuditLogReader {
  private readonly verifier = new AuditChainVerifier();
  private readonly sessions = new Map<string, SessionGrouper>();
  /** The line where each process wrote its first event, when the log holds it. */
  private readonly processStarts = new Map<string, number>();
  /** Processes that wrote a call event inside the period, and whether one came without a processId. */
  private readonly periodProcesses = new Set<string>();
  private unknownProcess = false;
  /** Processes whose first event is inside the period. */
  private readonly startedInPeriod = new Set<string>();
  private readonly hashes = new Set<string>();
  private readonly changedTools = new Set<string>();
  private readonly lockedChanges = new Set<string>();
  private readonly policies: PolicySpan[] = [];
  private policyChanges = 0;
  private lastPolicy: string | undefined;
  private readonly from: number;
  private readonly to: number;
  private readonly maxMalformed: number;
  private lineNo = 0;
  private events = 0;
  private inPeriod = 0;
  private hashed = false;
  private lastHash: string | undefined;
  private first: string | undefined;
  private last: string | undefined;
  private readonly malformed = { count: 0, lines: [] as number[] };
  private readonly maxLength: number;
  private readonly maxDepth: number;
  private unchained: number | undefined;
  private readonly payloads = { input: 0, inputHash: 0, output: 0 };
  private readonly fields = { calls: 0, without: 0 };

  constructor(options: ReadOptions = {}) {
    this.from = options.from?.getTime() ?? -Infinity;
    this.to = options.to?.getTime() ?? Infinity;
    this.maxMalformed = options.maxMalformedLines ?? 20;
    this.maxLength = options.maxLineLength ?? 16 * 1024 * 1024;
    this.maxDepth = options.maxDepth ?? 256;
  }

  /** The longest line push() reads, in bytes. */
  get maxLineLength(): number {
    return this.maxLength;
  }

  push(line: string): void {
    const lineNo = ++this.lineNo;
    if (line.trim() === "") return;
    // Too long or too deep to check safely: the chain cannot be verified past it either
    const raw = Buffer.byteLength(line) > this.maxLength || nesting(line, this.maxDepth) > this.maxDepth ? undefined : this.verifier.push(line, lineNo);
    const event = raw ? normalize(raw) : null;
    if (!event) {
      this.countMalformed(lineNo);
      return;
    }
    this.events++;
    if (typeof event.hash === "string") {
      this.hashed = true;
      this.lastHash = event.hash;
    } else if (this.hashed) {
      // A line without a hash after chained ones: removing the hashes must not pass for a log that never had them
      this.unchained ??= lineNo;
    }
    const at = Date.parse(event.ts);
    if (at >= this.to) return;
    const change = definitionChangeOf(event);
    if (change) (change === "lock" ? this.lockedChanges : this.changedTools).add(event.tool!);
    const inPeriod = at >= this.from;
    if (inPeriod) {
      this.inPeriod++;
      this.first ??= event.ts;
      this.last = event.ts;
      if (event.policyHash) this.hashes.add(event.policyHash);
      this.notePolicy(event, lineNo);
      if (isCallEvent(event)) {
        if (event.processId !== undefined) this.periodProcesses.add(event.processId);
        else this.unknownProcess = true;
        if (event.input !== undefined) this.payloads.input++;
        else if (event.inputHash !== undefined) this.payloads.inputHash++;
        if (event.output !== undefined) this.payloads.output++;
        this.fields.calls++;
        if (SIMULATION_FIELDS.every((field) => event[field] === undefined)) this.fields.without++;
      }
    }
    if (event.processId !== undefined && event.seq === 1 && !this.processStarts.has(event.processId)) {
      this.processStarts.set(event.processId, lineNo);
      if (inPeriod) this.startedInPeriod.add(event.processId);
    }
    // Without a session id the process is the session, as over stdio
    const key = event.sessionId !== undefined ? `s:${event.sessionId}` : event.processId !== undefined ? `p:${event.processId}` : "";
    let session = this.sessions.get(key);
    if (!session) this.sessions.set(key, (session = new SessionGrouper(event.sessionId)));
    session.add({ line: lineNo, event }, inPeriod);
  }

  /** A line longer than maxLineLength, which the caller skipped without reading it into memory. */
  pushTooLong(): void {
    this.countMalformed(++this.lineNo);
  }

  private countMalformed(lineNo: number): void {
    this.malformed.count++;
    if (this.malformed.lines.length < this.maxMalformed) this.malformed.lines.push(lineNo);
  }

  /** A change of the policy in force, by hash or dashboard version, at this event. */
  private notePolicy(event: LoggedEvent, line: number): void {
    if (event.policyHash === undefined && event.policyVersion === undefined) return;
    const key = `${event.policyHash ?? ""}\0${event.policyVersion ?? ""}`;
    if (key === this.lastPolicy) return;
    this.lastPolicy = key;
    this.policyChanges++;
    if (this.policies.length < MAX_POLICY_CHANGES + 1) {
      this.policies.push({ line, ts: event.ts, ...(event.policyHash !== undefined ? { policyHash: event.policyHash } : {}), ...(event.policyVersion !== undefined ? { policyVersion: event.policyVersion } : {}) });
    }
  }

  finish(): AuditLogRead {
    return {
      events: this.events,
      inPeriod: this.inPeriod,
      malformed: { count: this.malformed.count, lines: [...this.malformed.lines] },
      chain: this.chain(),
      payloads: { ...this.payloads },
      simulationFields: { ...this.fields },
      policyHashes: [...this.hashes],
      policies: [...this.policies],
      // The first entry is the policy the period starts under, not a change
      policyChanges: Math.max(0, this.policyChanges - 1),
      ...(this.first !== undefined && this.last !== undefined ? { period: { from: this.first, to: this.last } } : {}),
      processes: {
        count: this.periodProcesses.size,
        known: !this.unknownProcess,
        fromStart: !this.unknownProcess && [...this.periodProcesses].every((id) => this.startedInPeriod.has(id)),
      },
      definitionChanges: {
        tools: [...new Set([...this.changedTools, ...this.lockedChanges])].sort(),
        locked: [...this.lockedChanges].sort(),
        complete: !this.unknownProcess && [...this.periodProcesses].every((id) => this.processStarts.has(id)),
      },
      // A session seen only before the period has nothing to report
      sessions: [...this.sessions.values()].map((session) => this.finished(session)).filter((session) => session.calls.length + session.other.length + session.history.length > 0),
    };
  }

  private finished(grouper: SessionGrouper): SessionRecord {
    const record = grouper.finish();
    const [writer] = [...grouper.writers];
    const start = writer !== undefined ? this.processStarts.get(writer) : undefined;
    record.complete = grouper.writers.size === 1 && start !== undefined && start <= grouper.firstLine! && !grouper.startedBefore;
    return record;
  }

  private chain(): AuditChainStatus {
    if (!this.hashed) return { status: "absent" };
    const result = this.verifier.result;
    const lastHash = this.lastHash !== undefined ? { lastHash: this.lastHash } : {};
    if (this.unchained !== undefined && (result.ok || this.unchained < result.line)) return { status: "broken", line: this.unchained, reason: "an event without a hash after chained events (hashes were removed)", ...lastHash };
    if (result.ok) return { status: "intact", events: result.events, lastHash: this.lastHash! };
    return { status: "broken", line: result.line, reason: result.reason, ...lastHash };
  }
}

/**
 * Read a JSONL audit log from a file path or a stream, one line at a time.
 * Lines are split on the bytes as they arrive, so a line longer than
 * maxLineLength is counted and skipped as it streams past, never held in
 * memory: a log that ends in one endless line cannot exhaust it.
 */
export async function readAuditLog(source: string | Readable, options: ReadOptions = {}): Promise<AuditLogRead> {
  const input = typeof source === "string" ? fs.createReadStream(source) : source;
  const reader = new AuditLogReader(options);
  const max = reader.maxLineLength;
  let parts: Buffer[] = [];
  let size = 0;
  let tooLong = false;
  const flush = () => {
    if (tooLong) reader.pushTooLong();
    else {
      const line = Buffer.concat(parts, size).toString("utf8");
      reader.push(line.endsWith("\r") ? line.slice(0, -1) : line);
    }
    parts = [];
    size = 0;
    tooLong = false;
  };
  for await (const chunk of input as AsyncIterable<Buffer | string>) {
    const bytes = typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk;
    let start = 0;
    while (start < bytes.length) {
      const newline = bytes.indexOf(10, start);
      const end = newline === -1 ? bytes.length : newline;
      if (!tooLong) {
        // A line's trailing \r does not count against the limit
        if (size + end - start > max + 1) {
          tooLong = true;
          parts = [];
          size = 0;
        } else if (end > start) {
          parts.push(bytes.subarray(start, end));
          size += end - start;
        }
      }
      if (newline === -1) break;
      flush();
      start = newline + 1;
    }
  }
  if (tooLong || size > 0) flush();
  return reader.finish();
}
