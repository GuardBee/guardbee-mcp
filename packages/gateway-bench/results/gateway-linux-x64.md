# Gateway overhead benchmark

2026-12-16. `@guardbee/mcp-security-proxy` 1.53.1, Node v22.23.5, Linux 7.0.0-1020-azure x64, AMD EPYC 7763 64-Core Processor (4 cores, 16 GiB). 2000 measured calls per row after 200 warm-up calls. Gateway config: defaults (masking, injection scan, poisoning scan, audit log to a file). See [README](../README.md) for the method and the limitations.

## `echo`: a short clean argument and result

| Path | p50 ms | p95 ms | p99 ms | Added p50 / p95 / p99 ms | Calls/s | CPU ms/call | RSS MiB idle / peak | $ per 1M calls |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| direct, stdio | 0.25 | 0.35 | 0.42 | – | 3843 | 0.20 | 105 / 122 | – |
| gateway, stdio | 1.26 | 1.82 | 3.29 | +1.01 / +1.47 / +2.87 | 737 | 1.26 | 123 / 134 | $0.023 |
| gateway, Streamable HTTP, 1 session | 1.92 | 3.08 | 4.98 | +1.67 / +2.73 / +4.56 | 477 | 1.72 | 129 / 154 | $0.031 |
| gateway, Streamable HTTP, 8 sessions | 9.32 | 15.1 | 19.7 | +9.07 / +14.7 / +19.3 | 809 | 1.51 | 130 / 155 | $0.027 |

## `document`: a 4 KB result with personal data that the gateway masks

| Path | p50 ms | p95 ms | p99 ms | Added p50 / p95 / p99 ms | Calls/s | CPU ms/call | RSS MiB idle / peak | $ per 1M calls |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| direct, stdio | 0.20 | 0.33 | 0.42 | – | 4506 | 0.20 | 90 / 108 | – |
| gateway, stdio | 3.44 | 5.31 | 5.80 | +3.24 / +4.97 / +5.38 | 275 | 3.55 | 128 / 148 | $0.064 |
| gateway, Streamable HTTP, 1 session | 4.13 | 5.89 | 6.70 | +3.93 / +5.56 / +6.27 | 230 | 4.04 | 134 / 167 | $0.073 |
| gateway, Streamable HTTP, 8 sessions | 27.9 | 36.2 | 41.6 | +27.7 / +35.9 / +41.2 | 283 | 3.93 | 134 / 172 | $0.071 |

## `injected`: a result with a prompt injection that the gateway refuses

| Path | p50 ms | p95 ms | p99 ms | Added p50 / p95 / p99 ms | Calls/s | CPU ms/call | RSS MiB idle / peak | $ per 1M calls |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| direct, stdio | 0.16 | 0.29 | 0.36 | – | 5513 | 0.18 | 91 / 108 | – |
| gateway, stdio | 1.08 | 1.52 | 2.65 | +0.92 / +1.23 / +2.29 | 872 | 1.09 | 118 / 131 | $0.020 |
| gateway, Streamable HTTP, 1 session | 1.64 | 2.46 | 4.01 | +1.48 / +2.18 / +3.64 | 559 | 1.53 | 125 / 150 | $0.028 |
| gateway, Streamable HTTP, 8 sessions | 7.85 | 12.4 | 19.2 | +7.69 / +12.1 / +18.8 | 966 | 1.33 | 127 / 156 | $0.024 |

Added latency is the gateway row's percentile minus the direct row's percentile, not a percentile of per-call differences. CPU and memory are the process the client talks to: the gateway (its MCP server is a separate process and not counted), or the server itself when direct. The cost is gateway CPU time only, at $0.000018 per vCPU-second (Cloud Run instance-based billing, Tier 1 regions, list price); memory, requests and idle time are not in it.
