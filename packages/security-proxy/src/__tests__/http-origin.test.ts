import http from "http";
import { afterEach, describe, expect, it } from "vitest";
import { AuditLogger } from "../audit/logger.js";
import { startHttpGateway, type HttpGateway } from "../http-server.js";
import { gatewayConfig } from "./fakes.js";

const open: HttpGateway[] = [];
afterEach(async () => {
  for (const gw of open.splice(0)) await gw.close();
});

async function gateway(listen: { apiKeys?: string[]; allowedHosts?: string[] } = {}): Promise<number> {
  const gw = await startHttpGateway([], gatewayConfig({}), new AuditLogger({ enabled: false, sink: "console" }), {
    transport: "http",
    host: "127.0.0.1",
    port: 0,
    path: "/mcp",
    apiKeys: [],
    maxSessions: 10,
    ...listen,
  });
  open.push(gw);
  return Number(new URL(gw.url).port);
}

const INITIALIZE = JSON.stringify({
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "x", version: "0" } },
});

/** fetch() does not let a test set Host; a browser after DNS rebinding sends the page's own. */
function send(port: number, headers: Record<string, string>, path = "/mcp", method = "POST"): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, path, method, headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers } },
      (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      },
    );
    req.on("error", reject);
    req.end(method === "POST" ? INITIALIZE : undefined);
  });
}

describe("a loopback listener without a key", () => {
  it.each([
    [{}],
    [{ host: "localhost:8787" }],
    [{ host: "LOCALHOST" }],
    [{ host: "[::1]:8787" }],
    [{ origin: "http://localhost:5173" }],
  ])("serves a local client %j", async (headers) => {
    expect(await send(await gateway(), headers)).toBe(200);
  });

  it.each([
    [{ host: "evil.example" }],
    [{ host: "evil.example", origin: "http://evil.example" }],
    [{ origin: "https://evil.example" }],
    [{ origin: "null" }],
    [{ host: "localhost.evil.example" }],
    [{ host: "localhost@evil.example" }],
  ])("refuses a web page %j", async (headers) => {
    expect(await send(await gateway(), headers)).toBe(403);
  });

  it("serves a name from listen.allowedHosts", async () => {
    const port = await gateway({ allowedHosts: ["host.docker.internal"] });
    expect(await send(port, { host: "host.docker.internal:8787" })).toBe(200);
    expect(await send(port, { host: "evil.example" })).toBe(403);
  });

  it("still answers health checks under any name", async () => {
    expect(await send(await gateway(), { host: "probe.internal" }, "/healthz", "GET")).toBe(200);
  });
});

it("a listener with a key leaves it to the key", async () => {
  const port = await gateway({ apiKeys: ["k"] });
  expect(await send(port, { host: "gw.example", origin: "https://app.example", authorization: "Bearer k" })).toBe(200);
  expect(await send(port, { host: "gw.example" })).toBe(401);
});
