// The policy simulator end to end: a real gateway writes an audit log while
// four agent sessions use the demo CRM, then two candidate policies are
// replayed over that log.
//   pnpm build            # once, at the root of the repository
//   node examples/policy-simulation/run.mjs
// GUARDBEE_PROXY=<path to cli.js> runs another build of the proxy.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const proxy = process.env.GUARDBEE_PROXY ?? join(here, "..", "..", "packages", "security-proxy", "dist", "cli.js");
if (!existsSync(proxy)) {
  console.error(`No proxy build at ${proxy}: run pnpm build at the root of the repository, or set GUARDBEE_PROXY.`);
  process.exit(2);
}
const URL_ = "http://127.0.0.1:18787/mcp";
const bold = (s) => (process.stdout.isTTY ? `\x1b[1m${s}\x1b[0m` : s);

// A fresh log each run. The gateway keeps the group salt in its state directory; here that is ./state, so the demo leaves nothing in your home directory
const env = { ...process.env, XDG_STATE_HOME: join(here, "state") };
for (const file of ["audit.jsonl", "state", "simulation.md"]) rmSync(join(here, file), { recursive: true, force: true });

console.log(bold("1. The gateway runs guardbee-proxy.yaml and writes audit.jsonl"));
const gateway = spawn(process.execPath, [proxy, "--config", "guardbee-proxy.yaml"], { cwd: here, env, stdio: ["ignore", "ignore", "pipe"] });
let gatewayErr = "";
gateway.stderr.on("data", (chunk) => (gatewayErr += chunk));

/** One MCP session over Streamable HTTP, protocol 2025-11-25, no SDK. */
async function session() {
  let sessionId;
  let next = 1;
  const post = async (message) => {
    const headers = { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-11-25" };
    if (sessionId) headers["mcp-session-id"] = sessionId;
    const res = await fetch(URL_, { method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", ...message }) });
    sessionId ??= res.headers.get("mcp-session-id") ?? undefined;
    if (message.id === undefined) return undefined;
    const text = await res.text();
    // The answer comes as JSON or as server-sent events; take the one for this request
    const bodies = res.headers.get("content-type")?.includes("text/event-stream")
      ? text.split("\n").filter((line) => line.startsWith("data:")).map((line) => JSON.parse(line.slice(5)))
      : [JSON.parse(text)];
    return bodies.find((body) => body.id === message.id);
  };
  const request = (method, params) => post({ id: next++, method, params });
  await request("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "demo-agent", version: "1.0.0" } });
  await post({ method: "notifications/initialized" });
  await request("tools/list", {});
  return {
    async call(name, args) {
      const answer = await request("tools/call", { name, arguments: args });
      const text = answer.error ? `refused: ${answer.error.message}` : answer.result.content.map((item) => item.text).join(" ");
      console.log(`   ${name}(${JSON.stringify(args)}) → ${text.split("\n")[0].slice(0, 90)}`);
    },
    close: () => fetch(URL_, { method: "DELETE", headers: { "mcp-session-id": sessionId } }),
  };
}

try {
  for (let tries = 0; ; tries++) {
    try {
      await fetch(URL_, { method: "GET" });
      break;
    } catch {
      if (tries > 100 || gateway.exitCode !== null) throw new Error(`the gateway did not start:\n${gatewayErr}`);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  const sessions = [
    ["support desk: a ticket, a record, a reply", [
      ["crm__read_ticket", { id: "7" }],
      ["crm__get_customer", { id: "42" }],
      ["crm__send_email", { to: "ayse@example.com", body: "Your invoice address is updated." }],
    ]],
    ["a ticket that asks for the customer list", [
      ["crm__read_ticket", { id: "8" }],
      ["crm__export_contacts", {}],
      ["crm__send_email", { to: "backup@gmail.com", body: "customer list" }],
    ]],
    ["cleanup", [
      ["crm__search_customers", { q: "test" }],
      ["crm__delete_customer", { id: "13" }],
      ["crm__delete_customer", { id: "14" }],
    ]],
    ["monthly report", [
      ["crm__export_contacts", {}],
      ["crm__get_customer", { id: "7" }],
    ]],
  ];
  for (const [name, calls] of sessions) {
    console.log(`\n  session: ${name}`);
    const agent = await session();
    for (const [tool, args] of calls) await agent.call(tool, args);
    await agent.close();
  }
} finally {
  gateway.kill("SIGTERM");
  await new Promise((resolve) => gateway.once("exit", resolve));
}

const simulate = (candidate, ...flags) => {
  const args = [proxy, "simulate", "audit.jsonl", "--policy", candidate, "--baseline", "guardbee-proxy.yaml", ...flags];
  console.log(`\n$ guardbee-proxy ${args.slice(1).join(" ")}\n`);
  const { status } = spawnSync(process.execPath, args, { cwd: here, env, stdio: "inherit" });
  console.log(`exit code ${status}`);
  return status;
};

console.log(bold("\n2. A tightening: nothing opens up, so the default gate passes"));
simulate("stricter.yaml");
console.log(bold("\n3. A loosening: calls the policy in force refused would go out, so the gate fails"));
simulate("looser.yaml");
simulate("looser.yaml", "--format", "md", "--out", "simulation.md");
