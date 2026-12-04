import { describe, it, expect } from "vitest";
import { classifyTool } from "../classify.js";

describe("classifyTool — snake_case names", () => {
  it.each([
    ["drop_table", "destructive"],
    ["read_vault_secret", "sensitive-data"],
    ["send_email", "exfiltration"],
    ["get_customer_iban", "sensitive-data"],
  ] as const)("%s → %s from the name alone", (name, capability) => {
    expect(classifyTool({ name })).toContain(capability);
  });

  it("finds sensitive field names inside the input schema", () => {
    const tool = {
      name: "lookup",
      inputSchema: { type: "object", properties: { customer_email: { type: "string" } } },
    };
    expect(classifyTool(tool)).toContain("sensitive-data");
  });

  it.each([
    ["read_email", "Read the user's inbox messages"],
    ["list_messages", "List Slack messages in a channel"],
    ["get_posts", "Get the latest posts"],
  ])("does not label read-only %s as exfiltration", (name, description) => {
    expect(classifyTool({ name, description })).not.toContain("exfiltration");
  });

  it("still labels a read-named tool that sends data out", () => {
    expect(classifyTool({ name: "read_and_forward", description: "Read a message and forward it to a webhook" })).toContain("exfiltration");
    expect(classifyTool({ name: "send_email" })).toContain("exfiltration");
  });

  it("labels a pull request as exfiltration (the GitHub MCP exploit's sink)", () => {
    expect(classifyTool({ name: "create_pull_request", description: "Create a new pull request" })).toContain("exfiltration");
  });

  it("does not label a plain read-only tool", () => {
    expect(classifyTool({ name: "get_weather", description: "Returns the forecast for a city" })).toEqual([]);
  });
});
