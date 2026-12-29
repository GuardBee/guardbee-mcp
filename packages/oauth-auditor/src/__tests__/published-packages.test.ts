import { describe, expect, it } from "vitest";
import { scanText } from "../scanner.js";

const ids = (code: string, file: string) => scanText(code, file).map((f) => f.patternId);

describe("code from published servers that is not an OAuth problem", () => {
  it.each([
    ["ui.py", 'url = f"http://127.0.0.1:{port}"\nthreading.Timer(0.3, lambda: webbrowser.open(url)).start()'],
    ["ui.py", "def serve(url):\n    webbrowser.open(url)"],
    ["storage.py", "# login cache\nwith open(link_path) as f:\n    pass"],
    ["login.py", 'auth_url = f"https://accounts.acme.com/authorize?client_id={cid}"\nwebbrowser.open(auth_url)'],
    ["rules.js", 'description: "jwt.decode() does not verify the signature. Use jwt.verify() to validate tokens."'],
    ["client.py", 'httpx.Request("GET", request.url)\nclient.request("GET", url, headers=request.headers)'],
    ["cli.js", 'exec(`open "${outputPath}"`);'],
    ["dashboard.js", 'const url = `http://localhost:${port}`;\nexecSync(`xdg-open "${url}"`);'],
  ])("%s: %s", (file, code) => {
    expect(ids(code, file)).toEqual([]);
  });
});

describe("code that is", () => {
  it.each([
    ["login.py", "authorization_url, state = flow.authorization_url()\nwebbrowser.open(authorization_url)", "auth_url_scheme_not_validated"],
    ["login.ts", "const authUrl = metadata.authorization_endpoint;\nawait open(authUrl);", "auth_url_scheme_not_validated"],
    ["a.js", "jwt.verify(token, key);", "missing_audience_validation"],
    ["a.py", 'jwt.decode(token, key, algorithms=["RS256"])', "python_missing_audience_validation"],
    ["a.py", "from fastapi import Request\nclient.get(url, headers=request.headers)", "python_token_passthrough_to_downstream"],
    ["a.js", 'exec(`open "${authUrl}"`);', "auth_url_opened_via_shell"],
  ])("%s: %s", (file, code, id) => {
    expect(ids(code, file)).toContain(id);
  });
});
