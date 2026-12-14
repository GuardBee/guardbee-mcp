import fs from "fs";
import path from "path";

/**
 * Rotated audit files sit next to the live one: `audit.jsonl` becomes
 * `audit.20261214T101500123Z.jsonl`. The timestamp sorts lexically before
 * the live file's name, so `audit.*.jsonl audit.jsonl` lists the chain in order.
 */
const STAMP = /^\d{8}T\d{9}Z$/;

function parts(filePath: string): { dir: string; stem: string; ext: string } {
  const ext = path.extname(filePath) || ".jsonl";
  return { dir: path.dirname(filePath), stem: path.basename(filePath, path.extname(filePath)), ext };
}

export function stamp(date: Date): string {
  return date.toISOString().replace(/[-:.]/g, "");
}

function stampDate(value: string): Date | undefined {
  if (!STAMP.test(value)) return undefined;
  const iso = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}T${value.slice(9, 11)}:${value.slice(11, 13)}:${value.slice(13, 15)}.${value.slice(15, 18)}Z`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export function rotatedName(filePath: string, at: Date): string {
  const { dir, stem, ext } = parts(filePath);
  return path.join(dir, `${stem}.${stamp(at)}${ext}`);
}

/** The rotated files of a log, oldest first, with the time each was rotated. */
export function listRotated(filePath: string): { file: string; rotatedAt: Date }[] {
  const { dir, stem, ext } = parts(filePath);
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const prefix = `${stem}.`;
  return names
    .filter((name) => name.startsWith(prefix) && name.endsWith(ext))
    .map((name) => ({ name, rotatedAt: stampDate(name.slice(prefix.length, name.length - ext.length)) }))
    .filter((entry): entry is { name: string; rotatedAt: Date } => entry.rotatedAt !== undefined)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((entry) => ({ file: path.join(dir, entry.name), rotatedAt: entry.rotatedAt }));
}

/** Delete rotated files rotated more than `retainDays` ago; never the live file. Returns what was deleted. */
export function applyRetention(filePath: string, retainDays: number, now = new Date()): string[] {
  const cutoff = now.getTime() - retainDays * 86_400_000;
  const deleted: string[] = [];
  for (const { file, rotatedAt } of listRotated(filePath)) {
    if (rotatedAt.getTime() >= cutoff) continue;
    try {
      fs.unlinkSync(file);
      deleted.push(file);
    } catch {
      // already gone, or not ours to delete: leave it
    }
  }
  return deleted;
}

/** UTC calendar day, e.g. 2026-12-14. */
export function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}
