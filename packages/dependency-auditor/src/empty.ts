import { existsSync, readFileSync, statSync } from "fs";
import { isAbsolute, join, relative, resolve, sep } from "path";

/** The CLI commands that audit a directory. */
export type DirectoryCommand = "audit" | "audit-npm" | "audit-pip";

const NPM_FILES = ["package.json"];
const PIP_FILES = [
  "uv.lock",
  "poetry.lock",
  "Pipfile.lock",
  "requirements.txt",
  "requirements/base.txt",
  "requirements/prod.txt",
  "requirements/production.txt",
  "pyproject.toml",
];
const OTHER_FILES = ["Cargo.lock", "go.mod", "Gemfile.lock", "gems.locked", "composer.lock"];
/** Declare dependencies, but are only audited through their lockfile: alone they must not pass. */
const PIP_UNLOCKED = ["Pipfile"];
const OTHER_UNLOCKED = ["Cargo.toml", "Gemfile", "gems.rb", "composer.json"];

const NPM_SECTIONS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];

/** True when the file is readable and plainly lists no dependencies. */
function listsNothing(dir: string, file: string): boolean {
  try {
    const content = readFileSync(join(dir, file), "utf8");
    if (file === "package.json") {
      const manifest = JSON.parse(content) as Record<string, unknown> | null;
      if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) return false;
      return NPM_SECTIONS.every((s) => {
        const section = manifest[s];
        return section === undefined || (typeof section === "object" && section !== null && Object.keys(section).length === 0);
      });
    }
    if (file === "go.mod") return /^\s*module\s/m.test(content) && !/^\s*require\b/m.test(content);
    if (file.endsWith(".txt")) return content.split("\n").every((l) => !l.trim() || l.trim().startsWith("#"));
    return false;
  } catch {
    return false;
  }
}

export interface EmptyAudit {
  /** False when dependencies may exist but could not be read: the run must not pass. */
  ok: boolean;
  message: string;
}

/**
 * Why an audit of `dir` found no packages. Having nothing to check is fine; a
 * missing directory or a manifest that could not be read is an error, because
 * passing would hide that nothing was checked.
 */
export function explainEmptyAudit(cmd: DirectoryCommand, dir: string, onlyDev: boolean): EmptyAudit {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return { ok: false, message: `Not a directory: ${dir}` };

  const known = [
    ...(cmd !== "audit-pip" ? NPM_FILES : []),
    ...(cmd !== "audit-npm" ? [...PIP_FILES, ...PIP_UNLOCKED] : []),
    ...(cmd === "audit" ? [...OTHER_FILES, ...OTHER_UNLOCKED] : []),
  ];
  const present = known.filter((f) => existsSync(join(dir, f)));
  if (present.length === 0) {
    return { ok: true, message: `Nothing checked: no supported manifest files found in: ${dir}` };
  }
  if (onlyDev) {
    return { ok: true, message: `Nothing checked: only dev dependencies found in: ${dir} (add --include-dev to check them)` };
  }
  const unread = present.filter((f) => !listsNothing(dir, f));
  if (unread.length > 0) {
    return { ok: false, message: `Could not read any dependencies from ${unread.join(", ")} in: ${dir}` };
  }
  return { ok: true, message: `Nothing checked: ${present.join(", ")} in ${dir} lists no dependencies` };
}

/** `dir` relative to `cwd` with `/` separators; "" when it is `cwd` itself or lies outside it. */
export function pathPrefix(dir: string, cwd: string = process.cwd()): string {
  const rel = relative(cwd, resolve(cwd, dir));
  if (!rel || isAbsolute(rel) || rel === ".." || rel.startsWith(`..${sep}`)) return "";
  return rel.split(sep).join("/");
}
