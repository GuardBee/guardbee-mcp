import crypto from "crypto";
import dgram from "dgram";
import fs from "fs";
import http from "http";
import net from "net";
import os from "os";
import path from "path";
import tls from "tls";
import { execFileSync } from "child_process";
import type { AddressInfo } from "net";
import { jwtVerify } from "jose";
import { afterEach, describe, expect, it } from "vitest";
import { AuditLogger } from "../audit/logger.js";
import { Exporter, SECOPS_SCOPE, toCef, toSyslog } from "../audit/exporters.js";
import { parseGatewayYaml } from "../gateway/config.js";
import type { AuditEvent } from "../types.js";

const cleanups: (() => unknown)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

const event = (over: Partial<AuditEvent> = {}): AuditEvent => ({
  ts: "2026-10-14T12:00:00.000Z",
  type: "blocked",
  tool: "github__create_pull_request",
  upstream: "github",
  user: "alice@acme.com",
  ruleId: "no-egress",
  reason: "Toxic flow: a=b | c\\d\nnext",
  labels: ["egress"],
  piiHits: { tc_kimlik: 1 },
  hash: "abc123",
  ...over,
});

async function httpServer(handler: (body: string, req: http.IncomingMessage, res: http.ServerResponse) => void) {
  const server = http.createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    handler(body, req, res);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  cleanups.push(() => new Promise((r) => server.close(r)));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe("CEF and syslog formatting", () => {
  it("escapes CEF header and extension values", () => {
    const cef = toCef(event(), "1.2.3");
    expect(cef.startsWith("CEF:0|GuardBee|security-proxy|1.2.3|blocked|Toxic flow: a=b \\| c\\\\d next|8|")).toBe(true);
    expect(cef).not.toContain("\n");
    expect(cef).toContain("msg=Toxic flow: a\\=b | c\\\\d\\nnext");
    expect(cef).toContain("suser=alice@acme.com");
    expect(cef).toContain("cs1Label=tool cs1=github__create_pull_request");
    expect(cef).toContain('cs5Label=piiHits cs5={"tc_kimlik":1}');
    expect(cef).toContain(`rt=${Date.parse("2026-10-14T12:00:00.000Z")}`);
  });

  it("wraps it in RFC 5424 with facility and severity", () => {
    const line = toSyslog(event({ type: "warn" }), { type: "syslog", host: "x", port: 514, protocol: "udp", format: "json", facility: 13 }, "1");
    expect(line).toMatch(/^<109>1 2026-10-14T12:00:00.000Z \S+ guardbee-proxy \d+ warn - \{/);
  });
});

describe("HTTP exporters", () => {
  it("Splunk HEC: token header, one JSON object per event", async () => {
    const seen: { auth?: string; body: string }[] = [];
    const url = await httpServer((body, req, res) => {
      seen.push({ auth: req.headers.authorization, body });
      res.writeHead(200).end('{"text":"Success","code":0}');
    });
    const exporter = new Exporter({ type: "splunk", url: `${url}/services/collector/event`, token: "hec-token", index: "security" });
    exporter.push(event());
    exporter.push(event({ type: "warn" }));
    await exporter.close();
    expect(seen[0]!.auth).toBe("Splunk hec-token");
    const lines = seen[0]!.body.split("\n").map((l) => JSON.parse(l) as { time: number; index: string; event: AuditEvent; sourcetype: string });
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ time: Date.parse("2026-10-14T12:00:00.000Z") / 1000, index: "security", sourcetype: "guardbee:audit", event: { type: "blocked" } });
  });

  it("Elasticsearch bulk: create with the event hash as id; 409 is fine, 429 retries, mapping errors drop", async () => {
    const replies = [
      { errors: true, items: [{ create: { status: 409 } }] },
      { errors: true, items: [{ create: { status: 429 } }] },
      { errors: true, items: [{ create: { status: 400, error: { type: "mapper_parsing_exception" } } }] },
    ];
    const seen: string[] = [];
    const url = await httpServer((body, req, res) => {
      seen.push(`${req.url} ${req.headers.authorization} ${body}`);
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(replies[seen.length - 1]));
    });
    const exporter = new Exporter({ type: "elastic", url, index: "guardbee-audit", apiKey: "k" });
    exporter.push(event());
    await exporter.flush();
    expect(seen[0]).toContain('/_bulk ApiKey k {"create":{"_index":"guardbee-audit","_id":"abc123"}}');
    expect(seen[0]).toContain('"@timestamp":"2026-10-14T12:00:00.000Z"');
    expect(exporter.pending).toBe(0);
    exporter.push(event());
    await exporter.flush();
    expect(exporter.pending).toBe(1); // 429: kept for later
    const stderr = process.stderr.write;
    let warned = "";
    process.stderr.write = ((chunk: string) => ((warned += chunk), true)) as typeof process.stderr.write;
    try {
      await exporter.flush();
    } finally {
      process.stderr.write = stderr;
    }
    expect(exporter.pending).toBe(0);
    expect(warned).toContain("mapper_parsing_exception");
    await exporter.close();
  });

  it("keeps events while the SIEM is down and sends them later", async () => {
    let up = false;
    let received = 0;
    const url = await httpServer((body, _req, res) => {
      if (!up) return void res.writeHead(503).end();
      received += body.split("\n").length;
      res.writeHead(200).end("{}");
    });
    const exporter = new Exporter({ type: "splunk", url, token: "t" });
    exporter.push(event());
    await exporter.flush();
    expect(exporter.pending).toBe(1);
    up = true;
    exporter.push(event());
    await exporter.close();
    expect(received).toBe(2);
  });
});

describe("syslog exporter", () => {
  it("TCP with octet-counting framing", async () => {
    let data = "";
    const server = net.createServer((socket) => socket.on("data", (chunk) => (data += chunk)));
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    cleanups.push(() => new Promise((r) => server.close(r)));
    const exporter = new Exporter({ type: "syslog", host: "127.0.0.1", port: (server.address() as AddressInfo).port, protocol: "tcp", format: "cef", framing: "octet" });
    exporter.push(event());
    exporter.push(event({ type: "tool_call", reason: undefined }));
    await exporter.close();
    await new Promise((r) => setTimeout(r, 50));
    const first = /^(\d+) /.exec(data)!;
    const message = data.slice(first[0].length, first[0].length + Number(first[1]));
    expect(message).toMatch(/^<108>1 .* blocked - CEF:0\|GuardBee\|/);
    expect(data.slice(first[0].length + Number(first[1]))).toMatch(/^\d+ <110>1 /);
  });

  it("UDP, one datagram per event", async () => {
    const socket = dgram.createSocket("udp4");
    const messages: string[] = [];
    socket.on("message", (msg) => messages.push(msg.toString()));
    await new Promise<void>((r) => socket.bind(0, "127.0.0.1", r));
    cleanups.push(() => socket.close());
    const exporter = new Exporter({ type: "syslog", host: "127.0.0.1", port: socket.address().port, protocol: "udp", format: "json" });
    exporter.push(event());
    await exporter.close();
    await new Promise((r) => setTimeout(r, 50));
    expect(messages).toHaveLength(1);
    expect(JSON.parse(messages[0]!.replace(/^.*? - /, ""))).toMatchObject({ type: "blocked", ruleId: "no-egress" });
  });

  const openssl = (() => {
    try {
      execFileSync("openssl", ["version"], { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  })();

  it.skipIf(!openssl)("TLS verifies the server against caFile", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gb-tls-"));
    cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost", "-keyout", path.join(dir, "key.pem"), "-out", path.join(dir, "cert.pem")], { stdio: "ignore" });
    let data = "";
    const server = tls.createServer({ key: fs.readFileSync(path.join(dir, "key.pem")), cert: fs.readFileSync(path.join(dir, "cert.pem")) }, (socket) => socket.on("data", (c) => (data += c)));
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    cleanups.push(() => new Promise((r) => server.close(r)));
    const port = (server.address() as AddressInfo).port;

    const trusted = new Exporter({ type: "syslog", host: "localhost", port, protocol: "tls", format: "cef", framing: "newline", caFile: path.join(dir, "cert.pem") });
    trusted.push(event());
    await trusted.close();
    await new Promise((r) => setTimeout(r, 50));
    expect(data).toContain("CEF:0|GuardBee|");
    expect(data.endsWith("\n")).toBe(true);

    // Without the CA the certificate is refused and the event stays queued
    const untrusted = new Exporter({ type: "syslog", host: "localhost", port, protocol: "tls", format: "cef" });
    untrusted.push(event());
    await untrusted.flush();
    expect(untrusted.pending).toBe(1);
  });
});

describe("audit.exporters config", () => {
  it("parses exporters with credentials from the environment and feeds them from the audit log", async () => {
    process.env["TEST_HEC"] = "hec";
    const cfg = parseGatewayYaml(`
version: 1
upstreams: { a: { command: x } }
audit:
  includePayloads: false
  exporters:
    - { type: splunk, url: "https://splunk:8088/services/collector/event", tokenEnv: TEST_HEC }
    - { type: syslog, host: siem.local }
`);
    expect(cfg.audit.exporters).toEqual([
      { type: "splunk", url: "https://splunk:8088/services/collector/event", token: "hec" },
      { type: "syslog", host: "siem.local", port: 514, protocol: "tcp", format: "cef", framing: "octet", facility: 13 },
    ]);
    expect(() => parseGatewayYaml("version: 1\nupstreams: { a: { command: x } }\naudit: { exporters: [{ type: splunk, url: 'https://x', tokenEnv: NOPE_UNSET }] }\n")).toThrow(/NOPE_UNSET/);

    // Exporters get the hashed, payload-free event
    const bodies: string[] = [];
    const url = await httpServer((body, _req, res) => (bodies.push(body), res.writeHead(200).end("{}")));
    const logger = new AuditLogger({ enabled: true, sink: "file", filePath: path.join(os.tmpdir(), `gb-audit-${process.pid}.jsonl`), includePayloads: false, exporters: [{ type: "splunk", url, token: "t" }] });
    logger.log({ ts: new Date().toISOString(), type: "tool_call", tool: "t", input: { secret: "value" } });
    await logger.close();
    const sent = JSON.parse(bodies[0]!) as { event: AuditEvent };
    expect(sent.event.inputHash).toMatch(/^[0-9a-f]{64}$/);
    expect(sent.event.hash).toBeDefined();
    expect(bodies[0]).not.toContain("value");
  });
});

describe("Google SecOps exporter", () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

  async function secops(ingest: (body: string, auth: string | undefined) => number) {
    const tokens: string[] = [];
    const assertions: string[] = [];
    let issued = 0;
    const url = await httpServer((body, req, res) => {
      if (req.url === "/token") {
        assertions.push(new URLSearchParams(body).get("assertion")!);
        tokens.push(`tok-${++issued}`);
        return void res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ access_token: tokens.at(-1), expires_in: 3600 }));
      }
      res.writeHead(ingest(body, req.headers.authorization)).end("{}");
    });
    return { url, tokens, assertions };
  }

  it("signs a JWT with the service account key and sends unstructured entries", async () => {
    const bodies: { auth?: string; body: string }[] = [];
    const { url, assertions } = await secops((body, auth) => (bodies.push({ auth, body }), 200));
    const exporter = new Exporter({
      type: "google-secops",
      customerId: "c-123",
      logType: "GUARDBEE_MCP",
      url: `${url}/v2/unstructuredlogentries:batchCreate`,
      credentials: { client_email: "sa@p.iam.gserviceaccount.com", private_key: pem, private_key_id: "kid1", token_uri: `${url}/token` },
    });
    exporter.push(event());
    exporter.push(event({ type: "warn" }));
    await exporter.close();

    const { payload, protectedHeader } = await jwtVerify(assertions[0]!, publicKey, { issuer: "sa@p.iam.gserviceaccount.com", audience: `${url}/token` });
    expect(protectedHeader).toMatchObject({ alg: "RS256", kid: "kid1" });
    expect(payload["scope"]).toBe(SECOPS_SCOPE);
    expect(bodies[0]!.auth).toBe("Bearer tok-1");
    const sent = JSON.parse(bodies[0]!.body) as { customer_id: string; log_type: string; entries: { log_text: string; ts_epoch_microseconds: number }[] };
    expect(sent.customer_id).toBe("c-123");
    expect(sent.log_type).toBe("GUARDBEE_MCP");
    expect(sent.entries).toHaveLength(2);
    expect(sent.entries[0]!.ts_epoch_microseconds).toBe(Date.parse("2026-10-14T12:00:00.000Z") * 1000);
    expect(JSON.parse(sent.entries[0]!.log_text)).toMatchObject({ source: "guardbee-proxy", type: "blocked", hash: "abc123", user: "alice@acme.com" });
  });

  it("fetches a new token after a 401 and keeps the batch", async () => {
    let calls = 0;
    const { url, tokens } = await secops((_body, auth) => (++calls === 1 ? 401 : auth === "Bearer tok-2" ? 200 : 500));
    const exporter = new Exporter({
      type: "google-secops",
      customerId: "c",
      logType: "GUARDBEE_MCP",
      url: `${url}/ingest`,
      credentials: { client_email: "sa@p.iam.gserviceaccount.com", private_key: pem, token_uri: `${url}/token` },
    });
    exporter.push(event());
    await exporter.flush();
    expect(exporter.pending).toBe(1);
    await exporter.close();
    expect(exporter.pending).toBe(0);
    expect(tokens).toEqual(["tok-1", "tok-2"]);
  });

  it("uses the metadata server without a key, and drops batches the token endpoint will never accept", async () => {
    const seen: string[] = [];
    const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
      const target = String(input);
      seen.push(`${target} ${new Headers(init?.headers).get("metadata-flavor") ?? ""}`);
      if (target.startsWith("http://metadata.google.internal/")) return new Response(JSON.stringify({ access_token: "meta", expires_in: 60 }), { status: 200 });
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    const exporter = new Exporter({ type: "google-secops", customerId: "c", logType: "GUARDBEE_MCP", region: "europe-west12" }, { fetchImpl });
    exporter.push(event());
    await exporter.close();
    expect(seen[0]).toBe(`http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token?scopes=${encodeURIComponent(SECOPS_SCOPE)} Google`);
    expect(seen[1]).toBe("https://europe-west12-malachiteingestion-pa.googleapis.com/v2/unstructuredlogentries:batchCreate ");

    const refused = (async () => new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 })) as typeof fetch;
    const broken = new Exporter({ type: "google-secops", customerId: "c", logType: "GUARDBEE_MCP", credentials: { client_email: "x@y", private_key: pem } }, { fetchImpl: refused });
    const stderr = process.stderr.write;
    let warned = "";
    process.stderr.write = ((chunk: string) => ((warned += chunk), true)) as typeof process.stderr.write;
    try {
      broken.push(event());
      await broken.close();
    } finally {
      process.stderr.write = stderr;
    }
    expect(broken.pending).toBe(0);
    expect(warned).toContain("invalid_grant");
  });

  it("reads the key file from config and checks region/url", () => {
    const file = path.join(os.tmpdir(), `gb-sa-${process.pid}.json`);
    fs.writeFileSync(file, JSON.stringify({ type: "service_account", client_email: "sa@p.iam.gserviceaccount.com", private_key: pem, private_key_id: "kid1" }));
    cleanups.push(() => fs.rmSync(file, { force: true }));
    const cfg = parseGatewayYaml(`
version: 1
upstreams: { a: { command: x } }
audit:
  exporters:
    - { type: google-secops, customerId: c-123, logType: GUARDBEE_MCP, region: europe, credentialsFile: "${file}" }
    - { type: google-secops, customerId: c-123, logType: GUARDBEE_MCP }
`);
    expect(cfg.audit.exporters?.[0]).toMatchObject({ type: "google-secops", customerId: "c-123", region: "europe", credentials: { client_email: "sa@p.iam.gserviceaccount.com", private_key_id: "kid1" } });
    expect(cfg.audit.exporters?.[1]).toEqual({ type: "google-secops", customerId: "c-123", logType: "GUARDBEE_MCP" });
    const base = "version: 1\nupstreams: { a: { command: x } }\naudit: { exporters: [";
    expect(() => parseGatewayYaml(`${base}{ type: google-secops, customerId: c, logType: GUARDBEE_MCP, region: europe, url: "https://x" }] }\n`)).toThrow(/region or url/);
    expect(() => parseGatewayYaml(`${base}{ type: google-secops, customerId: c, logType: guardbee }] }\n`)).toThrow(/log type/);
    fs.writeFileSync(file, JSON.stringify({ type: "authorized_user" }));
    expect(() => parseGatewayYaml(`${base}{ type: google-secops, customerId: c, logType: GUARDBEE_MCP, credentialsFile: "${file}" }] }\n`)).toThrow(/not a service account key/);
  });
});

describe("Microsoft Sentinel exporter", () => {
  const routes = (handlers: Record<string, (url: string, init?: RequestInit) => Response>) => {
    const seen: { url: string; init?: RequestInit }[] = [];
    const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      seen.push({ url, ...(init ? { init } : {}) });
      const key = Object.keys(handlers).find((prefix) => url.startsWith(prefix));
      return key ? handlers[key]!(url, init) : new Response("{}", { status: 404 });
    }) as typeof fetch;
    return { fetchImpl, seen };
  };
  const base = {
    type: "sentinel" as const,
    endpoint: "https://dce-x.westeurope-1.ingest.monitor.azure.com/",
    dcrImmutableId: "dcr-0123abcd",
    stream: "Custom-GuardBeeAudit_CL",
  };

  it("gets a client-credentials token and posts rows with TimeGenerated and the event", async () => {
    let issued = 0;
    const { fetchImpl, seen } = routes({
      "https://login.microsoftonline.com/": () => new Response(JSON.stringify({ access_token: `tok-${++issued}`, expires_in: 3599 }), { status: 200 }),
      "https://dce-x.": () => new Response(null, { status: 204 }),
    });
    const exporter = new Exporter({ ...base, credentials: { tenantId: "t-1", clientId: "app", clientSecret: "s3cret" } }, { fetchImpl });
    exporter.push(event());
    exporter.push(event({ type: "warn" }));
    await exporter.close();

    expect(seen[0]!.url).toBe("https://login.microsoftonline.com/t-1/oauth2/v2.0/token");
    const form = new URLSearchParams(String(seen[0]!.init!.body));
    expect(Object.fromEntries(form)).toEqual({ grant_type: "client_credentials", client_id: "app", client_secret: "s3cret", scope: "https://monitor.azure.com//.default" });
    expect(seen[1]!.url).toBe("https://dce-x.westeurope-1.ingest.monitor.azure.com/dataCollectionRules/dcr-0123abcd/streams/Custom-GuardBeeAudit_CL?api-version=2023-01-01");
    expect(new Headers(seen[1]!.init!.headers).get("authorization")).toBe("Bearer tok-1");
    const rows = JSON.parse(String(seen[1]!.init!.body)) as Record<string, unknown>[];
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ TimeGenerated: "2026-10-14T12:00:00.000Z", EventType: "blocked", Severity: 8, Tool: "github__create_pull_request", UserName: "alice@acme.com", RuleId: "no-egress", EventHash: "abc123", PiiHits: { tc_kimlik: 1 }, Event: { type: "blocked" } });
    expect(rows[1]).toMatchObject({ EventType: "warn", Severity: 5 });
    expect(issued).toBe(1);
  });

  it("uses the managed identity without credentials, refreshes on 401 and drops on 403", async () => {
    let issued = 0;
    let posts = 0;
    const { fetchImpl, seen } = routes({
      "http://169.254.169.254/": () => new Response(JSON.stringify({ access_token: `mi-${++issued}`, expires_in: "3599" }), { status: 200 }),
      "https://dce-x.": (_url, init) => new Response(null, { status: ++posts === 1 ? 401 : new Headers(init?.headers).get("authorization") === "Bearer mi-2" && posts === 2 ? 204 : 403 }),
    });
    const exporter = new Exporter({ ...base, managedIdentityClientId: "uami" }, { fetchImpl });
    exporter.push(event());
    await exporter.flush();
    expect(exporter.pending).toBe(1); // 401: kept, new token next time
    await exporter.flush();
    expect(exporter.pending).toBe(0);
    expect(seen[0]!.url).toBe("http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&resource=https%3A%2F%2Fmonitor.azure.com&client_id=uami");
    expect(new Headers(seen[0]!.init!.headers).get("metadata")).toBe("true");

    const stderr = process.stderr.write;
    let warned = "";
    process.stderr.write = ((chunk: string) => ((warned += chunk), true)) as typeof process.stderr.write;
    try {
      exporter.push(event());
      await exporter.close();
    } finally {
      process.stderr.write = stderr;
    }
    expect(exporter.pending).toBe(0);
    expect(warned).toContain("Monitoring Metrics Publisher");
  });

  it("drops batches when Entra ID refuses the app registration", async () => {
    const { fetchImpl } = routes({
      "https://login.microsoftonline.com/": () => new Response(JSON.stringify({ error: "invalid_client", error_description: "AADSTS7000215: Invalid client secret provided.\r\nTrace ID: x" }), { status: 401 }),
    });
    const exporter = new Exporter({ ...base, credentials: { tenantId: "t", clientId: "c", clientSecret: "wrong" } }, { fetchImpl });
    const stderr = process.stderr.write;
    let warned = "";
    process.stderr.write = ((chunk: string) => ((warned += chunk), true)) as typeof process.stderr.write;
    try {
      exporter.push(event());
      await exporter.close();
    } finally {
      process.stderr.write = stderr;
    }
    expect(exporter.pending).toBe(0);
    expect(warned).toContain("AADSTS7000215");
    expect(warned).not.toContain("Trace ID");
    expect(warned).not.toContain("wrong");
  });

  it("parses the config: secret from the environment, credentials all-or-none", () => {
    process.env["TEST_SENTINEL_SECRET"] = "from-env";
    const head = "version: 1\nupstreams: { a: { command: x } }\naudit: { exporters: [";
    const common = 'type: sentinel, endpoint: "https://dce-x.westeurope-1.ingest.monitor.azure.com", dcrImmutableId: dcr-0123abcd, stream: Custom-GuardBeeAudit_CL';
    const cfg = parseGatewayYaml(`${head}{ ${common}, tenantId: t-1, clientId: app, clientSecretEnv: TEST_SENTINEL_SECRET }] }\n`);
    expect(cfg.audit.exporters?.[0]).toEqual({ ...base, endpoint: "https://dce-x.westeurope-1.ingest.monitor.azure.com", credentials: { tenantId: "t-1", clientId: "app", clientSecret: "from-env" } });
    expect(parseGatewayYaml(`${head}{ ${common} }] }\n`).audit.exporters?.[0]).not.toHaveProperty("credentials");
    expect(() => parseGatewayYaml(`${head}{ ${common}, tenantId: t-1, clientId: app }] }\n`)).toThrow(/go together/);
    expect(() => parseGatewayYaml(`${head}{ ${common}, tenantId: t, clientId: app, clientSecretEnv: TEST_SENTINEL_SECRET, managedIdentityClientId: m }] }\n`)).toThrow(/not both/);
    expect(() => parseGatewayYaml(`${head}{ ${common.replace("Custom-GuardBeeAudit_CL", "GuardBeeAudit_CL")} }] }\n`)).toThrow(/input stream/);
  });
});
