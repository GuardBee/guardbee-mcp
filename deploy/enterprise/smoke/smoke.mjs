// End-to-end checks of the reference deployment, run inside the compose network:
//   docker compose --profile test run --rm smoke
// Exits non-zero on the first failed check.
import fs from "node:fs";

const KEYCLOAK = "http://keycloak:8080/realms/guardbee/protocol/openid-connect/token";
const LB = "http://lb:8787/mcp";
const REPLICAS = ["http://gateway-a:8787", "http://gateway-b:8787"];
const SIEM_LOG = "/var/log/siem/events.log";
const PASSWORDS = { alice: "alice-eval-only", bob: "bob-eval-only" };
// A checksum-valid TC Kimlik number (test value) and an e-mail address
const TCKN = "10000000146";

let failed = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `\n      ${detail}`}`);
  if (!ok) failed++;
  return ok;
}

async function token(user) {
  const res = await fetch(KEYCLOAK, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "password", client_id: "guardbee-cli", username: user, password: PASSWORDS[user], scope: "openid" }),
  });
  const body = await res.json();
  if (!body.access_token) throw new Error(`no token for ${user}: ${JSON.stringify(body)}`);
  return body.access_token;
}

/** One JSON-RPC message from a JSON or SSE response. */
async function rpcBody(res) {
  const text = await res.text();
  if (!(res.headers.get("content-type") ?? "").includes("text/event-stream")) return text ? JSON.parse(text) : undefined;
  const data = text.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).filter(Boolean);
  return data.length ? JSON.parse(data.at(-1)) : undefined;
}

/** A 2025-11-25 MCP session through the load balancer. */
async function session(user) {
  const bearer = await token(user);
  let id = 0;
  let sid;
  const send = async (method, params, notification = false) => {
    const res = await fetch(LB, {
      method: "POST",
      headers: {
        authorization: `Bearer ${bearer}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-11-25",
        ...(sid ? { "mcp-session-id": sid } : {}),
      },
      body: JSON.stringify(notification ? { jsonrpc: "2.0", method, params } : { jsonrpc: "2.0", id: ++id, method, params }),
    });
    sid ??= res.headers.get("mcp-session-id") ?? undefined;
    if (notification) return { status: res.status };
    return { status: res.status, body: await rpcBody(res) };
  };
  const init = await send("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "smoke", version: "1" } });
  if (init.status !== 200) throw new Error(`initialize as ${user}: HTTP ${init.status} ${JSON.stringify(init.body)}`);
  await send("notifications/initialized", {}, true);
  const call = (name, args) => send("tools/call", { name, arguments: args });
  return { sid, send, call };
}

const text = (result) => JSON.stringify(result?.body ?? "");
const refused = (r) => Boolean(r.body?.error) || r.body?.result?.isError === true;
/** Refused by the gateway for this reason, not failed for another one. */
const refusedFor = (r, pattern) => refused(r) && pattern.test(text(r));

// 1. No token, no access
{
  const res = await fetch(LB, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: "{}" });
  check("unauthenticated request gets 401 with a WWW-Authenticate challenge", res.status === 401 && (res.headers.get("www-authenticate") ?? "").startsWith("Bearer"), `HTTP ${res.status}`);
}

// 2. OIDC user, tools through the gateway
const alice = await session("alice");
const tools = await alice.send("tools/list", {});
check("OIDC user (alice) lists the upstream's tools, namespaced", tools.status === 200 && text(tools).includes("everything__echo") && !tools.body?.error, text(tools).slice(0, 200));

// 3. Personal data masked before it reaches the client
const echo = await alice.call("everything__echo", { message: `customer ${TCKN} wrote from ali.veli@example.com` });
check("TC Kimlik and e-mail are masked in the tool result", !text(echo).includes(TCKN) && !text(echo).includes("ali.veli@example.com") && !refused(echo), text(echo).slice(0, 300));

// 4. Group policy from the identity provider
const bob = await session("bob");
const bobEnv = await bob.call("everything__get-env", {});
check("group rule: a contractor (bob) is refused everything__get-env by the rule", refusedFor(bobEnv, /contractors-no-env|denied by policy|policy/i) && !/ENOENT|-32603/.test(text(bobEnv)), text(bobEnv).slice(0, 300));
const aliceEnv = await alice.call("everything__get-env", {});
check("group rule: an engineer (alice) may call everything__get-env", !refused(aliceEnv), text(aliceEnv).slice(0, 300));

// 5. Quota shared across replicas through Redis: 5 echo calls per user per hour.
// Fresh sessions: alice's first one read env values, so its taint would (rightly)
// stop echo as a possible exfiltration and hide the quota.
const fresh = [await session("alice"), await session("alice")];
const results = [];
for (let i = 0; i < 5; i++) results.push(await fresh[i % 2].call("everything__echo", { message: `call ${i}` }));
const allowed = results.filter((r) => !refused(r)).length; // plus the masking call above: 5 in all
check("quota: 4 more calls fit (5 per user with the masking call), the 6th is refused for the quota", allowed === 4 && refusedFor(results[4], /quota/i), results.map(text).map((t) => t.slice(0, 120)).join(" | "));
const health = await Promise.all(REPLICAS.map((r) => fetch(`${r}/healthz`).then((res) => res.json())));
check("sessions are spread over both replicas, so the quota held across them", health.every((h) => h.ok && h.sessions > 0), JSON.stringify(health));
const crossed = new Set(results.slice(0, 4).map((_, i) => fresh[i % 2].sid)).size === 2;
check("the quota calls used two sessions", crossed);

// 6. Sticky sessions: a session keeps working through the load balancer
const again = await alice.send("tools/list", {});
check("a session keeps reaching its replica through the load balancer", again.status === 200 && text(again).includes("everything__echo"), `HTTP ${again.status}`);

// 7. Audit events reach the SIEM
let siem = "";
for (let i = 0; i < 20 && !(siem.includes("contractors-no-env") && siem.includes("quota:echo-per-user")); i++) {
  await new Promise((r) => setTimeout(r, 1000));
  siem = fs.existsSync(SIEM_LOG) ? fs.readFileSync(SIEM_LOG, "utf8") : "";
}
const events = siem.split("\n").filter(Boolean);
check("SIEM received the group-rule refusal for bob", events.some((l) => l.includes("contractors-no-env") && l.includes('"bob"')), `${events.length} events`);
check("SIEM received the quota refusal", events.some((l) => l.includes("quota:echo-per-user")), `${events.length} events`);
check("SIEM events carry the hash chain and no tool arguments", events.length > 0 && events.every((l) => l.includes('"hash"')) && !siem.includes(TCKN));

console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
