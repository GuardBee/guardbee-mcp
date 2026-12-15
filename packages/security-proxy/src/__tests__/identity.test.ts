import http from "http";
import type { AddressInfo } from "net";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { exportJWK, generateKeyPair, SignJWT, type JWK } from "jose";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import fs from "fs";
import os from "os";
import path from "path";
import { AuditLogger, verifyAuditFiles } from "../audit/logger.js";
import { createAuthenticator, type OidcConfig } from "../auth.js";
import { parseGatewayYaml, type GatewayConfig } from "../gateway/config.js";
import { startHttpGateway } from "../http-server.js";
import type { AuditEvent } from "../types.js";
import { fakeUpstream, gatewayConfig, textOf } from "./fakes.js";

const cleanups: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

type KeyPair = Awaited<ReturnType<typeof generateKeyPair>>;
let signing: KeyPair;
let stranger: KeyPair;
let jwk: JWK;

beforeAll(async () => {
  signing = await generateKeyPair("RS256");
  stranger = await generateKeyPair("RS256");
  jwk = { ...(await exportJWK(signing.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
});

/** A minimal OpenID provider: discovery document and JWKS. */
async function identityProvider(): Promise<{ issuer: string; discoveries: () => number }> {
  let discoveries = 0;
  const server = http.createServer((req, res) => {
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    if (req.url === "/.well-known/openid-configuration") {
      discoveries++;
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ issuer: base, jwks_uri: `${base}/jwks` }));
    } else if (req.url === "/jwks") {
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ keys: [jwk] }));
    } else {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  cleanups.push(() => new Promise((resolve) => server.close(resolve)));
  return { issuer: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, discoveries: () => discoveries };
}

async function token(
  issuer: string,
  claims: Record<string, unknown> = {},
  options: { audience?: string; key?: KeyPair; expiresIn?: string } = {},
): Promise<string> {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setIssuer(issuer)
    .setAudience(options.audience ?? "guardbee-gateway")
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? "5m")
    .sign((options.key ?? signing).privateKey);
}

const oidc = (issuer: string, extra: Partial<OidcConfig> = {}): OidcConfig => ({
  issuer,
  audience: ["guardbee-gateway"],
  userClaim: "sub",
  groupsClaim: "groups",
  ...extra,
});

describe("authenticator", () => {
  it("lets anyone in when there are no keys and no OIDC (loopback only)", async () => {
    expect(await createAuthenticator([])(undefined)).toEqual({ via: "apiKey", groups: [] });
  });

  it("checks API keys", async () => {
    const auth = createAuthenticator(["k-one", "k-two"]);
    expect(await auth("Bearer k-two")).toEqual({ via: "apiKey", groups: [] });
    expect(await auth("Bearer nope")).toBeNull();
    expect(await auth(undefined)).toBeNull();
  });

  it("accepts a valid token found through discovery, with user and groups", async () => {
    const idp = await identityProvider();
    const auth = createAuthenticator([], oidc(idp.issuer));
    const jwt = await token(idp.issuer, { sub: "ayse", groups: ["finance", "admins"] });
    const identity = await auth(`Bearer ${jwt}`);
    // The token itself is kept (in memory) for upstream token exchange
    expect(identity).toEqual({ via: "oidc", user: "ayse", groups: ["finance", "admins"], token: jwt });
    await auth(`Bearer ${await token(idp.issuer, { sub: "mehmet" })}`);
    expect(idp.discoveries()).toBe(1);
  });

  it("reads other claims and space-separated groups", async () => {
    const idp = await identityProvider();
    const auth = createAuthenticator([], oidc(idp.issuer, { userClaim: "email", groupsClaim: "roles" }));
    const identity = await auth(`Bearer ${await token(idp.issuer, { sub: "x", email: "ayse@acme.test", roles: "read write" })}`);
    expect(identity).toMatchObject({ via: "oidc", user: "ayse@acme.test", groups: ["read", "write"] });
  });

  it("refuses a wrong audience, a wrong issuer, an expired token, a foreign key, and no user claim", async () => {
    const idp = await identityProvider();
    const auth = createAuthenticator([], oidc(idp.issuer));
    const refused = [
      await token(idp.issuer, { sub: "a" }, { audience: "some-other-api" }),
      await token("https://evil.test", { sub: "a" }),
      await token(idp.issuer, { sub: "a" }, { expiresIn: "-1m" }),
      await token(idp.issuer, { sub: "a" }, { key: stranger }),
      await token(idp.issuer, { email: "no-sub@acme.test" }),
      // alg "none": an unsigned token
      `${Buffer.from('{"alg":"none"}').toString("base64url")}.${Buffer.from(JSON.stringify({ iss: idp.issuer, aud: "guardbee-gateway", sub: "a" })).toString("base64url")}.`,
    ];
    for (const t of refused) expect(await auth(`Bearer ${t}`)).toBeNull();
  });

  it("with a tenant claim, accepts only that tenant's tokens and reports the others", async () => {
    const idp = await identityProvider();
    const mismatches: unknown[] = [];
    const auth = createAuthenticator([], oidc(idp.issuer, { tenant: { claim: "tid", value: "acme" } }), { onTenantMismatch: (m) => mismatches.push(m) });
    expect(await auth(`Bearer ${await token(idp.issuer, { sub: "ayse", tid: "acme" })}`)).toMatchObject({ via: "oidc", user: "ayse" });
    expect(await auth(`Bearer ${await token(idp.issuer, { sub: "mallory", tid: "globex" })}`)).toBeNull();
    expect(await auth(`Bearer ${await token(idp.issuer, { sub: "nobody" })}`)).toBeNull();
    expect(await auth(`Bearer ${await token(idp.issuer, { sub: "eve", tid: ["acme"] })}`)).toBeNull();
    // A token that fails its signature check is not a tenant mismatch: nothing about it is trusted
    expect(await auth(`Bearer ${await token(idp.issuer, { sub: "x", tid: "globex" }, { key: stranger })}`)).toBeNull();
    expect(mismatches).toEqual([{ user: "mallory", claimed: "globex" }, { user: "nobody" }, { user: "eve" }]);
  });

  it("accepts an API key next to OIDC", async () => {
    const idp = await identityProvider();
    const auth = createAuthenticator(["ops-key"], oidc(idp.issuer));
    expect(await auth("Bearer ops-key")).toEqual({ via: "apiKey", groups: [] });
  });
});

describe("HTTP gateway with OIDC", () => {
  async function gateway(overrides: Partial<GatewayConfig> = {}, oidcExtra: Partial<OidcConfig> = {}) {
    const idp = await identityProvider();
    const crm = fakeUpstream("crm", [{ name: "export_all", returns: "exported" }, { name: "search", returns: "3 results" }]);
    const logger = new AuditLogger({ enabled: false, sink: "console" });
    const events: AuditEvent[] = [];
    vi.spyOn(logger, "log").mockImplementation((event) => void events.push(event));
    const listen = { transport: "http" as const, host: "127.0.0.1", port: 0, path: "/mcp", apiKeys: [], oidc: oidc(idp.issuer, oidcExtra), maxSessions: 10 };
    const gw = await startHttpGateway([crm], gatewayConfig(overrides), logger, listen);
    cleanups.push(() => gw.close());
    return { gw, idp, crm, events };
  }

  async function connect(url: string, bearer: string): Promise<Client> {
    const transport = new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { authorization: `Bearer ${bearer}` } } });
    const client = new Client({ name: "agent", version: "0.0.0" }, { capabilities: {} });
    await client.connect(transport);
    cleanups.push(() => client.close());
    return client;
  }

  it("answers 401 with the protected resource metadata, and serves that metadata", async () => {
    const { gw, idp } = await gateway();
    const res = await fetch(gw.url, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    expect(res.status).toBe(401);
    const origin = new URL(gw.url).origin;
    expect(res.headers.get("www-authenticate")).toBe(`Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"`);

    const metadata = await (await fetch(`${origin}/.well-known/oauth-protected-resource/mcp`)).json();
    expect(metadata).toEqual({ resource: gw.url, authorization_servers: [idp.issuer], bearer_methods_supported: ["header"] });
  });

  it("tags audit events with the user and matches rules on user and group", async () => {
    const { gw, idp, crm, events } = await gateway({
      rules: [
        { id: "finance-exports", match: { tool: "crm__export_all", group: "finance" }, action: "allow" },
        { id: "no-exports", match: { tool: "crm__export_all" }, action: "deny" },
        { id: "no-contractors", match: { user: "*@contractor.test" }, action: "deny" },
      ],
    });
    const ayse = await connect(gw.url, await token(idp.issuer, { sub: "ayse@acme.test", groups: ["finance"] }));
    const ali = await connect(gw.url, await token(idp.issuer, { sub: "ali@acme.test", groups: ["sales"] }));
    const temp = await connect(gw.url, await token(idp.issuer, { sub: "x@contractor.test" }));

    expect(textOf((await ayse.callTool({ name: "crm__export_all", arguments: {} })) as never)).toBe("exported");
    expect(((await ali.callTool({ name: "crm__export_all", arguments: {} })) as { isError?: boolean }).isError).toBe(true);
    expect(((await temp.callTool({ name: "crm__search", arguments: {} })) as { isError?: boolean }).isError).toBe(true);
    expect(crm.calls.map((c) => c.tool)).toEqual(["export_all"]);

    expect(events).toContainEqual(expect.objectContaining({ type: "tool_call", user: "ayse@acme.test", ruleId: "finance-exports" }));
    expect(events).toContainEqual(expect.objectContaining({ type: "blocked", user: "ali@acme.test", ruleId: "no-exports" }));
  });

  it("refuses a token the same provider issued for another tenant, and logs the attempt", async () => {
    const { gw, idp, events } = await gateway({}, { tenant: { claim: "tid", value: "acme" } });
    const ayse = await connect(gw.url, await token(idp.issuer, { sub: "ayse", tid: "acme" }));
    expect((await ayse.listTools()).tools.length).toBeGreaterThan(0);

    const post = async (bearer: string) =>
      fetch(gw.url, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${bearer}` },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "x", version: "0" } } }),
      });
    expect((await post(await token(idp.issuer, { sub: "mallory", tid: "globex" }))).status).toBe(401);
    expect((await post(await token(idp.issuer, { sub: "nobody" }))).status).toBe(401);
    expect(events).toContainEqual(expect.objectContaining({ type: "blocked", ruleId: "auth:tenant_mismatch", user: "mallory", reason: 'token for tenant "globex"' }));
    expect(events).toContainEqual(expect.objectContaining({ ruleId: "auth:tenant_mismatch", user: "nobody", reason: "token has no tid claim" }));
  });

  it("does not let another user's token continue a session", async () => {
    const { gw, idp } = await gateway();
    const transport = new StreamableHTTPClientTransport(new URL(gw.url), {
      requestInit: { headers: { authorization: `Bearer ${await token(idp.issuer, { sub: "ayse" })}` } },
    });
    const client = new Client({ name: "agent", version: "0.0.0" }, { capabilities: {} });
    await client.connect(transport);
    cleanups.push(() => client.close());

    const res = await fetch(gw.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-session-id": transport.sessionId!,
        authorization: `Bearer ${await token(idp.issuer, { sub: "mallory" })}`,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/list" }),
    });
    expect(res.status).toBe(403);
  });
});

describe("listen.oidc config", () => {
  const base = "version: 1\nupstreams:\n  crm:\n    command: node\n";

  it("parses with defaults and lets a non-loopback listener rely on OIDC", () => {
    const config = parseGatewayYaml(
      `${base}listen:\n  transport: http\n  host: 0.0.0.0\n  oidc:\n    issuer: https://login.acme.test\n    audience: guardbee-gateway\n`,
    );
    expect(config.listen).toMatchObject({
      oidc: { issuer: "https://login.acme.test", audience: ["guardbee-gateway"], userClaim: "sub", groupsClaim: "groups" },
    });
  });

  it("requires an audience", () => {
    expect(() => parseGatewayYaml(`${base}listen:\n  transport: http\n  oidc:\n    issuer: https://login.acme.test\n`)).toThrow(/audience/);
  });

  it("parses user and group in rules", () => {
    const config = parseGatewayYaml(`${base}rules:\n  - match: { group: finance, user: "*@acme.test" }\n    action: allow\n`);
    expect(config.rules[0]?.match).toEqual({ group: "finance", user: "*@acme.test" });
  });
});

describe("tenant", () => {
  const base = "version: 1\nupstreams:\n  crm:\n    command: node\n";
  const http = "listen:\n  transport: http\n  oidc:\n    issuer: https://login.acme.test\n    audience: guardbee-gateway\n";
  const redis = "state:\n  backend: redis\n  url: redis://127.0.0.1:6379\n";

  it("binds tokens to the tenant and keeps Redis keys, pins and upstream tokens apart", () => {
    const previous = process.env["GB_TEST_KEY"];
    process.env["GB_TEST_KEY"] = Buffer.alloc(32, 7).toString("base64");
    try {
      const config = parseGatewayYaml(
        `${base}tenant:\n  id: acme\n  claim: tid\n  value: 9188040d-6c67-4c5b-b112-36a304b66dad\n${http}${redis}upstreamAuth:\n  publicUrl: https://gw.acme.test\n  encryptionKeyEnv: GB_TEST_KEY\n`,
      );
      expect(config.listen).toMatchObject({ oidc: { tenant: { claim: "tid", value: "9188040d-6c67-4c5b-b112-36a304b66dad" } } });
      expect(config.state?.keyPrefix).toBe("guardbee:tenant:acme");
      expect(config.audit.tenant).toBe("acme");
      expect(config.pins?.file).toBe(path.join(os.homedir(), ".guardbee", "pins.acme.json"));
      expect(config.upstreamAuth?.tokenFile).toBe(path.join(os.homedir(), ".guardbee", "upstream-tokens.acme.enc"));
      expect(config.tenant).toEqual({ id: "acme", claim: "tid", value: "9188040d-6c67-4c5b-b112-36a304b66dad" });
    } finally {
      if (previous === undefined) delete process.env["GB_TEST_KEY"];
      else process.env["GB_TEST_KEY"] = previous;
    }
  });

  it("keeps files that are set, defaults value to id, and changes nothing without a tenant", () => {
    const set = parseGatewayYaml(`${base}tenant:\n  id: acme\n  claim: org_id\n${http}pins:\n  file: /data/pins.json\n`);
    expect(set.pins?.file).toBe("/data/pins.json");
    expect(set.listen).toMatchObject({ oidc: { tenant: { claim: "org_id", value: "acme" } } });
    // id alone: audit tag and separate keys, tokens checked by issuer and audience only
    const tagOnly = parseGatewayYaml(`${base}tenant:\n  id: acme\n${http}`);
    expect(tagOnly.listen).not.toHaveProperty("oidc.tenant");
    const none = parseGatewayYaml(`${base}${http}${redis}`);
    expect(none.state?.keyPrefix).toBe("guardbee");
    expect(none.audit.tenant).toBeUndefined();
    expect(none.pins).toBeUndefined();
    expect(none.tenant).toBeUndefined();
  });

  it("refuses a claim without OIDC, a value without a claim, and an id that is not a key segment", () => {
    expect(() => parseGatewayYaml(`${base}tenant:\n  id: acme\n  claim: tid\n`)).toThrow(/tenant.claim: tenant.claim checks OIDC tokens: set listen.oidc/);
    expect(() => parseGatewayYaml(`${base}tenant:\n  id: acme\n  value: x\n${http}`)).toThrow(/tenant.value: value needs claim/);
    expect(() => parseGatewayYaml(`${base}tenant:\n  id: "acme:prod"\n`)).toThrow(/tenant.id/);
    expect(() => parseGatewayYaml(`${base}tenant:\n  id: acme\n  other: 1\n`)).toThrow(/tenant/);
  });

  it("writes the tenant into every audit event, inside the hash chain", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gb-tenant-"));
    try {
      const filePath = path.join(dir, "audit.jsonl");
      const logger = new AuditLogger({ enabled: true, sink: "file", filePath, tenant: "acme" });
      logger.log({ ts: "2026-12-15T10:00:00.000Z", type: "tool_call", tool: "crm__search" });
      logger.log({ ts: "2026-12-15T10:00:01.000Z", type: "blocked", tool: "crm__export_all", ruleId: "no-exports" });
      await logger.close();
      const text = fs.readFileSync(filePath, "utf8");
      const events = text.trim().split("\n").map((line) => JSON.parse(line) as AuditEvent);
      expect(events.map((e) => e.tenant)).toEqual(["acme", "acme"]);
      expect(verifyAuditFiles([{ name: "audit.jsonl", text }])).toMatchObject({ ok: true, events: 2 });
      // Changing the tenant of a recorded event breaks the chain
      const forged = text.replace('"tenant":"acme"', '"tenant":"globex"');
      expect(verifyAuditFiles([{ name: "audit.jsonl", text: forged }])).toMatchObject({ ok: false, line: 1 });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
