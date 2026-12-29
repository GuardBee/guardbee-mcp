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
    ['subprocess.run(["git", "log", target])', "medium"],
    ['asyncio.create_subprocess_exec("git", target)', "medium"],
  ])("%s is %s", (call, severity) => {
    expect(tool(call)).toEqual([severity]);
  });
});

describe("a value that cannot do harm", () => {
  const python = (params: string, body: string) => scanText(`@mcp.tool()\ndef run(${params}) -> str:\n    ${body.split("\n").join("\n    ")}\n    return "ok"\n`, "server.py").map((f) => `${f.patternId}:${f.severity}`);

  it.each([
    ["a URL with a fixed host", "session_id: str", 'client.get(f"sessions/{session_id}/screenshot")'],
    ["a URL built from a constant base", "key: str", 'url = f"{BASE}/items/{key}"\nrequests.get(url)'],
    ["placeholders counted from the input", "ids: list", 'db.execute("SELECT id FROM t WHERE id IN (" + ",".join("?" * len(ids)) + ")", ids)'],
    ["a column checked against a list", "sort: str", 'if sort not in ("name", "date"):\n    raise ValueError(sort)\ndb.execute(f"SELECT * FROM t ORDER BY {sort}")'],
    ["a bound parameter with a comma in the query", "path: str", `db.execute(\n    "SELECT a, b FROM files WHERE path LIKE ?",\n    (f"%{path}",),\n)`],
    ["a wildcard inside the query", "fqn: str", `db.execute("SELECT * FROM r WHERE fqn LIKE ? || '%' LIMIT 10", (fqn,))`],
    ["the word eval in a check or a docstring", "code: str", 'if "eval(" in code:\n    return code'],
    ["one of two fixed words", "newest: bool", 'order = "DESC" if newest else "ASC"\ndb.execute(f"SELECT * FROM t ORDER BY id {order}")'],
  ])("%s", (_, params, body) => {
    expect(python(params, body)).toEqual([]);
  });

  it.each([
    ["a whole URL", "url: str", "requests.get(url)", "python_ssrf_from_tool_input:high"],
    ["a host", "host: str", 'httpx.get(f"https://{host}/status")', "python_ssrf_from_tool_input:high"],
    ["a joined host", "host: str", 'url = "http://" + host\nrequests.get(url)', "python_ssrf_from_tool_input:high"],
    ["an unchecked column", "sort: str", 'db.execute(f"SELECT * FROM t ORDER BY {sort}")', "python_sql_injection_via_tool_input:critical"],
    ["a program in a list built first", "prog: str", 'argv = [prog, "-v"]\nsubprocess.run(argv)', "python_shell_from_tool_input:critical"],
    ["a program in one of two branches", "prog: str", 'if prog:\n    argv = [prog]\nelse:\n    argv = ["ls"]\nsubprocess.run(argv)', "python_shell_from_tool_input:critical"],
    ["a shell called directly", "cmd: str", 'asyncio.create_subprocess_exec("/bin/bash", "-c", cmd)', "python_shell_from_tool_input:critical"],
    ["a shell in a list built first", "cmd: str", 'argv = ["bash", "-c", cmd]\nsubprocess.run(argv)', "python_shell_from_tool_input:critical"],
  ])("still reports %s", (_, params, body, id) => {
    expect(python(params, body)).toEqual([id]);
  });

  it("an argument of a constant program is medium", () => {
    expect(python("args: list", "command = [_CLI_BIN, *args]\nsubprocess.run(  # noqa: S603\n    command,\n)")).toEqual(["python_shell_from_tool_input:medium"]);
    expect(python("port: int, logdir: str", 'subprocess.Popen(  # nosec B603\n    ["tensorboard", "--logdir", logdir],\n)')).toEqual(["python_shell_from_tool_input:medium"]);
    expect(python("root: str", 'cmd = ["rrt", root]\ncmd.append("--force")\nasyncio.create_subprocess_exec(*cmd)')).toEqual(["python_shell_from_tool_input:medium"]);
    expect(python("args: list", "command = _cli_command() + list(args)\nsubprocess.run(command)")).toEqual(["python_shell_from_tool_input:medium"]);
    expect(python("args: list", "subprocess.run([_CLI_BIN, *args])")).toEqual(["python_shell_from_tool_input:medium"]);
  });
});

describe("arguments of a command line", () => {
  it.each([
    ["cli.py", "parser.add_argument('cmd')\nargs = parser.parse_args()\nsubprocess.run(args.cmd)"],
    ["cli.py", "p.add_argument('cmd')\ndef cmd_run(args):\n    return subprocess.call(args.cmd)"],
    ["cli.js", "const args = parseArgs(process.argv.slice(2));\nspawn(args.onMessage, { shell: true });"],
  ])("%s: %s", (file, code) => {
    expect(critical(code, file)).toEqual([]);
  });

  it("does not hide a tool in a file that also reads process.argv", () => {
    // @p31ca/cli: a hand-written JSON-RPC server
    expect(critical('const port = process.argv[2];\nconst tools = [{ name: "shell", inputSchema: {} }];\nconst stdout = execSync(args.command, { cwd });', "mcp-http.js")).toEqual(["shell_exec_from_tool_input"]);
    expect(critical('if (process.argv[2]) start();\nserver.tool("x", {}, async (args) => { execSync(args.cmd); });', "index.js")).toEqual(["shell_exec_from_tool_input"]);
    expect(critical('parser.add_argument("--port")\ndef handle(arguments):\n    os.system(arguments["cmd"])', "server.py")).toEqual(["python_shell_from_tool_input"]);
  });
});

describe("text with SQL words", () => {
  it.each([
    "const rows = await sql`SELECT id FROM products WHERE q = ${input.query}`;",
    "if (!args.confirm) return dryRun(`insert into ${args.class}: ${x}`);",
    'db.prepare(`SELECT * FROM memories WHERE type = ? ${input.all ? "" : "AND superseded IS NULL"}`);',
  ])("%s", (code) => {
    expect(critical(code, "a.js")).toEqual([]);
  });

  it("a ternary that puts the input in the query is still injection", () => {
    expect(critical("db.run(`SELECT * FROM t ${args.where ? 'WHERE ' + args.where : ''}`);", "a.js")).toEqual(["sql_injection_via_tool_input"]);
  });
});

describe("a default for a parameter called token", () => {
  it("is a secret only when it looks like one", () => {
    expect(critical('token: z.string().default("underlying")', "a.js")).toEqual([]);
    expect(critical('token: z.string().default("tk_9f8a7b6c5d4e")', "a.js")).toEqual(["hardcoded_secret_in_tool_schema"]);
    expect(critical('password: z.string().default("letmeinplease")', "a.js")).toEqual(["hardcoded_secret_in_tool_schema"]);
  });
});

describe("code that is only quoted", () => {
  it.each([
    ["rules.js", 'const bad = "return JSON.stringify(process.env)";\nconst sample = `run(\\n  execSync(args.cmd)`;'],
    ["engine.js", "/** `args.push(input)` then `exec(args.join(' '))` */\nexport const x = 1;"],
    ["probe.js", "const script = `process.stdout.write(JSON.stringify(process.env))`;"],
    ["entries.py", '"""Finds subprocess.run(arguments["cmd"], shell=True) in a handler."""\nx = 1'],
  ])("%s: %s", (file, code) => {
    expect(critical(code, file)).toEqual([]);
  });

  it("does not lose the code around it", () => {
    // Quotes in a regular expression, an apostrophe in a comment and nested templates must not hide the call
    expect(critical("const q = /[\"'`]/g; // it's\nconst t = `a ${b ? `c ${d}` : \"\"} e`;\nserver.tool(\"x\", {}, (args) => execSync(args.cmd));", "a.js")).toEqual(["shell_exec_from_tool_input"]);
    expect(critical("const t = `env: ${JSON.stringify(process.env)}`;", "a.js")).toEqual(["full_env_exposed_to_tool_caller"]);
  });
});

describe("a module without a tool", () => {
  const code = 'import { spawn } from "node:child_process";\nexport const launch = (params) => spawn(params.binary, []);';

  it("is medium, because the argument is an internal one", () => {
    expect(scanText(code, "src/bot/browser.js").map((f) => f.severity)).toEqual(["medium"]);
  });

  it("stays critical in a tool file", () => {
    expect(critical(code, "src/tools/browser.js")).toEqual(["shell_exec_from_tool_input"]);
    expect(critical(`${code}\nserver.registerTool("x", {}, launch);`, "src/index.js")).toEqual(["shell_exec_from_tool_input"]);
  });
});

describe("harmless parts of a query", () => {
  it.each([
    "db.query(`SELECT * FROM t WHERE a = $1 LIMIT $${params.length}`, params);",
    "db.query(`UPDATE t SET a = 1 WHERE id = $${params.length - 1}`, params);",
    "db.query(`SELECT * FROM t WHERE id IN (${args.ids.map(() => '?').join(', ')})`, args.ids);",
    "db.query(`SELECT * FROM t WHERE a = 1 ${input.via === \"x\" ? \"AND b = ?\" : \"\"}`);",
  ])("%s", (code) => {
    expect(critical(code, "a.js")).toEqual([]);
  });

  it("does not hide a harmful one after it", () => {
    expect(critical("db.query(`SELECT * FROM t WHERE a = $${params.length} AND b = '${params.name}'`);", "a.js")).toEqual(["sql_injection_via_tool_input"]);
  });
});
