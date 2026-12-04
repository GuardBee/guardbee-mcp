#!/usr/bin/env node
// `npx -y <package>` runs the package's only bin, or the bin named after the
// unscoped package name when there are several. Without one, npx stops with
// "could not determine executable to run" — every README quick start and every
// client config written by `guardbee-proxy init` would then fail.
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const failures = [];
for (const dir of readdirSync("packages")) {
  const file = join("packages", dir, "package.json");
  if (!existsSync(file)) continue;
  const pkg = JSON.parse(readFileSync(file, "utf8"));
  if (pkg.private || !pkg.bin || typeof pkg.bin === "string") continue;
  const targets = new Set(Object.values(pkg.bin).map((t) => t.replace(/^\.\//, "")));
  const unscoped = pkg.name.replace(/^@[^/]+\//, "");
  if (targets.size > 1 && !(unscoped in pkg.bin)) {
    failures.push(`${pkg.name}: bins ${Object.keys(pkg.bin).join(", ")} — add "${unscoped}" so \`npx -y ${pkg.name}\` has a default`);
  }
}
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("npx default bin: ok");
