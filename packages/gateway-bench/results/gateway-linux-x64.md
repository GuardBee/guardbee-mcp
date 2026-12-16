# Gateway overhead benchmark

2026-12-16. `@guardbee/mcp-security-proxy` 1.53.0, Node v22.23.5, Linux 7.0.0-1020-azure x64, INTEL(R) XEON(R) PLATINUM 8573C (4 cores, 16 GiB). 2000 measured calls per row after 200 warm-up calls. Gateway config: defaults (masking, injection scan, poisoning scan, audit log to a file). See [README](../README.md) for the method and the limitations.

## `echo`: a short clean argument and result

| Path | p50 ms | p95 ms | p99 ms | Added p50 / p95 / p99 ms | Calls/s | CPU ms/call | RSS MiB idle / peak | $ per 1M calls |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| direct, stdio | 0.15 | 0.31 | 0.45 | – | 6071 | 0.14 | 106 / 123 | – |
| gateway, stdio | 1.20 | 2.07 | 3.98 | +1.05 / +1.75 / +3.53 | 726 | 1.30 | 122 / 135 | $0.023 |
| gateway, Streamable HTTP, 1 session | 2.16 | 3.49 | 5.46 | +2.01 / +3.17 / +5.02 | 425 | 1.86 | 128 / 153 | $0.034 |
| gateway, Streamable HTTP, 8 sessions | 9.40 | 14.3 | 19.4 | +9.25 / +14.0 / +18.9 | 810 | 1.54 | 126 / 153 | $0.028 |

## `document`: a 4 KB result with personal data that the gateway masks

| Path | p50 ms | p95 ms | p99 ms | Added p50 / p95 / p99 ms | Calls/s | CPU ms/call | RSS MiB idle / peak | $ per 1M calls |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| direct, stdio | 0.11 | 0.28 | 0.43 | – | 7108 | 0.14 | 91 / 109 | – |
| gateway, stdio | 4.22 | 7.94 | 8.49 | +4.11 / +7.66 / +8.06 | 217 | 4.58 | 130 / 150 | $0.082 |
| gateway, Streamable HTTP, 1 session | 5.11 | 8.57 | 8.91 | +5.00 / +8.29 / +8.47 | 182 | 5.13 | 136 / 168 | $0.092 |
| gateway, Streamable HTTP, 8 sessions | 34.8 | 45.3 | 51.4 | +34.7 / +45.0 / +50.9 | 227 | 4.75 | 137 / 174 | $0.085 |

## `injected`: a result with a prompt injection that the gateway refuses

| Path | p50 ms | p95 ms | p99 ms | Added p50 / p95 / p99 ms | Calls/s | CPU ms/call | RSS MiB idle / peak | $ per 1M calls |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| direct, stdio | 0.09 | 0.21 | 0.31 | – | 9135 | 0.13 | 90 / 107 | – |
| gateway, stdio | 0.92 | 1.62 | 2.97 | +0.83 / +1.41 / +2.66 | 938 | 1.02 | 120 / 132 | $0.018 |
| gateway, Streamable HTTP, 1 session | 1.76 | 2.86 | 4.36 | +1.67 / +2.65 / +4.05 | 522 | 1.63 | 127 / 153 | $0.029 |
| gateway, Streamable HTTP, 8 sessions | 7.94 | 11.5 | 17.1 | +7.86 / +11.3 / +16.8 | 972 | 1.33 | 126 / 152 | $0.024 |

Added latency is the gateway row's percentile minus the direct row's percentile, not a percentile of per-call differences. CPU and memory are the process the client talks to: the gateway (its MCP server is a separate process and not counted), or the server itself when direct. The cost is gateway CPU time only, at $0.000018 per vCPU-second (Cloud Run instance-based billing, Tier 1 regions, list price); memory, requests and idle time are not in it.
