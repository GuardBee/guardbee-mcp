# Gateway overhead benchmark

2026-12-16. `@guardbee/mcp-security-proxy` 1.53.1, Node v23.11.0, Darwin 25.6.0 arm64, Apple M1 Max (10 cores, 32 GiB). 2000 measured calls per row after 200 warm-up calls. Gateway config: defaults (masking, injection scan, poisoning scan, audit log to a file). See [README](../README.md) for the method and the limitations.

## `echo`: a short clean argument and result

| Path | p50 ms | p95 ms | p99 ms | Added p50 / p95 / p99 ms | Calls/s | CPU ms/call | RSS MiB idle / peak | $ per 1M calls |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| direct, stdio | 0.05 | 0.10 | 0.18 | – | 15631 | 0.05 | 111 / 128 | – |
| gateway, stdio | 0.40 | 0.71 | 1.47 | +0.35 / +0.61 / +1.30 | 2159 | 0.42 | 112 / 136 | $0.008 |
| gateway, Streamable HTTP, 1 session | 0.81 | 1.40 | 3.92 | +0.76 / +1.30 / +3.74 | 1074 | 0.69 | 118 / 151 | $0.012 |
| gateway, Streamable HTTP, 8 sessions | 2.54 | 5.21 | 6.56 | +2.49 / +5.11 / +6.38 | 2798 | 0.48 | 118 / 153 | $0.009 |

## `document`: a 4 KB result with personal data that the gateway masks

| Path | p50 ms | p95 ms | p99 ms | Added p50 / p95 / p99 ms | Calls/s | CPU ms/call | RSS MiB idle / peak | $ per 1M calls |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| direct, stdio | 0.06 | 0.08 | 0.15 | – | 14798 | 0.06 | 109 / 127 | – |
| gateway, stdio | 2.05 | 3.43 | 4.75 | +1.99 / +3.35 / +4.60 | 444 | 2.14 | 116 / 152 | $0.039 |
| gateway, Streamable HTTP, 1 session | 2.59 | 3.91 | 5.63 | +2.53 / +3.83 / +5.48 | 356 | 2.51 | 124 / 153 | $0.045 |
| gateway, Streamable HTTP, 8 sessions | 16.0 | 21.1 | 23.4 | +15.9 / +21.0 / +23.3 | 489 | 2.21 | 126 / 172 | $0.040 |

## `injected`: a result with a prompt injection that the gateway refuses

| Path | p50 ms | p95 ms | p99 ms | Added p50 / p95 / p99 ms | Calls/s | CPU ms/call | RSS MiB idle / peak | $ per 1M calls |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| direct, stdio | 0.05 | 0.08 | 0.14 | – | 17590 | 0.05 | 111 / 129 | – |
| gateway, stdio | 0.33 | 0.73 | 3.23 | +0.28 / +0.65 / +3.09 | 2330 | 0.38 | 112 / 136 | $0.007 |
| gateway, Streamable HTTP, 1 session | 0.66 | 1.17 | 3.64 | +0.61 / +1.09 / +3.50 | 1315 | 0.57 | 117 / 167 | $0.010 |
| gateway, Streamable HTTP, 8 sessions | 2.06 | 4.88 | 6.19 | +2.02 / +4.80 / +6.04 | 3375 | 0.42 | 118 / 152 | $0.008 |

Added latency is the gateway row's percentile minus the direct row's percentile, not a percentile of per-call differences. CPU and memory are the process the client talks to: the gateway (its MCP server is a separate process and not counted), or the server itself when direct. The cost is gateway CPU time only, at $0.000018 per vCPU-second (Cloud Run instance-based billing, Tier 1 regions, list price); memory, requests and idle time are not in it.
