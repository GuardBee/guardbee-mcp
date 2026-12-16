# Gateway overhead benchmark

2026-12-16. `@guardbee/mcp-security-proxy` 1.53.0, Node v23.11.0, Darwin 25.6.0 arm64, Apple M1 Max (10 cores, 32 GiB). 2000 measured calls per row after 200 warm-up calls. Gateway config: defaults (masking, injection scan, poisoning scan, audit log to a file). See [README](../README.md) for the method and the limitations.

## `echo`: a short clean argument and result

| Path | p50 ms | p95 ms | p99 ms | Added p50 / p95 / p99 ms | Calls/s | CPU ms/call | RSS MiB idle / peak | $ per 1M calls |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| direct, stdio | 0.05 | 0.10 | 0.16 | – | 16715 | 0.05 | 109 / 127 | – |
| gateway, stdio | 0.40 | 0.72 | 1.28 | +0.35 / +0.62 / +1.12 | 2153 | 0.42 | 111 / 133 | $0.008 |
| gateway, Streamable HTTP, 1 session | 0.81 | 1.36 | 3.87 | +0.77 / +1.27 / +3.71 | 1077 | 0.70 | 116 / 151 | $0.013 |
| gateway, Streamable HTTP, 8 sessions | 2.75 | 5.41 | 7.55 | +2.71 / +5.32 / +7.39 | 2632 | 0.51 | 119 / 153 | $0.009 |

## `document`: a 4 KB result with personal data that the gateway masks

| Path | p50 ms | p95 ms | p99 ms | Added p50 / p95 / p99 ms | Calls/s | CPU ms/call | RSS MiB idle / peak | $ per 1M calls |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| direct, stdio | 0.06 | 0.09 | 0.14 | – | 13875 | 0.06 | 115 / 133 | – |
| gateway, stdio | 2.88 | 4.67 | 5.90 | +2.81 / +4.58 / +5.76 | 317 | 3.02 | 120 / 153 | $0.054 |
| gateway, Streamable HTTP, 1 session | 3.40 | 5.11 | 6.62 | +3.33 / +5.02 / +6.48 | 273 | 3.33 | 127 / 155 | $0.060 |
| gateway, Streamable HTTP, 8 sessions | 22.7 | 29.9 | 33.3 | +22.6 / +29.8 / +33.2 | 343 | 3.12 | 125 / 162 | $0.056 |

## `injected`: a result with a prompt injection that the gateway refuses

| Path | p50 ms | p95 ms | p99 ms | Added p50 / p95 / p99 ms | Calls/s | CPU ms/call | RSS MiB idle / peak | $ per 1M calls |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| direct, stdio | 0.04 | 0.07 | 0.11 | – | 19266 | 0.04 | 113 / 131 | – |
| gateway, stdio | 0.32 | 0.52 | 0.95 | +0.28 / +0.46 / +0.83 | 2673 | 0.34 | 111 / 133 | $0.006 |
| gateway, Streamable HTTP, 1 session | 0.67 | 1.13 | 3.73 | +0.62 / +1.06 / +3.61 | 1308 | 0.59 | 117 / 167 | $0.011 |
| gateway, Streamable HTTP, 8 sessions | 2.05 | 4.50 | 6.47 | +2.00 / +4.44 / +6.36 | 3379 | 0.41 | 118 / 153 | $0.007 |

Added latency is the gateway row's percentile minus the direct row's percentile, not a percentile of per-call differences. CPU and memory are the process the client talks to: the gateway (its MCP server is a separate process and not counted), or the server itself when direct. The cost is gateway CPU time only, at $0.000018 per vCPU-second (Cloud Run instance-based billing, Tier 1 regions, list price); memory, requests and idle time are not in it.
