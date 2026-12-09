import fs from "fs";
import os from "os";
import path from "path";
import { createHash } from "crypto";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadPolicyFile, parsePolicyFile, PolicyFileError } from "../simulate/policy-file.js";
import { parseGatewayYaml } from "../gateway/config.js";

const GATEWAY = `
version: 1
profile: strict
listen:
  transport: http
  host: 0.0.0.0
  port: 8787
  apiKeys: ["\${GB_SIM_AGENT_KEY}"]
upstreams:
  github:
    command: npx
    args: ["-y", "@modelcontextprotocol/server-github"]
    env: { GITHUB_TOKEN: "\${GB_SIM_GITHUB_TOKEN}" }
  mail:
    url: https://mail.internal/mcp
    headers: { authorization: "Bearer \${GB_SIM_MAIL_TOKEN}" }
labels:
  mail__send: [egress]
rules:
  - id: no-rival-mail
    match: { tool: "mail__send", args: { to: "*@rival.example" } }
    action: deny
  - match: { label: egress }
    action: approve
taint: { mode: approve }
audit:
  sink: file
  filePath: ./audit.jsonl
  dashboard: { url: https://dashboard.guardbee.example/api/, apiKeyEnv: GB_SIM_DASHBOARD_KEY }
`;

describe("parsePolicyFile", () => {
  beforeEach(() => {
    for (const name of ["GB_SIM_AGENT_KEY", "GB_SIM_GITHUB_TOKEN", "GB_SIM_MAIL_TOKEN", "GB_SIM_DASHBOARD_KEY"]) delete process.env[name];
  });

  it("reads the policy of a full gateway file without its environment", () => {
    // The gateway itself refuses to start without the secrets
    expect(() => parseGatewayYaml(GATEWAY)).toThrow(/Environment variable/);
    const read = parsePolicyFile(GATEWAY, "guardbee-proxy.yaml");
    expect(read.kind).toBe("gateway");
    expect(read.source).toBe("local");
    expect(read.file).toBe("guardbee-proxy.yaml");
    expect(read.sha256).toBe(createHash("sha256").update(GATEWAY).digest("hex"));
    expect(read.policy.rules).toEqual([
      { id: "no-rival-mail", match: { tool: "mail__send", args: { to: "*@rival.example" } }, action: "deny" },
      { match: { label: "egress" }, action: "approve" },
    ]);
    expect(read.policy.labels).toEqual({ mail__send: ["egress"] });
    // Defaults are filled in as the gateway would
    expect(read.policy.taint).toEqual({ mode: "approve", basis: "capability" });
    expect(read.policy.defaults).toEqual({ action: "allow" });
    expect(read.policy).not.toHaveProperty("upstreams");
    expect(read.policy).not.toHaveProperty("audit");
  });

  it("normalizes a gateway file to what parseGatewayYaml gives the gateway", () => {
    vi.stubEnv("GB_SIM_AGENT_KEY", "k");
    vi.stubEnv("GB_SIM_GITHUB_TOKEN", "t");
    vi.stubEnv("GB_SIM_MAIL_TOKEN", "t");
    vi.stubEnv("GB_SIM_DASHBOARD_KEY", "d");
    try {
      const live = parseGatewayYaml(GATEWAY);
      const { policy } = parsePolicyFile(GATEWAY);
      expect(policy.rules).toEqual(live.rules);
      expect(policy.taint).toEqual(live.taint);
      expect(policy.defaults).toEqual(live.defaults);
      expect(policy.tools).toEqual(live.tools);
      expect(policy.labels).toEqual(live.labels);
      expect(policy.quotas).toEqual(live.quotas);
      expect(policy.approval).toEqual(live.approval);
      expect(policy.interceptors).toEqual(live.interceptors);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("still checks the deployment part of a gateway file", () => {
    const bad = GATEWAY.replace("transport: http", "transport: carrier-pigeon");
    expect(() => parsePolicyFile(bad, "candidate.yaml")).toThrow(PolicyFileError);
    try {
      parsePolicyFile(bad, "candidate.yaml");
    } catch (err) {
      expect((err as PolicyFileError).issues.some((issue) => issue.startsWith("listen"))).toBe(true);
      expect((err as Error).message).toMatch(/^Invalid candidate\.yaml:\n {2}- listen/);
    }
  });

  it("notes a gateway whose live policy comes from the dashboard", () => {
    const synced = `${GATEWAY}\npolicy: { source: dashboard, refreshSeconds: 60 }\n`;
    expect(parsePolicyFile(synced).source).toBe("dashboard");
  });

  it("keeps the judge and classifier thresholds of a gateway file, profile applied, without endpoints or secrets", () => {
    const detectors = `${GATEWAY}
judge: { endpoint: "http://127.0.0.1:11434/v1", model: llama-guard, apiKey: "\${GB_SIM_JUDGE_KEY}", mayClear: true }
classifier: { url: "http://127.0.0.1:8000", tokenEnv: GB_SIM_CLASSIFIER_TOKEN, blockAt: 0.8 }
`;
    const read = parsePolicyFile(detectors);
    expect(read.judge).toEqual({ model: "llama-guard", minConfidence: 0.7, mayClear: true, onError: "closed", scope: "borderline" });
    expect(read.classifier).toEqual({ warnAt: 0.5, blockAt: 0.8, onError: "closed", apply: ["arguments", "results", "resources", "llm"] });
    expect(parsePolicyFile(GATEWAY).judge).toBeUndefined();
  });

  it("reads a file with only the policy fields", () => {
    const read = parsePolicyFile("rules:\n  - match: { tool: 'github__delete_*' }\n    action: deny\ndefaults: { action: warn }\n", "candidate.yaml");
    expect(read.kind).toBe("policy");
    expect(read.policy.rules).toEqual([{ match: { tool: "github__delete_*" }, action: "deny" }]);
    expect(read.policy.defaults.action).toBe("warn");
    expect(read.policy.taint.mode).toBe("strict");
  });

  it("reads policy JSON as the dashboard edits it", () => {
    const json = JSON.stringify({ rules: [{ id: "x", match: { group: "contractors" }, action: "deny" }], taint: { mode: "warn" } });
    const read = parsePolicyFile(json, "policy.json");
    expect(read.kind).toBe("policy");
    expect(read.policy.rules[0]).toEqual({ id: "x", match: { group: "contractors" }, action: "deny" });
    expect(read.policy.taint.mode).toBe("warn");
  });

  it("unwraps the dashboard's policy API answer", () => {
    const answer = JSON.stringify({ data: { version: 7, policy: { defaults: { action: "deny" } } } });
    const read = parsePolicyFile(answer, "policy.json");
    expect(read).toMatchObject({ kind: "dashboard", version: 7 });
    expect(read.policy.defaults.action).toBe("deny");
  });

  it("rejects an invalid policy with every issue", () => {
    const text = "rules:\n  - match: { tool: x, topic: nope }\n    action: explode\n";
    try {
      parsePolicyFile(text, "candidate.yaml");
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(PolicyFileError);
      expect((err as PolicyFileError).issues.some((issue) => issue.startsWith("rules.0.action"))).toBe(true);
    }
  });

  it("rejects a misspelled policy key instead of dropping it", () => {
    expect(() => parsePolicyFile("rule:\n  - match: {}\n    action: deny\n")).toThrow(/rule/);
  });

  it("rejects text that is not a policy object", () => {
    expect(() => parsePolicyFile("")).toThrow(PolicyFileError);
    expect(() => parsePolicyFile("- a\n- b\n")).toThrow(/expected a YAML or JSON object/);
    expect(() => parsePolicyFile("rules: [unclosed\n")).toThrow(PolicyFileError);
  });
});

describe("example configs", () => {
  const dir = fileURLToPath(new URL("../../../../examples/proxy/", import.meta.url));
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".yaml"));

  it.each(files)("%s loads as a policy file with no environment set", (file) => {
    const read = loadPolicyFile(path.join(dir, file));
    expect(read.kind).toBe("gateway");
    expect(Array.isArray(read.policy.rules)).toBe(true);
  });
});

describe("loadPolicyFile", () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "gb-sim-policy-"));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it("reports a missing file as a policy file error", () => {
    expect(() => loadPolicyFile(path.join(dir, "nope.yaml"))).toThrow(PolicyFileError);
    expect(() => loadPolicyFile(path.join(dir, "nope.yaml"))).toThrow(/file not found/);
  });

  it("names the file by its base name", () => {
    fs.writeFileSync(path.join(dir, "candidate.yaml"), "defaults: { action: deny }\n");
    expect(loadPolicyFile(path.join(dir, "candidate.yaml"))).toMatchObject({ file: "candidate.yaml", kind: "policy" });
  });
});
