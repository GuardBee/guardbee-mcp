import { describe, expect, it } from "vitest";
import { scanText } from "../scanner.js";

/** Lines from published MCP servers: what must not be reported, and next to it what still must be. */
const critical = (code: string, file: string) => scanText(code, file).filter((f) => f.severity === "critical").map((f) => f.patternId);

describe("code that is not a tool running its input", () => {
  it.each([
    ["src/log.ts", "const match = /^r(\\d+)$/.exec(input.id);"],
    ["src/semver.mjs", "const match = VERSION_RE.exec(input.trim());"],
    ["dist/cli.js", "const match = /^--([a-z-]+)(?:=(.*))?$/.exec(args[i]);"],
    ["dist/run-code.js", "const body = compile(args.code, Object.keys(scope));"],
    ["scan_diff.py", "patterns = [(0, re.compile(args.inline_pattern, re.IGNORECASE))]"],
    ["logical.py", "return engine.eval(args[-1])"],
    ["capture.py", "await backend.eval(input.js, await_promise=True)"],
    ["_stealth.py", 'log.error(f"Error waiting for selector {params.wait_selector}: {e}")'],
    ["cli.py", 'print(f"Deleted: {args[1]}")'],
    ["dist/frames.js", "const n = db.prepare(`SELECT COUNT(*) FROM frames WHERE id = ?`).get(1);\nlog(`frame ${args.id}`);"],
    ["dist/tx.mjs", "await tx.commit(`bulk: delete ${input.ids.length} entries from ${input.model}`);"],
  ])("%s: %s", (file, code) => {
    expect(critical(code, file)).toEqual([]);
  });
});

describe("code that is", () => {
  it.each([
    ["src/agent.js", "out = execSync(input.command, { shell: true });", "shell_exec_from_tool_input"],
    ["src/a.js", "exec(args.cmd, cb);", "shell_exec_from_tool_input"],
    ["src/a.js", "child_process.exec(args.cmd);", "shell_exec_from_tool_input"],
    ["dist/a.js", "(0, child_process_1.exec)(args.cmd);", "shell_exec_from_tool_input"],
    ["src/a.js", "cp.spawnSync(params.bin);", "shell_exec_from_tool_input"],
    ["src/a.ts", "return eval(input.expression);", "eval_of_tool_input"],
    ["a.py", "result = eval(args.code)", "python_eval_of_tool_input"],
    ["a.py", 'os.system(arguments["cmd"])', "python_shell_from_tool_input"],
    ["dist/activity.js", "const q = `SELECT Id FROM Task WHERE WhoId = '${args.leadId}' LIMIT 5`;", "sql_injection_via_tool_input"],
    ["src/a.ts", "db.run(`INSERT INTO notes VALUES ('${input.text}')`);", "sql_injection_via_tool_input"],
    ["a.py", `cur.execute(f"SELECT * FROM users WHERE name = '{args.name}'")`, "python_sql_injection_via_tool_input"],
    ["a.py", 'cur.execute(f"DELETE FROM notes WHERE id = {params.id}")', "python_sql_injection_via_tool_input"],
    ["a.py", `cur.execute("SELECT * FROM users WHERE id = %s" % args["id"])`, "python_sql_injection_via_tool_input"],
  ])("%s: %s", (file, code, id) => {
    expect(critical(code, file)).toEqual([id]);
  });
});

describe("Python subprocess", () => {
  const tool = (call: string) => scanText(`@mcp.tool()\ndef run(target: str) -> str:\n    ${call}\n    return "ok"\n`, "server.py").map((f) => f.severity);

  it.each([
    ["subprocess.run(target, shell=True)", "critical"],
    ["subprocess.run([target])", "critical"],
    ['subprocess.run(["bash", "-c", target])', "critical"],
    ['subprocess.run(["/bin/sh", "-c", target])', "critical"],
    ['subprocess.run(["git", target], shell=True)', "critical"],
    ["os.system(target)", "critical"],
    ["asyncio.create_subprocess_shell(target)", "critical"],
    ['subprocess.run(["git", "log", target])', "high"],
    ['asyncio.create_subprocess_exec("git", target)', "high"],
  ])("%s is %s", (call, severity) => {
    expect(tool(call)).toEqual([severity]);
  });
});
