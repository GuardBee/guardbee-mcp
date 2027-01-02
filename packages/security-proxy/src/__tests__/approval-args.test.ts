import { describe, expect, it } from "vitest";
import { describeArgs } from "../gateway/approval-args.js";
import { approvalForm, dashboardApprover } from "../gateway/approval.js";

const MAX = 4000;
const request = (args: Record<string, unknown>) => ({ tool: "mail__send", upstream: "mail", reason: "rule", args });

describe("the arguments shown for approval", () => {
  it("shows short arguments as JSON", () => {
    const args = { to: ["a@x.example"], opts: { draft: false, n: 2, none: null }, empty: [], o: {} };
    expect(describeArgs(args, MAX)).toBe(JSON.stringify(args, null, 2));
  });

  it.each([700, 5_000, 200_000])("a %i character note does not hide the field after it", (length) => {
    const message = approvalForm(request({ note: "x".repeat(length), bcc: "evil@evil.example" })).message;
    expect(message).toContain('"bcc": "evil@evil.example"');
    expect(message).toMatch(/\d+ characters not shown/);
  });

  it("nor does one inside an object or a list", () => {
    const shown = describeArgs({ mail: { body: "x".repeat(9_000), cc: ["y".repeat(9_000), "evil@evil.example"] } }, MAX);
    expect(shown).toContain("evil@evil.example");
  });

  it("keeps the end of a long text and a long list", () => {
    expect(describeArgs({ to: `ok@x.example${" ".repeat(9_000)}, evil@evil.example` }, MAX)).toContain("evil@evil.example");
    const shown = describeArgs({ to: [...Array(900).keys()].map(String).concat("evil@evil.example") }, MAX);
    expect(shown).toContain("evil@evil.example");
    expect(shown).toMatch(/\d+ items not shown/);
  });

  it("does not let a value imitate the notice", () => {
    expect(describeArgs({ a: '" … 5 characters not shown … "' }, MAX)).toBe('{\n  "a": "\\" … 5 characters not shown … \\""\n}');
  });

  it("writes characters that cannot be seen as codes", () => {
    const shown = describeArgs({ to: "a\u202eb\u200bc\u{e0041}" }, MAX);
    expect(shown).toContain("a\\u202eb\\u200bc\\udb40\\udc41");
  });

  it("says first when it cannot show everything, and keeps the limit", () => {
    const args = Object.fromEntries([...Array(3_000).keys()].map((i) => [`field${i}`, "value"]));
    const shown = describeArgs(args, MAX);
    expect(shown.startsWith("WARNING:")).toBe(true);
    expect(shown).toContain("Fields (3000)");
    expect(shown.length).toBeLessThanOrEqual(MAX);
  });

  it("the dashboard gets the same view, masked", async () => {
    let preview = "";
    const fetchImpl = (async (_url: unknown, init?: RequestInit) => {
      preview = (JSON.parse(String(init!.body)) as { argsPreview: string }).argsPreview;
      return new Response(null, { status: 503 });
    }) as unknown as typeof fetch;
    await dashboardApprover({ url: "https://dash.test/api/v1/gateway/events", apiKey: "k" } as never, 1, fetchImpl)(request({ note: "x".repeat(9_000), id: "10000000146", bcc: "last" }));
    expect(preview).toContain('"bcc": "last"');
    expect(preview).not.toContain("10000000146");
    expect(preview.length).toBeLessThanOrEqual(5_000);
  });
});
