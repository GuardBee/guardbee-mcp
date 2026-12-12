#!/usr/bin/env node
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

// A tiny real MCP server used only by tests. FIXTURE_MODE=full serves a tool, a
// prompt, a resource and a resource template. FIXTURE_MODE=tools-only serves
// just the tool, so its prompts and resources capabilities are not advertised.
const mode = process.env.FIXTURE_MODE ?? "full";
const server = new McpServer({ name: "listing-fixture", version: "1.0.0" });

server.tool("ping", "Replies with pong", {}, async () => ({ content: [{ type: "text", text: "pong" }] }));

if (mode === "full") {
  server.prompt("summarize", "Summarize a document", { topic: z.string() }, ({ topic }) => ({
    messages: [{ role: "user", content: { type: "text", text: `Summarize ${topic}` } }],
  }));
  server.resource("readme", "file:///readme", { description: "The readme", mimeType: "text/plain" }, async (uri) => ({
    contents: [{ uri: uri.href, text: "hello" }],
  }));
  server.resource("log", new ResourceTemplate("file:///logs/{name}", { list: undefined }), { description: "A log file" }, async (uri) => ({
    contents: [{ uri: uri.href, text: "log" }],
  }));
}

await server.connect(new StdioServerTransport());
