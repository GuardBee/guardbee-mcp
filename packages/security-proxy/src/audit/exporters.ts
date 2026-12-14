import dgram from "dgram";
import fs from "fs";
import net from "net";
import os from "os";
import tls from "tls";
import type { AuditEvent } from "../types.js";
import { BatchQueue, type SendOutcome } from "./batch-queue.js";
import { AzureAuthError, AzureTokenSource, type AzureClientCredentials } from "./azure-auth.js";
import { GoogleAuthError, GoogleTokenSource, type ServiceAccountKey } from "./google-auth.js";

/**
 * Audit events to a SIEM: Splunk HEC, Elasticsearch/OpenSearch bulk, syslog
 * (RFC 5424 or CEF), Google Security Operations (Chronicle ingestion API), or
 * Microsoft Sentinel (Azure Monitor Logs Ingestion API).
 */
export type ExporterConfig =
  | {
      type: "splunk";
      /** HEC endpoint, e.g. https://splunk:8088/services/collector/event */
      url: string;
      token: string;
      index?: string;
      sourcetype?: string;
      batchSize?: number;
      flushIntervalMs?: number;
    }
  | {
      type: "elastic";
      /** Cluster URL; events go to <url>/_bulk */
      url: string;
      index: string;
      /** `ApiKey` header value, or basic auth. */
      apiKey?: string;
      username?: string;
      password?: string;
      batchSize?: number;
      flushIntervalMs?: number;
    }
  | {
      type: "syslog";
      host: string;
      port: number;
      protocol: "udp" | "tcp" | "tls";
      format: "cef" | "json";
      /** TCP/TLS framing (RFC 6587): octet counting (default) or a newline after each message. */
      framing?: "octet" | "newline";
      facility?: number;
      appName?: string;
      /** TLS: a CA file for a private CA; certificates are always verified. */
      caFile?: string;
      batchSize?: number;
      flushIntervalMs?: number;
    }
  | {
      type: "google-secops";
      /** The Google SecOps instance (customer) ID. */
      customerId: string;
      /** The log type the events are ingested as; a custom log type needs a parser in Google SecOps. */
      logType: string;
      /** Regional endpoint prefix, e.g. `europe` or `europe-west12`; unset is the US multi-region. */
      region?: string;
      /** Full batchCreate URL, overriding `region`. */
      url?: string;
      /** A service account key; unset, the token comes from the metadata server (Cloud Run, GKE, GCE). */
      credentials?: ServiceAccountKey;
      batchSize?: number;
      flushIntervalMs?: number;
    }
  | {
      type: "sentinel";
      /** The data collection endpoint (or the DCR's own logs ingestion endpoint), e.g. https://dce-x.westeurope-1.ingest.monitor.azure.com */
      endpoint: string;
      /** The data collection rule's immutable ID (dcr-…). */
      dcrImmutableId: string;
      /** The DCR input stream, e.g. Custom-GuardBeeAudit_CL. */
      stream: string;
      /** An Entra ID app registration; unset, the managed identity. */
      credentials?: AzureClientCredentials;
      /** A user-assigned managed identity's client ID. */
      managedIdentityClientId?: string;
      batchSize?: number;
      flushIntervalMs?: number;
    };

const REQUEST_TIMEOUT_MS = 10_000;
const PERMANENT = new Set([400, 401, 403, 404, 413]);
const HOST = os.hostname();

/** blocked / toxic_flow are what a SOC acts on; warn is worth a look; the rest is activity. */
function severity(event: AuditEvent): { cef: number; syslog: number } {
  if (event.type === "blocked" || event.type === "toxic_flow") return { cef: 8, syslog: 4 };
  if (event.type === "warn" || event.type === "approval") return { cef: 5, syslog: 5 };
  return { cef: 3, syslog: 6 };
}

function httpOutcome(status: number, name: string): SendOutcome {
  if (status >= 200 && status < 300) return { ok: true };
  if (PERMANENT.has(status)) return { drop: true, reason: `HTTP ${status}${status === 401 || status === 403 ? ` — check the ${name} credentials` : ""}` };
  return { retry: true };
}

function splunk(config: Extract<ExporterConfig, { type: "splunk" }>, fetchImpl: typeof fetch) {
  return async (events: AuditEvent[]): Promise<SendOutcome> => {
    // HEC takes several events in one body, one JSON object after another
    const body = events
      .map((event) =>
        JSON.stringify({
          time: Date.parse(event.ts) / 1000,
          host: HOST,
          source: "guardbee-proxy",
          sourcetype: config.sourcetype ?? "guardbee:audit",
          ...(config.index ? { index: config.index } : {}),
          event,
        }),
      )
      .join("\n");
    const response = await fetchImpl(config.url, {
      method: "POST",
      headers: { authorization: `Splunk ${config.token}`, "content-type": "application/json" },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return httpOutcome(response.status, "Splunk HEC token");
  };
}

function elastic(config: Extract<ExporterConfig, { type: "elastic" }>, fetchImpl: typeof fetch) {
  const auth = config.apiKey
    ? `ApiKey ${config.apiKey}`
    : config.username
      ? `Basic ${Buffer.from(`${config.username}:${config.password ?? ""}`).toString("base64")}`
      : null;
  return async (events: AuditEvent[]): Promise<SendOutcome> => {
    // create (not index): the hash makes the id, so a retried batch never duplicates
    const body =
      events
        .map((event) =>
          [JSON.stringify({ create: { _index: config.index, ...(event.hash ? { _id: event.hash } : {}) } }), JSON.stringify({ "@timestamp": event.ts, host: { name: HOST }, ...event })].join("\n"),
        )
        .join("\n") + "\n";
    const response = await fetchImpl(`${config.url.replace(/\/$/, "")}/_bulk`, {
      method: "POST",
      headers: { "content-type": "application/x-ndjson", ...(auth ? { authorization: auth } : {}) },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const outcome = httpOutcome(response.status, "Elasticsearch");
    if (!("ok" in outcome)) return outcome;
    // 200 with per-item results: 409 (already there) is fine, 429 means try again
    const result = (await response.json().catch(() => ({}))) as { errors?: boolean; items?: { create?: { status?: number; error?: { type?: string } } }[] };
    if (!result.errors) return outcome;
    const failed = (result.items ?? []).map((item) => item.create).filter((item) => item && item.status !== undefined && item.status >= 300 && item.status !== 409);
    if (failed.length === 0) return outcome;
    if (failed.some((item) => item!.status === 429)) return { retry: true };
    return { drop: true, reason: `bulk item errors (${[...new Set(failed.map((item) => item!.error?.type ?? item!.status))].join(", ")})` };
  };
}

export const SECOPS_SCOPE = "https://www.googleapis.com/auth/malachite-ingestion";

export function secopsUrl(config: Extract<ExporterConfig, { type: "google-secops" }>): string {
  if (config.url) return config.url;
  const host = config.region ? `${config.region}-malachiteingestion-pa.googleapis.com` : "malachiteingestion-pa.googleapis.com";
  return `https://${host}/v2/unstructuredlogentries:batchCreate`;
}

function googleSecops(config: Extract<ExporterConfig, { type: "google-secops" }>, fetchImpl: typeof fetch) {
  const tokens = new GoogleTokenSource(SECOPS_SCOPE, config.credentials, fetchImpl);
  const url = secopsUrl(config);
  return async (events: AuditEvent[]): Promise<SendOutcome> => {
    let token: string;
    try {
      token = await tokens.token();
    } catch (err) {
      if (err instanceof GoogleAuthError) return { drop: true, reason: `${err.message} — check the service account key` };
      return { retry: true };
    }
    // Unstructured entries: the JSON event as log text, parsed into UDM by the log type's parser
    const body = {
      customer_id: config.customerId,
      log_type: config.logType,
      entries: events.map((event) => ({ log_text: JSON.stringify({ host: HOST, source: "guardbee-proxy", ...event }), ts_epoch_microseconds: Date.parse(event.ts) * 1000 })),
    };
    const response = await fetchImpl(url, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    // An expired or revoked token: get a new one and send the batch again
    if (response.status === 401) {
      tokens.invalidate();
      return { retry: true };
    }
    return httpOutcome(response.status, "Google SecOps service account (it needs the Malachite Ingestion role) or customer ID");
  };
}

export const MONITOR_RESOURCE = "https://monitor.azure.com";

/** One row of the Sentinel table: the fields analysts filter on as columns, the whole event as `Event` (dynamic). */
export function toSentinelRecord(event: AuditEvent): Record<string, unknown> {
  const columns: Record<string, unknown> = {
    TimeGenerated: event.ts,
    Computer: HOST,
    EventType: event.type,
    Severity: severity(event).cef,
    Tool: event.tool,
    Upstream: event.upstream,
    UserName: event.user,
    RuleId: event.ruleId,
    Reason: event.reason,
    SessionId: event.sessionId,
    Labels: event.labels,
    PiiHits: event.piiHits,
    EventHash: event.hash,
    Event: event,
  };
  return Object.fromEntries(Object.entries(columns).filter(([, value]) => value !== undefined));
}

export function sentinelUrl(config: Extract<ExporterConfig, { type: "sentinel" }>): string {
  return `${config.endpoint.replace(/\/$/, "")}/dataCollectionRules/${encodeURIComponent(config.dcrImmutableId)}/streams/${encodeURIComponent(config.stream)}?api-version=2023-01-01`;
}

function sentinel(config: Extract<ExporterConfig, { type: "sentinel" }>, fetchImpl: typeof fetch) {
  const tokens = new AzureTokenSource(MONITOR_RESOURCE, config.credentials, config.managedIdentityClientId, fetchImpl);
  const url = sentinelUrl(config);
  return async (events: AuditEvent[]): Promise<SendOutcome> => {
    let token: string;
    try {
      token = await tokens.token();
    } catch (err) {
      if (err instanceof AzureAuthError) return { drop: true, reason: `${err.message} — check the app registration or managed identity` };
      return { retry: true };
    }
    const response = await fetchImpl(url, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(events.map(toSentinelRecord)),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (response.status === 401) {
      tokens.invalidate();
      return { retry: true };
    }
    // 403: the identity lacks Monitoring Metrics Publisher on the DCR; 404: wrong DCR ID or stream
    return httpOutcome(response.status, "Sentinel identity (it needs Monitoring Metrics Publisher on the DCR), DCR ID or stream");
  };
}

// A header field may not span lines: a newline would split the syslog message
const cefHeader = (value: string) => value.replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/[\r\n]+/g, " ");
const cefValue = (value: string) => value.replace(/\\/g, "\\\\").replace(/=/g, "\\=").replace(/\r\n|\r|\n/g, "\\n");

/** ArcSight CEF: the SIEM-native shape most products parse without a custom extractor. */
export function toCef(event: AuditEvent, version: string): string {
  const name = event.reason ? event.reason.slice(0, 120) : `${event.type}${event.tool ? ` ${event.tool}` : ""}`;
  const fields: [string, string | undefined][] = [
    ["rt", String(Date.parse(event.ts))],
    ["act", event.type],
    ["suser", event.user],
    ["cs1Label", event.tool ? "tool" : undefined],
    ["cs1", event.tool],
    ["cs2Label", event.upstream ? "upstream" : undefined],
    ["cs2", event.upstream],
    ["cs3Label", event.ruleId ? "ruleId" : undefined],
    ["cs3", event.ruleId],
    ["cs4Label", event.sessionId ? "sessionId" : undefined],
    ["cs4", event.sessionId],
    ["cs5Label", event.piiHits ? "piiHits" : undefined],
    ["cs5", event.piiHits ? JSON.stringify(event.piiHits) : undefined],
    ["cs6Label", event.labels?.length ? "labels" : undefined],
    ["cs6", event.labels?.join(",")],
    ["flexString1Label", event.judge ? "judgeModel" : undefined],
    ["flexString1", event.judge ? `${event.judge.model}${event.judge.version ? `@${event.judge.version}` : ""}` : undefined],
    ["flexString2Label", event.safety ? "safety" : undefined],
    ["flexString2", event.safety ? `${event.safety.model}: ${event.safety.categories.join(",") || (event.safety.error ? "failed" : "safe")}` : undefined],
    ["msg", event.reason],
    ["externalId", event.hash],
  ];
  const extension = fields
    .filter((field): field is [string, string] => field[1] !== undefined && field[1] !== "")
    .map(([key, value]) => `${key}=${cefValue(value)}`)
    .join(" ");
  return `CEF:0|GuardBee|security-proxy|${cefHeader(version)}|${cefHeader(event.type)}|${cefHeader(name)}|${severity(event).cef}|${extension}`;
}

/** RFC 5424: <PRI>1 TIMESTAMP HOST APP PROCID MSGID - MSG */
export function toSyslog(event: AuditEvent, config: Extract<ExporterConfig, { type: "syslog" }>, version: string): string {
  const facility = config.facility ?? 13; // log audit
  const pri = facility * 8 + severity(event).syslog;
  const message = config.format === "cef" ? toCef(event, version) : JSON.stringify(event);
  return `<${pri}>1 ${event.ts} ${HOST} ${config.appName ?? "guardbee-proxy"} ${process.pid} ${event.type} - ${message}`;
}

function syslog(config: Extract<ExporterConfig, { type: "syslog" }>, version: string) {
  const ca = config.caFile ? fs.readFileSync(config.caFile) : undefined;
  if (config.protocol === "udp") {
    const socket = dgram.createSocket(net.isIPv6(config.host) ? "udp6" : "udp4");
    socket.unref();
    return async (events: AuditEvent[]): Promise<SendOutcome> => {
      for (const event of events) {
        await new Promise<void>((resolve, reject) => socket.send(Buffer.from(toSyslog(event, config, version)), config.port, config.host, (err) => (err ? reject(err) : resolve())));
      }
      return { ok: true };
    };
  }
  // TCP / TLS: one connection per batch, framed so the receiver can split messages
  return (events: AuditEvent[]): Promise<SendOutcome> =>
    new Promise((resolve, reject) => {
      const frame = (message: string) => (config.framing === "newline" ? `${message}\n` : `${Buffer.byteLength(message)} ${message}`);
      const payload = events.map((event) => frame(toSyslog(event, config, version))).join("");
      const onConnect = () => socket.end(payload, () => resolve({ ok: true }));
      const socket =
        config.protocol === "tls"
          ? tls.connect({ host: config.host, port: config.port, servername: net.isIP(config.host) ? undefined : config.host, ...(ca ? { ca } : {}) }, onConnect)
          : net.connect({ host: config.host, port: config.port }, onConnect);
      socket.setTimeout(REQUEST_TIMEOUT_MS, () => socket.destroy(new Error("syslog connection timed out")));
      socket.on("error", reject);
    });
}

/** One SIEM destination with its own queue. */
export class Exporter {
  private readonly queue: BatchQueue;

  constructor(config: ExporterConfig, options: { version?: string; fetchImpl?: typeof fetch } = {}) {
    const fetchImpl = options.fetchImpl ?? fetch;
    const send =
      config.type === "splunk"
        ? splunk(config, fetchImpl)
        : config.type === "elastic"
          ? elastic(config, fetchImpl)
          : config.type === "google-secops"
            ? googleSecops(config, fetchImpl)
            : config.type === "sentinel"
              ? sentinel(config, fetchImpl)
              : syslog(config, options.version ?? "1");
    this.queue = new BatchQueue(
      { name: config.type, ...(config.batchSize ? { batchSize: config.batchSize } : {}), ...(config.flushIntervalMs ? { flushIntervalMs: config.flushIntervalMs } : {}) },
      send,
    );
  }

  push(event: AuditEvent): void {
    this.queue.push(event);
  }

  get pending(): number {
    return this.queue.pending;
  }

  flush(): Promise<void> {
    return this.queue.flush();
  }

  close(): Promise<void> {
    return this.queue.close();
  }
}
