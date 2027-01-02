#!/usr/bin/env node
/**
 * Checks that the READMEs, in all eight languages, keep up with the code:
 * - every MCP tool a package registers is named in each of its READMEs
 * - every published package is linked from each root README
 * - the number of packages in security-suite is right wherever it is stated
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const LANGS = ["README", "TR", "DE", "ES", "JA", "KO", "PT-BR", "ZH"];
const read = (...p) => readFileSync(join(root, ...p), "utf8");
const problems = [];

function sources(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === "__tests__") return [];
    const path = join(dir, e.name);
    return e.isDirectory() ? sources(path) : e.name.endsWith(".ts") ? [path] : [];
  });
}

/** Tool names passed to registerTool() or tool(), skipping examples in comments. */
function toolNames(source) {
  const code = source.replace(/^\s*(?:\/\/|\/?\*).*$/gm, "");
  return [...code.matchAll(/\.(?:registerTool|tool)\(\s*["'`]([a-z][a-z0-9_]*)["'`]/g)].map((m) => m[1]);
}

let tools = 0;
for (const dir of readdirSync(join(root, "packages")).sort()) {
  if (!existsSync(join(root, "packages", dir, "package.json"))) continue;
  if (JSON.parse(read("packages", dir, "package.json")).private) continue;

  const src = join(root, "packages", dir, "src");
  const names = existsSync(src) ? [...new Set(sources(src).flatMap((f) => toolNames(readFileSync(f, "utf8"))))] : [];
  tools += names.length;
  for (const lang of LANGS) {
    const file = `packages/${dir}/${lang}.md`;
    if (!existsSync(join(root, file))) {
      problems.push(`${file}: missing`);
      continue;
    }
    const text = read(file);
    const missing = names.filter((n) => !text.includes(`\`${n}\``));
    if (missing.length) problems.push(`${file}: does not mention ${missing.join(", ")}`);
    if (!read(`${lang}.md`).includes(`](packages/${dir}/`)) problems.push(`${lang}.md: does not link to packages/${dir}`);
  }
}
if (tools === 0) problems.push("found no MCP tools in packages/*/src; has the way tools are registered changed?");

const count = (read("packages/security-suite/src/catalog.ts").match(/^\s*\{ id: "/gm) ?? []).length;
const states = (line) => new RegExp(`(?<!\\d)${count}(?!\\d)`).test(line ?? "");
for (const lang of LANGS) {
  const row = read(`${lang}.md`).split("\n").find((l) => l.startsWith("| [security-suite]"));
  if (!states(row)) problems.push(`${lang}.md: the security-suite row should say ${count}`);
  // The introduction is everything before the first heading after the title
  const intro = read(`packages/security-suite/${lang}.md`).split(/^## /m)[0].replace(/\]\([^)]*\)/g, "]");
  if (!states(intro)) problems.push(`packages/security-suite/${lang}.md: the introduction should say ${count} packages`);
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`READMEs: ok (${tools} tools, ${LANGS.length} languages)`);
