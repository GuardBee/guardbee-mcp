import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { LOCK_USAGE } from "../lock/command.js";

const read = (path: string) => readFileSync(new URL(`../../../../${path}`, import.meta.url), "utf8");

/** Every `--name` in a piece of text. */
const flags = (text: string) => [...new Set([...text.matchAll(/--([a-z][a-z-]*)/g)].map((match) => match[1]!))].sort();

describe("the lock command's documentation follows its help", () => {
  const usage = flags(LOCK_USAGE);

  it("names every option of the help in the options tables of docs/lockfile.md, and no other", () => {
    const rows = read("docs/lockfile.md")
      .split("\n")
      .filter((line) => line.startsWith("| `--"));
    expect(flags(rows.map((row) => row.split("|")[1]).join(" "))).toEqual(usage);
  });

  it("names every option in the config auditor README and its Turkish copy", () => {
    for (const file of ["packages/mcp-config-auditor/README.md", "packages/mcp-config-auditor/TR.md"]) {
      const text = read(file);
      for (const name of usage) expect(text, `${file} lacks --${name}`).toContain(`--${name}`);
    }
  });

  it("holds the values the help allows for --live and --fail-on", () => {
    const doc = read("docs/lockfile.md");
    for (const value of ["--live=auto", "--live=on", "--live=off", "--live=require"]) expect(doc).toContain(`\`${value}\``);
    for (const level of ["critical", "high", "medium", "low", "any", "none"]) expect(LOCK_USAGE).toContain(level);
  });
});
