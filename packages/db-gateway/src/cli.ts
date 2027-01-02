#!/usr/bin/env node
import { readFileSync } from "fs";
import { join } from "path";
import { startStdioServer } from "./server";

const HELP = `guardbee-gateway: KVKK/GDPR gateway between an LLM and your database (MCP server, stdio)

Usage:
  guardbee-gateway              Start the MCP server on stdio with built-in demo data
  guardbee-gateway --help | --version

Environment:
  GATEWAY_ROLE          Active role, for a server that defines roles in code (ignored with the demo data)
  GATEWAY_SERVER_NAME   Server name shown to the client
  GATEWAY_PII_SCAN      1/true, or a preset (KVKK, SECRETS, ...): also mask PII in text fields no rule covers

To serve your own database, pass an adapter (pg, mysql2, better-sqlite3, mongodb, Prisma) to createServer()
in code, where field and table rules and write access are set too; see https://github.com/GuardBee/guardbee-mcp/tree/main/packages/db-gateway#readme
`;

const arg = process.argv[2];
if (arg === "--help" || arg === "-h" || arg === "help") {
  process.stdout.write(HELP);
} else if (arg === "--version" || arg === "-v") {
  try {
    process.stdout.write(`${(JSON.parse(readFileSync(join(__dirname, "..", "package.json"), "utf8")) as { version: string }).version}\n`);
  } catch {
    process.stdout.write("unknown\n");
  }
} else if (arg !== undefined) {
  process.stderr.write(`[guardbee-gateway] Unknown argument: ${arg}\n\n${HELP}`);
  process.exit(2);
} else {
  if (process.env.GATEWAY_ROLE) console.error("[guardbee-gateway] GATEWAY_ROLE is ignored: the demo data has no roles. Define roles in createServer().");
  delete process.env.GATEWAY_ROLE;
  startStdioServer().catch((err) => {
    console.error("[guardbee-gateway] Fatal error:", err);
    process.exit(1);
  });
}
