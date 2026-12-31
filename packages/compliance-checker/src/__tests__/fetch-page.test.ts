import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { McpServer } from "@modelcontextprotocol/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALLOW_PRIVATE_ENV, allowPrivateFromEnv, fetchPage } from "../fetch-page.js";
import { registerTools } from "../server.js";

const METADATA = "http://169.254.169.254/latest/meta-data/privacy";
let server: Server;
let base: string;
let requests: string[];

beforeEach(async () => {
  requests = [];
  server = createServer((req, res) => {
    requests.push(req.url!);
    const redirect = (to: string) => res.writeHead(302, { location: to }).end();
    if (req.url === "/to-metadata") return redirect(METADATA);
    if (req.url === "/loop") return redirect("/loop");
    if (req.url === "/moved") return redirect("/home/");
    if (req.url === "/big") return res.end("x".repeat(2_000));
    if (req.url === "/missing") return res.writeHead(404).end();
    if (req.url === "/links-to-metadata") return res.end(`<a href="${METADATA}">Privacy</a>`);
    if (req.url === "/home/") return res.end('<a href="privacy">Privacy</a>');
    if (req.url === "/home/privacy") return res.end("<p>The data controller is SECRET-MARKER Ltd.</p>");
    return res.end("SECRET-MARKER");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  vi.unstubAllEnvs();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

async function analyze(url: string): Promise<string> {
  type Handler = (args: { url: string }) => Promise<{ content: { text: string }[] }>;
  const tools = new Map<string, Handler>();
  registerTools({ registerTool: (name: string, _config: unknown, handler: Handler) => tools.set(name, handler) } as unknown as McpServer);
  return (await tools.get("analyze_privacy_policy")!({ url })).content[0]!.text;
}

describe("fetchPage", () => {
  it("refuses loopback, by address and by name, before any request", async () => {
    await expect(fetchPage(base)).rejects.toMatchObject({ rule: "network:private" });
    await expect(fetchPage(base.replace("127.0.0.1", "localhost"))).rejects.toMatchObject({ rule: "network:private" });
    expect(requests).toEqual([]);
  });

  it.each(["http://10.0.0.1/", "http://192.168.1.1/", "http://[::1]/", "http://[::ffff:127.0.0.1]/", "http://2130706433/", "http://0x7f.1/"])("refuses %s", async (url) => {
    await expect(fetchPage(url)).rejects.toMatchObject({ code: "EGRESS_BLOCKED" });
  });

  it("refuses cloud metadata even when private addresses are allowed", async () => {
    await expect(fetchPage(METADATA, { allowPrivate: true })).rejects.toMatchObject({ rule: "network:metadata" });
  });

  it("checks where a redirect leads", async () => {
    await expect(fetchPage(`${base}/to-metadata`, { allowPrivate: true })).rejects.toMatchObject({ rule: "network:metadata" });
    expect(requests).toEqual(["/to-metadata"]);
  });

  it("refuses other protocols", async () => {
    await expect(fetchPage("file:///etc/passwd")).rejects.toThrow("unsupported protocol");
  });

  it("follows an ordinary redirect and reports the final address", async () => {
    expect(await fetchPage(`${base}/moved`, { allowPrivate: true })).toMatchObject({ ok: true, url: `${base}/home/` });
  });

  it("stops at a redirect loop and at a page over the size limit", async () => {
    await expect(fetchPage(`${base}/loop`, { allowPrivate: true })).rejects.toThrow("redirects");
    await expect(fetchPage(`${base}/big`, { allowPrivate: true, maxBytes: 1_000 })).rejects.toThrow("larger than 1000 bytes");
  });

  it("returns an HTTP error as a status", async () => {
    expect(await fetchPage(`${base}/missing`, { allowPrivate: true })).toMatchObject({ ok: false, status: 404 });
  });
});

describe("analyze_privacy_policy", () => {
  it("does not read a private address, and says how to allow it", async () => {
    vi.stubEnv(ALLOW_PRIVATE_ENV, "");
    const text = await analyze(base);
    expect(text).toContain(`${ALLOW_PRIVATE_ENV}=1`);
    expect(text).not.toContain("SECRET-MARKER");
    expect(requests).toEqual([]);
  });

  it("does not follow a link on the page to a refused address", async () => {
    vi.stubEnv(ALLOW_PRIVATE_ENV, "1");
    const text = await analyze(`${base}/links-to-metadata`);
    expect(text).toContain("could not read it");
    expect(text).toContain("cloud metadata");
  });

  it("still finds and scores the policy linked from a page", async () => {
    vi.stubEnv(ALLOW_PRIVATE_ENV, "1");
    const text = await analyze(`${base}/moved`);
    expect(text).toContain(`auto-detected at: ${base}/home/privacy`);
    expect(requests).toEqual(["/moved", "/home/", "/home/privacy"]);
  });
});

describe("allowPrivateFromEnv", () => {
  it("is off unless turned on", () => {
    expect(allowPrivateFromEnv({})).toBe(false);
    expect(allowPrivateFromEnv({ [ALLOW_PRIVATE_ENV]: "0" })).toBe(false);
    expect(allowPrivateFromEnv({ [ALLOW_PRIVATE_ENV]: "true" })).toBe(true);
  });
});
