// Put the Sigstore TUF client and what it needs into dist (see src/tuf.ts),
// with the licenses of everything that went in.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));

const { metafile } = await build({
  absWorkingDir: root,
  entryPoints: ["src/tuf.ts"],
  outfile: "dist/cjs/tuf.js",
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node18",
  // A peer dependency, shared with the verifier; supports-color only colors debug output
  external: ["@sigstore/protobuf-specs", "supports-color"],
  legalComments: "inline",
  metafile: true,
});
writeFileSync(join(root, "dist/tuf.js"), 'import tuf from "./cjs/tuf.js";\nexport const getTrustedRoot = tuf.getTrustedRoot;\n');

const packages = new Map();
for (const input of Object.keys(metafile.inputs)) {
  let dir = dirname(resolve(root, input));
  while (!existsSync(join(dir, "package.json")) || !JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).version) dir = dirname(dir);
  const { name, version, license } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  if (name === "@guardbee/guard-core" || packages.has(name)) continue;
  const file = readdirSync(dir).find((entry) => /^licen[cs]e/i.test(entry));
  packages.set(name, `${name} ${version} (${license})\n\n${file ? readFileSync(join(dir, file), "utf8").trim() : "No license file in the package."}\n`);
}
writeFileSync(
  join(root, "dist/THIRD_PARTY_LICENSES.txt"),
  `dist/cjs/tuf.js contains code from these packages.\n\n${[...packages.keys()].sort().map((name) => packages.get(name)).join(`\n${"-".repeat(72)}\n\n`)}`,
);
