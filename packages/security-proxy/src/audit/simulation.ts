import fs from "fs";
import { createHash, createHmac, randomBytes, randomUUID } from "crypto";
import { policyShape, validatePolicy } from "@guardbee/guard-core";
import { stable } from "../interceptors/definition-drift.js";
import type { GatewayClassifierConfig } from "../gateway/classifier.js";
import type { GatewayConfig, GatewayJudgeConfig } from "../gateway/config.js";
import type { AuditConfig } from "../types.js";

/**
 * What the audit log records so that the policy simulator can decide a past
 * call again: the policy the call was decided under, the caller's groups and
 * the topics found. None goes into the log as it is. The policy is named by a
 * hash, groups and topics by a keyed hash, so a log shipped to a SIEM reveals
 * no group name and no special category of personal data.
 */

/**
 * The settings policyHash() covers: every setting that decides what happens
 * to a tool call, and only those. The policy fields, and of the judge and
 * the classifier what turns their reading into a decision. The simulator
 * reuses what the log recorded only for calls whose policyHash is the
 * baseline's, so a setting that decides calls and is missing here lets it
 * reuse an outcome another setting produced.
 */
export const DECISION_SETTINGS = {
  gateway: ["labels", "topics", "tools", "rules", "quotas", "taint", "approval", "defaults", "interceptors", "judge", "classifier"],
  judge: ["model", "minConfidence", "mayClear", "onError", "scope"],
  classifier: ["warnAt", "blockAt", "onError", "apply"],
} as const;

/**
 * The settings policyHash() leaves out, each because it does not decide a
 * tool call: where servers, models and stores are, how the gateway is
 * reached, what it logs, and what the LLM and A2A gateways do. Settings that
 * only change a reading, such as the judge's latency budget or the
 * classifier's location, are here: the log records the reading, a verdict,
 * a score or an error, and the simulator takes it as recorded.
 */
export const OTHER_SETTINGS = {
  gateway: ["version", "profile", "hooks", "upstreams", "policy", "listen", "namespaced", "policyVersion", "audit", "llm", "a2a", "ner", "pins", "provenance", "state", "contentSafety", "upstreamAuth"],
  judge: ["endpoint", "apiKey", "allowRemote", "budgetMs", "cacheSize"],
  classifier: ["url", "token", "modelDir", "timeoutMs"],
} as const;

type KeysOf<T> = T extends unknown ? keyof T : never;
type Unlisted<T, Group extends keyof typeof DECISION_SETTINGS> = Exclude<KeysOf<T>, (typeof DECISION_SETTINGS)[Group][number] | (typeof OTHER_SETTINGS)[Group][number]>;
type AllUnlisted = Unlisted<GatewayConfig, "gateway"> | Unlisted<GatewayJudgeConfig, "judge"> | Unlisted<GatewayClassifierConfig, "classifier">;
/** Fails to compile, naming the setting, when a gateway, judge or classifier setting is in neither list: decide where it goes. */
const everySettingListed: [AllUnlisted] extends [never] ? true : { unlisted: AllUnlisted } = true;
void everySettingListed;

const POLICY_KEYS = Object.keys(policyShape);
const HASHED_KEYS: readonly string[] = DECISION_SETTINGS.gateway;

/** Environment variable that carries the group salt; wins over the salt file. */
export const GROUP_SALT_ENV = "GUARDBEE_AUDIT_GROUP_SALT";

/** The fields of a judge or classifier setting that decide calls; undefined when it is not set. */
function decisionPart(settings: unknown, fields: readonly string[]): Record<string, unknown> | undefined {
  if (typeof settings !== "object" || settings === null) return undefined;
  const all = settings as Record<string, unknown>;
  return Object.fromEntries(fields.flatMap((field) => (all[field] !== undefined ? [[field, all[field]]] : [])));
}

/**
 * SHA-256 of the canonical form of the settings that decide calls, the
 * DECISION_SETTINGS: the policy fields, validated so that every default is
 * filled in, and the judge's and classifier's thresholds, keys sorted. Key
 * order, everything in OTHER_SETTINGS, and whether a default is written out
 * or left to the schema do not matter: a gateway config built by hand, one
 * read from YAML and the policy file the simulator reads hash the same when
 * they decide the same. A policy the schema refuses is hashed as given.
 * Without a judge or a classifier, the hash is the policy fields' alone.
 */
export function policyHash(settings: object): string {
  const fields = settings as Record<string, unknown>;
  const picked: Record<string, unknown> = {};
  for (const key of POLICY_KEYS) if (fields[key] !== undefined) picked[key] = fields[key];
  const checked = validatePolicy(picked);
  const judge = decisionPart(fields["judge"], DECISION_SETTINGS.judge);
  const classifier = decisionPart(fields["classifier"], DECISION_SETTINGS.classifier);
  const decided = { ...(checked.ok ? checked.policy : picked), ...(judge ? { judge } : {}), ...(classifier ? { classifier } : {}) };
  // Through JSON, so a key set to undefined hashes like a key left out
  const canonical: unknown = JSON.parse(JSON.stringify(decided));
  return createHash("sha256").update(stable(canonical)).digest("hex");
}

/**
 * policyHash() of a live config, recomputed only when one of the settings it
 * covers was replaced, which is what a dashboard policy update does.
 */
export class PolicyFingerprint {
  private seen: unknown[] = [];
  private hash = "";

  constructor(private readonly config: object) {}

  get current(): string {
    const fields = this.config as Record<string, unknown>;
    const now = HASHED_KEYS.map((key) => fields[key]);
    if (!this.hash || now.some((value, index) => value !== this.seen[index])) {
      this.seen = now;
      this.hash = policyHash(this.config);
    }
    return this.hash;
  }
}

/**
 * HMAC-SHA256 of a group name under the salt, as 32 hex characters. The
 * simulator hashes the candidate policy's group names with this and the same
 * salt to find the groups a logged call had.
 */
export function hashGroup(name: string, salt: string): string {
  return createHmac("sha256", salt).update(name).digest("hex").slice(0, 32);
}

/** Hashes of a caller's groups, sorted and without duplicates. */
export function hashGroups(names: readonly string[], salt: string): string[] {
  return [...new Set(names.map((name) => hashGroup(name, salt)))].sort();
}

/**
 * The keyed hash of a topic id: a topic like `health` names a special
 * category of personal data, so the log shows only that some topic of the
 * policy was found, not which one, to anyone without the salt.
 */
export function hashTopic(id: string, salt: string): string {
  return createHmac("sha256", salt).update(`topic\0${id}`).digest("hex").slice(0, 32);
}

/** Keyed hashes of topic ids, sorted and without duplicates. */
export function hashTopics(ids: readonly string[], salt: string): string[] {
  return [...new Set(ids.map((id) => hashTopic(id, salt)))].sort();
}

const saltIds = new Map<string, string>();

/**
 * Names the salt without revealing it: every event written with a salt
 * carries this, so the simulator can tell a log without groups because the
 * caller had none from one written without a salt, or under another salt.
 * Computed once per salt: a process has one or two.
 */
export function saltId(salt: string): string {
  let id = saltIds.get(salt);
  if (id === undefined) saltIds.set(salt, (id = createHmac("sha256", salt).update("guardbee:salt-id").digest("hex").slice(0, 16)));
  return id;
}

/**
 * The event fields written only so that the simulator can decide a logged
 * call again. `audit.simulationFields: false` leaves them all out, for a
 * log that will never be simulated: each event is then about as long and
 * as quick to write as before they existed.
 */
export const SIMULATION_FIELDS = ["policyHash", "policyVersion", "callId", "stage", "action", "groups", "topics", "saltId", "processId", "seq"] as const;

/** Whether an audit config writes the simulation fields: yes unless turned off. */
export const writesSimulationFields = (audit: Pick<AuditConfig, "simulationFields"> | undefined): boolean => audit?.simulationFields !== false;

/** The event without the simulation fields. */
export function withoutSimulationFields<T extends object>(event: T): T {
  const copy = { ...event } as Record<string, unknown>;
  for (const field of SIMULATION_FIELDS) delete copy[field];
  return copy as T;
}

const writers = new WeakMap<object, { id: string; seq: number }>();

/**
 * Stamp the next event of an audit writer: a gateway process writes all its
 * events through one AuditLogger. `processId` is random per writer: a stdio
 * log has no session id, and several processes may append to one file.
 * `seq` counts the writer's events from 1, so a log that holds event 1 of a
 * process holds everything that process wrote since it started.
 */
export function writerStamp(audit: object): { processId: string; seq: number } {
  let writer = writers.get(audit);
  if (!writer) writers.set(audit, (writer = { id: randomUUID(), seq: 0 }));
  return { processId: writer.id, seq: ++writer.seq };
}

const saltFiles = new Map<string, string | undefined>();

/** Where the generated salt lives: next to the audit file, so every process writing that file shares it. */
export function groupSaltPath(auditFile: string): string {
  return `${auditFile}.salt`;
}

const warn = (message: string) => process.stderr.write(`[guardbee-proxy] ${message}\n`);

/** Sleep without an event loop, for the few milliseconds a concurrent writer needs. */
function pause(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * Create the salt file atomically: the salt goes into a private temporary
 * file first, which is then hard-linked to its name. link() fails when the
 * name exists, so a second process never sees a half-written salt, and it
 * never follows a symlink planted at the name.
 */
function createSaltFile(file: string): void {
  const temp = `${file}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
  try {
    fs.writeFileSync(temp, randomBytes(32).toString("hex") + "\n", { flag: "wx", mode: 0o600 });
    fs.linkSync(temp, file);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

/** A salt file's salt, or why it is not used: `problem` completes "the group salt file …". */
export type SaltFileRead = { salt: string } | { problem: string; code?: string };

/**
 * Read a salt file, refusing one that is not a regular file of this user
 * with mode 0600: someone who can write or swap the salt could make the
 * gateway write group hashes they can reverse, and someone who can read it
 * can test guessed group names against a shipped log. It is opened without
 * following a symlink and without blocking, so a FIFO is refused instead of
 * waiting for a writer. The gateway and `guardbee-proxy simulate` both read
 * the salt with it.
 */
export function readSaltFile(file: string): SaltFileRead {
  const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0);
  // A writer that created the file another way may not have written it yet
  for (let attempt = 0; attempt < 5; attempt++) {
    let fd: number;
    try {
      fd = fs.openSync(file, flags);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      return { problem: code === "ENOENT" ? "does not exist" : code === "ELOOP" ? "is a symbolic link" : `cannot be opened: ${code ?? String(err)}`, ...(code ? { code } : {}) };
    }
    try {
      const stat = fs.fstatSync(fd);
      const owner = process.getuid?.();
      if (!stat.isFile()) return { problem: "is not a regular file" };
      if (owner !== undefined && stat.uid !== owner) return { problem: "is not owned by this user" };
      if (process.platform !== "win32" && (stat.mode & 0o077) !== 0) return { problem: `can be read or written by others, mode 0${(stat.mode & 0o777).toString(8)} instead of 0600` };
      const salt = fs.readFileSync(fd, "utf8").trim();
      if (salt) return { salt };
    } finally {
      fs.closeSync(fd);
    }
    pause(20);
  }
  return { problem: "is empty" };
}

/** The salt in `file`, created with random content on first use; undefined, after a warning, when it cannot be used safely. */
function saltFromFile(file: string): string | undefined {
  try {
    createSaltFile(file);
  } catch (err) {
    warn(`${file}: the group salt file cannot be created: ${(err as NodeJS.ErrnoException).code ?? String(err)}; groups and topics are not logged`);
    return undefined;
  }
  const read = readSaltFile(file);
  if ("salt" in read) return read.salt;
  warn(`${file}: the group salt file ${read.problem}; it must be a regular file owned by this user with mode 0600; groups and topics are not logged`);
  return undefined;
}

/**
 * The salt group names and topic ids are hashed with. In order:
 * `GUARDBEE_AUDIT_GROUP_SALT`, then a random salt kept in `<audit file>.salt`,
 * created on first use with mode 0600. With neither, for example the console
 * sink without the variable, or with a salt file this user does not own
 * alone, there is no salt and no groups or topics are logged: an unsalted
 * hash of a group name can be guessed from a list of names. With the audit
 * log off no salt file is created: nothing would be hashed with it.
 */
export function groupSaltFor(audit: Pick<AuditConfig, "enabled" | "sink" | "filePath">, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const fromEnv = env[GROUP_SALT_ENV];
  if (fromEnv) return fromEnv;
  if (!audit.enabled || audit.sink !== "file" || !audit.filePath) return undefined;
  if (!saltFiles.has(audit.filePath)) saltFiles.set(audit.filePath, saltFromFile(groupSaltPath(audit.filePath)));
  return saltFiles.get(audit.filePath);
}
