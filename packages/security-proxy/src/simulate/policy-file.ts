import fs from "fs";
import path from "path";
import { createHash } from "crypto";
import { parse as parseYaml } from "yaml";
import { policyShape, validatePolicy, type GatewayPolicy } from "@guardbee/guard-core";
import { checkGatewayYaml, GATEWAY_YAML_KEYS, gatewayThresholds, type ClassifierThresholds, type JudgeThresholds } from "../gateway/config.js";
import { applyProfile } from "../gateway/profile.js";

/**
 * A candidate or baseline policy for the simulator, read without any of
 * what running it would need: no `${VAR}` is resolved, no secret read, no
 * upstream started. The simulator runs in CI, where none of those exist.
 *
 * Three shapes are accepted:
 * - a full guardbee-proxy.yaml: the whole file is checked against the
 *   gateway schema, then its policy fields are kept;
 * - a file holding only the policy fields, YAML or JSON, as the dashboard
 *   edits them;
 * - the dashboard's policy API answer, `{ data: { version, policy } }`.
 */

export type PolicyFileKind = "gateway" | "policy" | "dashboard";

export interface PolicyFile {
  /** Validated, with every default filled in: what the gateway would run. */
  policy: GatewayPolicy;
  kind: PolicyFileKind;
  /** The name the file is reported by. */
  file: string;
  /** SHA-256 of the file as read, to name the exact policy in a report. */
  sha256: string;
  /**
   * `dashboard` when a gateway file sets policy.source: dashboard. The rules
   * in the file are then only the fallback until the dashboard answers.
   */
  source: "local" | "dashboard";
  /** The dashboard's version number, for an API answer that has one. */
  version?: number;
  /**
   * The judge and classifier thresholds, from a gateway file that configures
   * them. They are not policy fields, so the other shapes never carry them.
   */
  judge?: JudgeThresholds;
  classifier?: ClassifierThresholds;
}

/** A policy file that cannot be read or is not a valid policy; `issues` read `path: message`. */
export class PolicyFileError extends Error {
  constructor(
    readonly file: string,
    readonly issues: string[],
  ) {
    super(`Invalid ${file}:\n${issues.map((issue) => `  - ${issue}`).join("\n")}`);
    this.name = "PolicyFileError";
  }
}

const POLICY_KEYS = new Set(Object.keys(policyShape));
/** Keys only a full gateway file has: upstreams, listen, audit and the like. */
const DEPLOYMENT_KEYS = new Set(GATEWAY_YAML_KEYS.filter((key) => !POLICY_KEYS.has(key)));

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function pickPolicy(raw: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(raw).filter(([key]) => POLICY_KEYS.has(key)));
}

/**
 * Parse a policy file's text. YAML is a superset of JSON, so one parser
 * reads both.
 *
 * @throws PolicyFileError when the text does not parse or the policy is invalid.
 */
export function parsePolicyFile(text: string, file = "policy"): PolicyFile {
  let raw: unknown;
  try {
    raw = parseYaml(text);
  } catch (err) {
    throw new PolicyFileError(file, [`(root): ${err instanceof Error ? err.message.split("\n")[0] : String(err)}`]);
  }
  if (!isObject(raw)) throw new PolicyFileError(file, ["(root): expected a YAML or JSON object with the policy"]);

  const sha256 = createHash("sha256").update(text).digest("hex");
  let kind: PolicyFileKind;
  let document: unknown;
  let version: number | undefined;
  let source: PolicyFile["source"] = "local";
  let thresholds: ReturnType<typeof gatewayThresholds> = {};

  const data = raw["data"];
  if (isObject(data) && "policy" in data && Object.keys(raw).every((key) => key === "data")) {
    kind = "dashboard";
    document = data["policy"];
    if (typeof data["version"] === "number") version = data["version"];
  } else if (Object.keys(raw).some((key) => DEPLOYMENT_KEYS.has(key))) {
    kind = "gateway";
    // The whole file must be one the gateway would start with, but checking it reads no environment
    const issues = checkGatewayYaml(raw);
    if (issues.length > 0) throw new PolicyFileError(file, issues);
    const settings = raw["policy"];
    if (isObject(settings) && settings["source"] === "dashboard") source = "dashboard";
    thresholds = gatewayThresholds(raw);
    // The profile fills only deployment settings today; applied so a policy default it gains later is not missed
    document = pickPolicy(applyProfile(raw) as Record<string, unknown>);
  } else {
    kind = "policy";
    document = raw;
  }

  const checked = validatePolicy(document);
  if (!checked.ok) throw new PolicyFileError(file, checked.issues);
  return { policy: checked.policy, kind, file, sha256, source, ...(version !== undefined ? { version } : {}), ...thresholds };
}

/**
 * Read and parse a policy file from disk.
 *
 * @throws PolicyFileError when the file cannot be read or holds no valid policy.
 */
export function loadPolicyFile(filePath: string): PolicyFile {
  const file = path.basename(filePath);
  let text: string;
  try {
    text = fs.readFileSync(filePath, "utf8");
  } catch (err) {
    const reason = (err as NodeJS.ErrnoException).code === "ENOENT" ? "file not found" : err instanceof Error ? err.message : String(err);
    throw new PolicyFileError(file, [`(file): ${reason}: ${filePath}`]);
  }
  return parsePolicyFile(text, file);
}
