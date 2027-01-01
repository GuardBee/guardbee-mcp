#!/usr/bin/env node
// Keep what the Helm chart and the Cloud Run script deploy by default in step
// with the proxy's package.json. Left to hand, the chart's appVersion stayed at
// 1.36.0 for 21 minor versions and kept installing a guard-core with published
// advisories. Runs after `changeset version`, like sync-server-json.mjs.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const path = (relative) => fileURLToPath(new URL(`../${relative}`, import.meta.url));
const check = process.argv.includes("--check");
const { version } = JSON.parse(readFileSync(path("packages/security-proxy/package.json"), "utf8"));
const stale = [];

function sync(file, pattern, update) {
  const raw = readFileSync(path(file), "utf8");
  const found = pattern.exec(raw);
  if (!found) throw new Error(`${file}: no version found to sync`);
  if (found[2] === version) return;
  stale.push(`${file} (${found[2]})`);
  if (!check) writeFileSync(path(file), update(raw.replace(pattern, `$1${version}$3`)));
}

// A chart whose content changed needs a new chart version too
const bumpChart = (text) => text.replace(/^(version: \d+\.\d+\.)(\d+)$/m, (_, start, patch) => start + (Number(patch) + 1));

sync("charts/guardbee-gateway/Chart.yaml", /^(appVersion: ")([^"]+)(")$/m, bumpChart);
// A file of its own: changesets/action commits through the GitHub API, which refuses an executable file
sync("deploy/gcp/VERSION", /^()(\S+)(\s*)$/, (text) => text);

if (check && stale.length > 0) {
  console.error(`Not at mcp-security-proxy ${version}: ${stale.join(", ")}\nRun: node scripts/sync-deploy-version.mjs`);
  process.exit(1);
}
if (!check && stale.length > 0) console.log(`synced to ${version}: ${stale.join(", ")}`);
