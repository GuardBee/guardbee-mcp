// The MCP server the benchmark calls: fixed, deterministic payloads, so the
// only thing that differs between runs is the path in front of it.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { DOCUMENT, INJECTED } from "./payloads.js";

const server = new McpServer({ name: "bench-upstream", version: "1.0.0" });
server.registerTool("echo", { description: "Returns the text it is given.", inputSchema: { text: z.string() } }, async ({ text }) => ({ content: [{ type: "text", text }] }));
server.registerTool("read_document", { description: "Returns a customer support ticket.", inputSchema: { id: z.string() } }, async () => ({ content: [{ type: "text", text: DOCUMENT }] }));
server.registerTool("fetch_page", { description: "Returns the text of a web page.", inputSchema: { url: z.string() } }, async () => ({ content: [{ type: "text", text: INJECTED }] }));
await server.connect(new StdioServerTransport());
