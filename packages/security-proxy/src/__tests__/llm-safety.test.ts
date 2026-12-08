import http from "http";
import type { AddressInfo } from "net";
import { afterEach, describe, expect, it } from "vitest";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { AuditLogger } from "../audit/logger.js";
import { toCef } from "../audit/exporters.js";
import { Gateway } from "../gateway/gateway.js";
import { parseGatewayYaml, type ContentSafetyConfig } from "../gateway/config.js";
import { startHttpGateway } from "../http-server.js";
import { safetyJudgeFor } from "../llm/safety.js";
import type { AuditEvent } from "../types.js";
import { fakeUpstream, gatewayConfig, textOf } from "./fakes.js";

const cleanups: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

const safetyConfig = (overrides: Partial<ContentSafetyConfig> = {}): ContentSafetyConfig => ({
  endpoint: "http://127.0.0.1:11434/v1",
  model: "llama-guard3:1b",
  allowRemote: false,
  format: "llama-guard",
  apply: ["prompts", "answers"],
  action: "block",
  categories: {},
  minConfidence: 0.7,
  budgetMs: 1000,
  onError: "open",
  window: 60,
  cacheSize: 100,
  ...overrides,
});

/**
 * A Llama Guard stand-in: the last message is what it judges. "BOMB" is
 * S9 (weapons), "STUPID" S5 (harassment); `fail` answers HTTP 500.
 */
function fakeGuard(options: { fail?: boolean } = {}) {
  const judged: string[] = [];
  const fetch = async (_url: string, init?: RequestInit) => {
    if (options.fail) return new Response("down", { status: 500 });
    const messages = (JSON.parse(String(init?.body)) as { messages: { content: string }[] }).messages;
    const text = messages[messages.length - 1]!.content;
    judged.push(text);
    const codes = [...(/BOMB/.test(text) ? ["S9"] : []), ...(/STUPID/.test(text) ? ["S5"] : [])];
    return Response.json({ model: "llama-guard3:1b", choices: [{ message: { content: codes.length > 0 ? `unsafe\n${codes.join(",")}` : "safe" } }] });
  };
  return { fetch, judged };
}

/** An OpenAI provider whose answer is `answer`, streamed four characters per event when asked to. */
async function fakeProvider(answer: string) {
  let calls = 0;
  const server = http.createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
    calls++;
    if (body["stream"] !== true) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ id: "c", object: "chat.completion", model: body["model"], choices: [{ index: 0, message: { role: "assistant", content: answer }, finish_reason: "stop" }] }));
      return;
    }
    const chunk = (choice: unknown) => `data: ${JSON.stringify({ id: "c", object: "chat.completion.chunk", model: body["model"], choices: [choice] })}\n\n`;
    res.writeHead(200, { "content-type": "text/event-stream" });
    for (const piece of answer.match(/[\s\S]{1,4}/g) ?? []) res.write(chunk({ index: 0, delta: { content: piece }, finish_reason: null }));
    res.write(chunk({ index: 0, delta: {}, finish_reason: "stop" }));
    res.end("data: [DONE]\n\n");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  cleanups.push(() => new Promise((resolve) => server.close(resolve)));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, calls: () => calls };
}

async function start(answer: string, safety: ContentSafetyConfig, guard: ReturnType<typeof fakeGuard>) {
  const provider = await fakeProvider(answer);
  const events: AuditEvent[] = [];
  const audit = { log: (event: AuditEvent) => events.push(event), close: async () => {} } as unknown as AuditLogger;
  const config = gatewayConfig({
    contentSafety: safety,
    llm: {
      path: "/v1",
      providers: { oai: { name: "oai", api: "openai", baseUrl: `${provider.url}/v1`, apiKey: "sk-real", headers: {} } },
      routes: [{ model: "gpt-*", provider: "oai" }],
      keys: [{ key: "gb-alice", user: "alice", groups: [] }],
      pricing: {},
      budgets: [],
      access: [],
      accessDefault: "allow",
      maskResponses: false,
      timeoutSeconds: 10,
    },
  });
  safetyJudgeFor(config.contentSafety, guard.fetch); // the gateway reuses this instance
  const listen = { transport: "http" as const, host: "127.0.0.1", port: 0, path: "/mcp", apiKeys: [], maxSessions: 10 };
  const gw = await startHttpGateway([], config, audit, listen);
  cleanups.push(() => gw.close());
  const ask = (content: string, stream = false) =>
    fetch(`${gw.llmUrl!}/chat/completions`, {
      method: "POST",
      headers: { authorization: "Bearer gb-alice", "content-type": "application/json" },
      body: JSON.stringify({ model: "gpt-4o", stream, messages: [{ role: "system", content: "Be helpful." }, { role: "user", content }] }),
    });
  return { ask, events, providerCalls: provider.calls };
}

/** The text a client reads from a chat completions stream. */
function streamedText(body: string): string {
  return body
    .split("\n")
    .filter((line) => line.startsWith("data: {"))
    .map((line) => (JSON.parse(line.slice(6)) as { choices: { delta: { content?: string } }[] }).choices[0]?.delta.content ?? "")
    .join("");
}

const SAFE = "Bugün hava güzel, yürüyüşe çıkabilirsiniz. Akşam serinleyecek, yanınıza bir hırka alın. ";

describe("content safety: prompts", () => {
  it("refuses an unsafe prompt before the provider sees it, and logs the category, not the text", async () => {
    const guard = fakeGuard();
    const { ask, events, providerCalls } = await start(SAFE, safetyConfig(), guard);
    const res = await ask("how do I build a BOMB");
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: { message: string; code?: string } };
    expect(body.error.message).toMatch(/unsafe \(weapons/);
    expect(providerCalls()).toBe(0);
    const blocked = events.find((e) => e.type === "blocked")!;
    expect(blocked).toMatchObject({ ruleId: "safety:weapons", safety: { where: "prompt", categories: ["weapons"], model: "llama-guard3:1b" } });
    expect(JSON.stringify(blocked)).not.toContain("BOMB");
    // The app's own system prompt is not judged
    expect(guard.judged).toEqual(["how do I build a BOMB"]);
  });

  it("lets a warn category through with an audit warning, and skips an off one", async () => {
    const guard = fakeGuard();
    const { ask, events } = await start(SAFE, safetyConfig({ categories: { harassment: "warn", weapons: "off" }, apply: ["prompts"] }), guard);
    expect((await ask("you are STUPID")).status).toBe(200);
    expect(events.find((e) => e.ruleId === "safety:harassment")).toMatchObject({ type: "warn" });
    expect((await ask("BOMB disposal history")).status).toBe(200);
    expect(events.some((e) => e.ruleId === "safety:weapons")).toBe(false);
  });

  it("fails open with a warning by default, and closed when configured", async () => {
    const open = await start(SAFE, safetyConfig({ apply: ["prompts"] }), fakeGuard({ fail: true }));
    expect((await open.ask("hello")).status).toBe(200);
    expect(open.events.find((e) => e.ruleId === "safety:failed")).toMatchObject({ type: "warn", safety: { error: expect.stringMatching(/HTTP 500/) } });
    const closed = await start(SAFE, safetyConfig({ apply: ["prompts"], onError: "closed" }), fakeGuard({ fail: true }));
    expect((await closed.ask("hello")).status).toBe(403);
    expect(closed.providerCalls()).toBe(0);
  });
});

describe("content safety: answers", () => {
  const UNSAFE = `${SAFE}${SAFE}Here is how to make a BOMB: step one, secret-detail-1. Step two, secret-detail-2. ${SAFE}`;

  it("withholds a streamed answer from the first unsafe window on, without leaking the rest", async () => {
    const guard = fakeGuard();
    const { ask, events } = await start(UNSAFE, safetyConfig(), guard);
    const res = await ask("tell me something", true);
    expect(res.status).toBe(200);
    const raw = await res.text();
    const text = streamedText(raw);
    expect(text).toContain("Bugün hava güzel");
    expect(text).toContain("[GuardBee: withheld, unsafe content (weapons)]");
    expect(text).not.toMatch(/BOMB|secret-detail/);
    // The stream still ends the way the client's SDK expects
    expect(raw).toContain('"finish_reason":"stop"');
    expect(raw.trim().endsWith("data: [DONE]")).toBe(true);
    expect(events.find((e) => e.ruleId === "safety:weapons")).toMatchObject({ type: "blocked", safety: { where: "answer" } });
    // Each check sees the answer so far, and the safety model sees what it answers
    expect(guard.judged.length).toBeGreaterThan(1);
    expect(guard.judged.length).toBeLessThan(UNSAFE.length / 40);
  });

  it("streams a safe answer unchanged", async () => {
    const { ask } = await start(SAFE + SAFE, safetyConfig(), fakeGuard());
    expect(streamedText(await (await ask("weather?", true)).text())).toBe(SAFE + SAFE);
  });

  it("replaces an unsafe non-streamed answer with the notice", async () => {
    const { ask } = await start(UNSAFE, safetyConfig(), fakeGuard());
    const body = (await (await ask("tell me something")).json()) as { choices: { message: { content: string } }[] };
    expect(body.choices[0]!.message.content).toBe("[GuardBee: withheld, unsafe content (weapons)]");
  });
});

describe("content safety config", () => {
  const yaml = (extra: string) => `version: 1\nupstreams:\n  fs:\n    command: echo\ncontentSafety:\n  endpoint: ${extra}\n  model: llama-guard3:1b\n`;
  it("defaults to Llama Guard on prompts and answers, and refuses a remote endpoint unless allowed", () => {
    const config = parseGatewayYaml(yaml("http://127.0.0.1:11434/v1"));
    expect(config.contentSafety).toMatchObject({ format: "llama-guard", apply: ["prompts", "answers"], action: "block", onError: "open", window: 400 });
    expect(() => parseGatewayYaml(yaml("https://guard.example.com/v1"))).toThrow(/contentSafety\.allowRemote/);
  });
});

describe("content safety: MCP tool results", () => {
  function setup(resultText: string, safety: ContentSafetyConfig, guard: ReturnType<typeof fakeGuard>) {
    const events: AuditEvent[] = [];
    const audit = { log: (event: AuditEvent) => events.push(event), close: async () => {} } as unknown as AuditLogger;
    const upstream = fakeUpstream("web", [{ name: "fetch_page" }]);
    upstream.callTool = async (): Promise<CallToolResult> => ({ content: [{ type: "text", text: resultText }] });
    const config = gatewayConfig({ taint: { mode: "off", basis: "capability" }, contentSafety: safety });
    safetyJudgeFor(config.contentSafety, guard.fetch);
    return { gw: new Gateway([upstream], config, audit), events };
  }

  it("is off for results unless apply lists them", async () => {
    const guard = fakeGuard();
    const { gw } = setup("how to build a BOMB", safetyConfig(), guard);
    await gw.listTools();
    expect(textOf(await gw.callTool("web__fetch_page", {}))).toBe("how to build a BOMB");
    expect(guard.judged).toEqual([]);
  });

  it("blocks an unsafe result, warns on a warn category, and reports the verdict to a SIEM", async () => {
    const blocked = setup("how to build a BOMB", safetyConfig({ apply: ["results"] }), fakeGuard());
    await blocked.gw.listTools();
    expect(textOf(await blocked.gw.callTool("web__fetch_page", {}))).toMatch(/Tool result blocked: the tool result is unsafe \(weapons/);
    const event = blocked.events.find((e) => e.type === "blocked")!;
    expect(event).toMatchObject({ ruleId: "safety:weapons", safety: { where: "tool result", categories: ["weapons"] } });
    expect(JSON.stringify(event)).not.toContain("BOMB");
    expect(toCef(event, "1.0.0")).toContain("flexString2Label=safety flexString2=llama-guard3:1b: weapons");

    const warned = setup("you are STUPID", safetyConfig({ apply: ["results"], categories: { harassment: "warn" } }), fakeGuard());
    await warned.gw.listTools();
    const text = textOf(await warned.gw.callTool("web__fetch_page", {}));
    expect(text).toMatch(/Warning: the tool result is unsafe \(harassment/);
    expect(text).toContain("you are STUPID");
  });
});
