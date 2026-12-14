// Stand-in for a SIEM: a syslog receiver (TCP, newline framing) that appends
// each message to /var/log/siem/events.log. Replace with Splunk, Elastic,
// Google SecOps or Microsoft Sentinel (see the gateway README, audit.exporters).
import fs from "node:fs";
import net from "node:net";
import readline from "node:readline";

fs.mkdirSync("/var/log/siem", { recursive: true });
const out = fs.createWriteStream("/var/log/siem/events.log", { flags: "a" });
net
  .createServer((socket) => {
    readline.createInterface({ input: socket }).on("line", (line) => out.write(`${line}\n`));
    socket.on("error", () => {});
  })
  .listen(5514, "0.0.0.0", () => console.error("siem stand-in listening on :5514"));
