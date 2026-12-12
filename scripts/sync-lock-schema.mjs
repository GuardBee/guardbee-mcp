#!/usr/bin/env node
// Write docs/lockfile.schema.json from `lockFileJsonSchema()` in guard-core, the
// JSON Schema of guardbee-lock.json. The format lives in code; the file is its
// published copy for editors and CI. A guard-core test fails when the two differ,
// and the fix is to run this script after `pnpm build`.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { lockFileJsonSchema } from "../packages/guard-core/dist/index.js";

const target = fileURLToPath(new URL("../docs/lockfile.schema.json", import.meta.url));
const next = `${JSON.stringify(lockFileJsonSchema(), null, 2)}\n`;
const check = process.argv.includes("--check");

let current = "";
try {
  current = readFileSync(target, "utf8");
} catch {
  // a missing file counts as out of step
}
if (current === next) process.exit(0);
if (check) {
  console.error("docs/lockfile.schema.json is out of step with lockFileJsonSchema().\nRun: pnpm build && node scripts/sync-lock-schema.mjs");
  process.exit(1);
}
writeFileSync(target, next);
console.log("wrote docs/lockfile.schema.json");
