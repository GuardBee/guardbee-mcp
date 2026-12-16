// pnpm --filter @guardbee/gateway-bench bench [-- --calls 2000 --warmup 200 --concurrency 1,8 --proxy <cli.js> --config-extra <file.yaml> --out results]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_PROXY, proxyVersion, run, type RunResult } from "./bench.js";
import { WORKLOADS, type WorkloadName } from "./payloads.js";
import { environment, markdown } from "./report.js";

const arg = (name: string, fallback: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1]! : fallback);
const here = path.dirname(fileURLToPath(import.meta.url));

const calls = Number(arg("--calls", "2000"));
const warmup = Number(arg("--warmup", "200"));
const concurrency = arg("--concurrency", "1,8").split(",").map(Number);
const proxy = path.resolve(arg("--proxy", DEFAULT_PROXY));
const extraFile = arg("--config-extra", "");
const configExtra = extraFile ? fs.readFileSync(extraFile, "utf8") : undefined;
const outDir = path.resolve(arg("--out", path.join(here, "..", "results")));
const price = Number(arg("--vcpu-second-price", "0.000018"));

const results: RunResult[] = [];
for (const workload of Object.keys(WORKLOADS) as WorkloadName[]) {
  const jobs: [RunResult["path"], number][] = [["direct", 1], ["gateway-stdio", 1], ...concurrency.map((c) => ["gateway-http", c] as [RunResult["path"], number])];
  for (const [kind, c] of jobs) {
    process.stderr.write(`${workload} · ${kind}${kind === "gateway-http" ? ` ×${c}` : ""}…\n`);
    results.push(await run(kind, workload, { proxy, configExtra, calls, warmup, concurrency: c }));
  }
}

// The run only means something if the gateway did its work on every gateway row
for (const r of results.filter((r) => r.path !== "direct")) {
  if (r.workload === "document" && r.sample.text.includes("10000000146")) throw new Error(`${r.path}: the TC Kimlik No was not masked`);
  if (r.workload === "injected" && !r.sample.isError) throw new Error(`${r.path}: the injected result was not refused`);
}

const env = environment(proxyVersion(proxy), calls, warmup, extraFile ? `defaults + ${path.basename(extraFile)}` : "defaults (masking, injection scan, poisoning scan, audit log to a file)", price);
fs.mkdirSync(outDir, { recursive: true });
const stem = `gateway-${process.platform}-${process.arch}`;
fs.writeFileSync(path.join(outDir, `${stem}.json`), JSON.stringify({ environment: env, results: results.map(({ sample: _, ...r }) => r) }, null, 2) + "\n");
const md = markdown(env, results);
fs.writeFileSync(path.join(outDir, `${stem}.md`), md);
process.stdout.write(md);
