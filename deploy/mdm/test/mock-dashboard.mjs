// A stand-in for the GuardBee dashboard: accepts one API key, serves an empty allowlist,
// and writes each uploaded inventory to $OUT/upload-<n>.json.
import http from "node:http";
import { writeFileSync } from "node:fs";

const [port = "18787", key = "gb_test123", out = "."] = process.argv.slice(2);
let uploads = 0;
http
  .createServer((req, res) => {
    const reply = (status, body) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (req.headers.authorization !== `Bearer ${key}`) return reply(401, { error: "invalid API key" });
    if (req.method === "GET" && req.url === "/api/v1/mcp/allowlist") return reply(200, { data: { names: [], packages: [], hosts: [] } });
    if (req.method === "POST" && req.url === "/api/v1/mcp/inventory") {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        writeFileSync(`${out}/upload-${++uploads}.json`, body);
        reply(200, { data: { received: true } });
      });
      return;
    }
    reply(404, { error: "not found" });
  })
  .listen(Number(port), "0.0.0.0");
