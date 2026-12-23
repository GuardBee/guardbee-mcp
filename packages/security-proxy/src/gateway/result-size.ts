import type { CallToolResult } from "@modelcontextprotocol/server";

export const DEFAULT_MAX_RESULT_CHARS = 100_000;

type Content = CallToolResult["content"][number];

/** The text a content item puts in the model's context; images and audio are not text. */
function textIn(item: Content): string | undefined {
  if (item.type === "text") return item.text;
  if (item.type === "resource" && "text" in item.resource && typeof item.resource.text === "string") return item.resource.text;
  return undefined;
}

function withText(item: Content, text: string): Content {
  if (item.type === "text") return { ...item, text };
  if (item.type === "resource") return { ...item, resource: { ...item.resource, text } } as Content;
  return item;
}

/** Characters of text and of structured data. A server repeats one in the other, so the larger one counts. */
export function resultChars(result: CallToolResult): { text: number; structured: number } {
  return {
    text: result.content.reduce((sum, item) => sum + (textIn(item)?.length ?? 0), 0),
    structured: result.structuredContent ? JSON.stringify(result.structuredContent).length : 0,
  };
}

/** The result with at most `max` characters of text, and a last line that says what was left out. */
export function truncateResult(result: CallToolResult, max: number): CallToolResult {
  let left = max;
  let dropped = 0;
  const content = result.content.map((item) => {
    const text = textIn(item);
    if (text === undefined) return item;
    if (text.length <= left) {
      left -= text.length;
      return item;
    }
    let end = left;
    // Not between the two halves of an emoji
    if (end > 0 && /[\uD800-\uDBFF]/.test(text[end - 1]!)) end--;
    dropped += text.length - end;
    left = 0;
    return withText(item, text.slice(0, end));
  });
  if (dropped === 0) return result;
  content.push({ type: "text", text: `[GuardBee] Result cut at ${max} characters; ${dropped} more were left out. Ask for a smaller part (a filter, a page, a line range).` });
  return { ...result, content };
}
