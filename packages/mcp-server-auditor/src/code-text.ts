import type { SourceLanguage } from "@guardbee/guard-core";

const isJs = (language: SourceLanguage | undefined) => language === "javascript" || language === "typescript";
/** A slash after one of these starts a regular expression, not a division. */
const BEFORE_REGEX = /(?:^|[(,=:[!&|?{};\n]|\breturn|=>)\s*$/;

/**
 * Which characters are text: a string, a comment, a docstring or a regular
 * expression. `exec(args.cmd)` in the help text of a scanner is not a call.
 * Code inside `${…}` and f-string braces counts as code.
 */
export function textMask(source: string, language: SourceLanguage | undefined): (index: number) => boolean {
  if (!isJs(language) && language !== "python") return () => false;
  const mask = new Uint8Array(source.length);
  const python = language === "python";
  /** Brace depth of each template literal that is open around the current code. */
  const templates: number[] = [];
  let depth = 0;
  let i = 0;

  const fill = (to: number) => {
    mask.fill(1, i, Math.min(to, source.length));
    i = to;
  };
  const endOfLine = () => {
    const newline = source.indexOf("\n", i);
    return newline < 0 ? source.length : newline;
  };
  const template = () => {
    let j = i;
    while (j < source.length && source[j] !== "`") {
      if (source[j] === "\\") j++;
      else if (source[j] === "$" && source[j + 1] === "{") {
        fill(j);
        i = j + 2;
        templates.push(depth);
        return;
      }
      j++;
    }
    fill(j + 1);
  };

  while (i < source.length) {
    const c = source[i]!;
    if (python ? c === "#" : c === "/" && source[i + 1] === "/") fill(endOfLine());
    else if (!python && c === "/" && source[i + 1] === "*") {
      const end = source.indexOf("*/", i + 2);
      fill(end < 0 ? source.length : end + 2);
    } else if (python && (source.startsWith('"""', i) || source.startsWith("'''", i))) {
      const end = source.indexOf(source.slice(i, i + 3), i + 3);
      fill(end < 0 ? source.length : end + 3);
    } else if (c === '"' || c === "'") {
      const line = endOfLine();
      let j = i + 1;
      while (j < line && source[j] !== c) j += source[j] === "\\" ? 2 : 1;
      fill(j + 1);
    } else if (!python && c === "`") {
      mask[i++] = 1;
      template();
    } else if (!python && c === "/" && BEFORE_REGEX.test(source.slice(Math.max(0, i - 12), i))) {
      const line = endOfLine();
      let j = i + 1;
      let inClass = false;
      while (j < line && (inClass || source[j] !== "/")) {
        if (source[j] === "\\") j++;
        else if (source[j] === "[") inClass = true;
        else if (source[j] === "]") inClass = false;
        j++;
      }
      if (j < line) fill(j + 1);
      else i++;
    } else {
      if (c === "{") depth++;
      else if (c === "}") {
        if (templates.length && templates[templates.length - 1] === depth) {
          templates.pop();
          i++;
          template();
          continue;
        }
        depth--;
      }
      i++;
    }
  }
  return (index) => mask[index] === 1;
}

const REGISTERS_TOOLS = /registerTool|\.(?:tool|addTool)\s*\(|setRequestHandler|CallToolRequest|tools\/call|inputSchema|McpServer|FastMCP|isError|content\s*:\s*\[\s*\{\s*type\s*:\s*["']text/;
const TOOL_PATH = /(?:^|[\\/])(?:tools?|handlers?)(?:[\\/]|[.-][^\\/]*$|\.\w+$)|tools?\.\w+$/i;

/**
 * A module without any tool in it: `params.binary` there is the argument of an
 * internal function. The tool that calls it may still pass input on, so the
 * finding stays, at medium.
 */
export function isHelperModule(source: string, filePath: string | undefined, language: SourceLanguage | undefined): boolean {
  return !!filePath && isJs(language) && /^\s*(?:import|export)\b|\brequire\(|\bexports\./m.test(source) && !TOOL_PATH.test(filePath) && !REGISTERS_TOOLS.test(source);
}
