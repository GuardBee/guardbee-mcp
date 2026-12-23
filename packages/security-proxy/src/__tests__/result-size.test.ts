import { describe, expect, it, vi } from "vitest";
import { AuditLogger } from "../audit/logger.js";
import { Gateway } from "../gateway/gateway.js";
import { parseGatewayYaml } from "../gateway/config.js";
import { truncateResult } from "../gateway/result-size.js";
import type { AuditEvent } from "../types.js";
import { fakeUpstream, gatewayConfig, textOf } from "./fakes.js";

const long = "x".repeat(5000);

function setup(action: "truncate" | "block" | "warn", enabled = true) {
  const logs = fakeUpstream("logs", [
    { name: "read", returns: long },
    { name: "short", returns: "ok" },
    { name: "rows", returns: "see data", structured: { rows: long } },
    { name: "mail", returns: `${"x".repeat(990)} ayse.yilmaz@example.com.tr ${long}` },
  ]);
  const logger = new AuditLogger({ enabled: false, sink: "console" });
  const events: AuditEvent[] = [];
  vi.spyOn(logger, "log").mockImplementation((event) => void events.push(event));
  const gw = new Gateway([logs], gatewayConfig({ interceptors: { resultSize: { enabled, action, maxChars: 1000 } } }), logger);
  return { gw, size: () => events.filter((e) => e.ruleId === "result:size") };
}

describe("interceptors.resultSize", () => {
  it("cuts the text and says so", async () => {
    const { gw, size } = setup("truncate");
    const result = await gw.callTool("logs__read", {});
    expect(result.isError).toBeFalsy();
    expect(result.content[0]).toEqual({ type: "text", text: "x".repeat(1000) });
    expect(result.content[1]).toMatchObject({ text: expect.stringContaining("4000 more were left out") });
    expect(size()).toEqual([expect.objectContaining({ type: "warn" })]);
  });

  it("leaves short results alone, and every result when off", async () => {
    const { gw, size } = setup("truncate");
    expect(textOf(await gw.callTool("logs__short", {}))).toBe("ok");
    expect(size()).toEqual([]);
    expect(textOf(await setup("truncate", false).gw.callTool("logs__read", {}))).toBe(long);
  });

  it("withholds structured data over the limit instead of breaking its shape", async () => {
    const { gw, size } = setup("truncate");
    const result = await gw.callTool("logs__rows", {});
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result)).not.toContain("xxxx");
    expect(size()).toEqual([expect.objectContaining({ type: "blocked" })]);
  });

  it("masks before it cuts", async () => {
    const text = textOf(await setup("truncate").gw.callTool("logs__mail", {}));
    expect(text).not.toContain("ayse");
  });

  it("can block or only log", async () => {
    expect((await setup("block").gw.callTool("logs__read", {})).isError).toBe(true);
    const warn = setup("warn");
    expect(textOf(await warn.gw.callTool("logs__read", {}))).toBe(long);
    expect(warn.size()).toHaveLength(1);
  });

  it("counts all text items together, keeps images, and does not split an emoji", () => {
    const image = { type: "image" as const, data: "AAAA", mimeType: "image/png" };
    const cut = truncateResult({ content: [{ type: "text", text: "abc" }, image, { type: "resource", resource: { uri: "f:///a", text: "d😀e" } }] }, 5);
    expect(cut.content.slice(0, 3)).toEqual([{ type: "text", text: "abc" }, image, { type: "resource", resource: { uri: "f:///a", text: "d" } }]);
    expect(cut.content).toHaveLength(4);
  });

  it("is read from guardbee-proxy.yaml and truncates unless told otherwise", () => {
    const yaml = (body: string) => `version: 1\nupstreams:\n  a: { command: node }\ninterceptors:\n  resultSize: ${body}\n`;
    expect(parseGatewayYaml(yaml("{ enabled: true }")).interceptors.resultSize).toEqual({ enabled: true, action: "truncate" });
    expect(() => parseGatewayYaml(yaml("{ enabled: true, maxChars: 10 }"))).toThrow();
  });
});
