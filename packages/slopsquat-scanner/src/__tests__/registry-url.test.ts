import { afterEach, describe, expect, it, vi } from "vitest";
import { checkNpmPackage } from "../registry.js";

describe("npm registry URL", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["left-pad", "https://registry.npmjs.org/left-pad"],
    ["@scope/name", "https://registry.npmjs.org/@scope%2Fname"],
    // Not a valid name, but it stays one path segment instead of reaching another registry path
    ["@scope/name/../../-/whoami", "https://registry.npmjs.org/@scope%2Fname%2F..%2F..%2F-%2Fwhoami"],
  ])("%s", async (name, url) => {
    const fetch = vi.fn(async () => new Response(null, { status: 404 }));
    vi.stubGlobal("fetch", fetch);
    await checkNpmPackage(name);
    expect(String((fetch.mock.calls[0] as unknown[])[0])).toBe(url);
  });
});
