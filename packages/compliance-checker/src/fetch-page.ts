import { guardedFetch } from "@guardbee/guard-core";

/**
 * Lets the MCP server read pages on loopback and private addresses, to check
 * an internal site. Off by default: the address, or a link on the page it
 * names, could otherwise make the server read from the network it runs in.
 */
export const ALLOW_PRIVATE_ENV = "GUARDBEE_COMPLIANCE_ALLOW_PRIVATE";

/** Whether the environment turns on private addresses for the MCP server. */
export function allowPrivateFromEnv(env: NodeJS.ProcessEnv = process.env): boolean {
  return ["1", "true", "yes"].includes((env[ALLOW_PRIVATE_ENV] ?? "").toLowerCase());
}

const MAX_REDIRECTS = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

export interface FetchPageOptions {
  /** Loopback and private addresses too. Link-local (cloud metadata), unspecified and reserved ones stay refused. */
  allowPrivate?: boolean;
  maxBytes?: number;
  timeoutMs?: number;
}

export interface Page {
  status: number;
  ok: boolean;
  /** Where the page was found, after redirects. */
  url: string;
  html: string;
}

async function readText(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error(`the page is larger than ${maxBytes} bytes`);
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

/**
 * GET a page whose address is not trusted. Every connection, including each
 * redirect, goes through guard-core's egress guard, which checks the address
 * the socket connects to.
 */
export async function fetchPage(url: string, options: FetchPageOptions = {}): Promise<Page> {
  const get = guardedFetch({ mode: "open", blockPrivate: !options.allowPrivate });
  const signal = AbortSignal.timeout(options.timeoutMs ?? TIMEOUT_MS);
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await get(current, {
      headers: { "User-Agent": "GuardBee-Compliance-Checker (privacy policy analysis)", Accept: "text/html,*/*;q=0.8" },
      signal,
    });
    const location = REDIRECTS.has(res.status) ? res.headers.get("location") : null;
    if (location) {
      await res.body?.cancel();
      current = new URL(location, current).toString();
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel();
      return { status: res.status, ok: false, url: current, html: "" };
    }
    return { status: res.status, ok: true, url: current, html: await readText(res, options.maxBytes ?? MAX_BYTES) };
  }
  throw new Error(`more than ${MAX_REDIRECTS} redirects`);
}

/** Why a page could not be read; a refused private address says how to allow it. */
export function fetchErrorMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  return (err as { rule?: string } | null)?.rule === "network:private"
    ? `${message}. To check an internal site, set ${ALLOW_PRIVATE_ENV}=1`
    : message;
}
