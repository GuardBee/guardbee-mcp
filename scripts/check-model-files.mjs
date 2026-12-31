#!/usr/bin/env node
// The packages with a local model download it from a pinned address. Checks that every
// file is really there with the pinned size, before such a package is published:
// @guardbee/injection-model 0.1.x was released without its model, so `download` failed.
// `--hash` also downloads each file and compares its SHA-256.
import { createHash } from "node:crypto";

const hash = process.argv.includes("--hash");
const models = [
  ["@guardbee/injection-model", "../packages/injection-model/dist/model-files.js", (spec, path) => `${spec.baseUrl}/${path}`],
  ["@guardbee/ner", "../packages/ner/dist/model-files.js", (spec, path) => `https://huggingface.co/${spec.repo}/resolve/${spec.revision}/${path}`],
];

async function problem(url, file) {
  const res = await fetch(url, { method: hash ? "GET" : "HEAD", headers: { "accept-encoding": "identity" }, signal: AbortSignal.timeout(hash ? 600_000 : 30_000) });
  if (!res.ok) return `HTTP ${res.status}`;
  if (!hash) {
    const size = Number(res.headers.get("content-length"));
    return size === file.size ? undefined : `${size} bytes, pinned ${file.size}`;
  }
  const digest = createHash("sha256");
  for await (const chunk of res.body) digest.update(chunk);
  const actual = digest.digest("hex");
  return actual === file.sha256 ? undefined : `SHA-256 ${actual}, pinned ${file.sha256}`;
}

/** A missing file is an answer; a dropped connection or a server error is tried again. */
async function check(url, file) {
  let last;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, attempt * 5_000));
    last = await problem(url, file).catch((err) => (err instanceof Error ? err.message : String(err)));
    if (last === undefined || last === "HTTP 404" || !/^HTTP (429|5)|^(?!HTTP|SHA|\d)/.test(last)) return last;
  }
  return last;
}

const failures = [];
for (const [name, module, urlOf] of models) {
  const { DEFAULT_MODEL } = await import(new URL(module, import.meta.url));
  for (const file of DEFAULT_MODEL.files) {
    const url = urlOf(DEFAULT_MODEL, file.path);
    const bad = await check(url, file);
    if (bad) failures.push(`${name}: ${url}: ${bad}`);
  }
}
if (failures.length) {
  console.error(`Model files that users could not download:\n${failures.join("\n")}`);
  process.exit(1);
}
console.log(`model files: ok${hash ? " (hashes checked)" : ""}`);
