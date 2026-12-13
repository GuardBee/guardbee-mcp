import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuditLogger } from "../audit/logger.js";
import { HookEngine } from "../hooks/engine.js";
import type { AuditEvent } from "../types.js";
import { gatewayConfig } from "./fakes.js";

// Records every value the credential and PII detector is run over
const scanned = vi.hoisted(() => ({ values: [] as unknown[] }));
vi.mock("@guardbee/guard-core", async (importOriginal) => {
  const real = await importOriginal<typeof import("@guardbee/guard-core")>();
  return {
    ...real,
    maskPiiInValue: (...args: Parameters<typeof real.maskPiiInValue>) => (scanned.values.push(args[0]), real.maskPiiInValue(...args)),
  };
});

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "gb-hook-credentials-"));
  scanned.values = [];
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const audit = { log: (_event: AuditEvent) => {}, close: async () => {} } as unknown as AuditLogger;
const input = { content: "a large file the agent writes" };

describe("guardbee-hook credential check", () => {
  for (const simulationFields of [false, true]) {
    it(`reads the input only for a call that can send data out, with audit.simulationFields ${simulationFields}`, () => {
      const config = gatewayConfig({ audit: { enabled: true, sink: "console", simulationFields } });
      const engine = new HookEngine(config, audit, path.join(dir, String(simulationFields)));
      expect(engine.before({ agent: "claude-code", session: "h1", tool: "Write", input, labels: [] }).action).toBe("allow");
      expect(scanned.values).not.toContain(input);
      expect(engine.before({ agent: "claude-code", session: "h1", tool: "WebFetch", input, labels: ["egress"] }).action).toBe("allow");
      expect(scanned.values).toContain(input);
    });
  }

  it("does not read it with the egress check off", () => {
    const config = gatewayConfig({ interceptors: { egressSecrets: { enabled: false } } });
    const engine = new HookEngine(config, audit, path.join(dir, "off"));
    engine.before({ agent: "claude-code", session: "h1", tool: "WebFetch", input, labels: ["egress"] });
    expect(scanned.values).not.toContain(input);
  });
});
