import { afterEach, describe, expect, it, vi } from "vitest";
import { GatewayConfigSchema, loadConfig } from "../config";
import { RoleResolver } from "../rbac";
import { createServer } from "../server";

const roles = [{ name: "readonly", allowTables: ["products"] }];
afterEach(() => vi.unstubAllEnvs());

describe("an active role that is not defined", () => {
  it("stops the server from starting and names the defined roles", () => {
    expect(() => createServer({ roles, activeRole: "readonIy" })).toThrow(/"readonIy" is not in roles\. Defined roles: readonly/);
    expect(() => createServer({ activeRole: "readonly" })).toThrow(/No roles are defined/);
  });

  it("also when it comes from GATEWAY_ROLE", () => {
    vi.stubEnv("GATEWAY_ROLE", "Readonly");
    expect(() => loadConfig({ roles })).toThrow(/is not in roles/);
  });

  it("also when the variable is empty but roles exist", () => {
    vi.stubEnv("GATEWAY_ROLE", "");
    expect(() => loadConfig({ roles })).toThrow(/is not in roles/);
    expect(loadConfig().activeRole).toBe("");
  });

  it("also for a RoleResolver built from a config that skipped loadConfig", () => {
    expect(() => new RoleResolver(GatewayConfigSchema.parse({ roles, activeRole: "x" }))).toThrow(/is not in roles/);
  });
});

it("activeRole: undefined keeps the role from the environment", () => {
  vi.stubEnv("GATEWAY_ROLE", "readonly");
  expect(new RoleResolver(loadConfig({ roles, activeRole: undefined })).checkTableAccess("users").allowed).toBe(false);
});

it("no role at all still means no role restrictions", () => {
  expect(new RoleResolver(loadConfig({ roles })).checkTableAccess("users").allowed).toBe(true);
});
