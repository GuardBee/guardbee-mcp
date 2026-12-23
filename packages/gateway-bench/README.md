# Gateway overhead benchmark

Measures how much time and computing power it costs to put [`@guardbee/mcp-security-proxy`](../security-proxy) in front of an MCP server. In short: a small call takes about 0.4 ms longer, and a 4 KB answer that must be masked about 2 ms longer, on an Apple M1 Max.

p50, p95 and p99 are the times that 50%, 95% and 99% of the calls stay under. How well the gateway detects attacks is measured separately, in [`pii-bench`](../pii-bench), [`injection-bench`](../injection-bench) and [`mcp-bench`](../mcp-bench).

This package is not on npm. Run it from the repository:

```bash
pnpm turbo run build --filter @guardbee/mcp-security-proxy
pnpm --filter @guardbee/gateway-bench bench                        # 2000 calls per row, HTTP with 1 and 8 sessions
pnpm --filter @guardbee/gateway-bench bench -- --calls 5000 --concurrency 1,4,16
pnpm --filter @guardbee/gateway-bench bench -- --proxy /path/to/node_modules/@guardbee/mcp-security-proxy/dist/cli.js   # a published version
pnpm --filter @guardbee/gateway-bench bench -- --config-extra my-settings.yaml   # top-level YAML added to the gateway config
```

A run writes `results/gateway-<platform>-<arch>.json` and `.md`, and stops with an error if a gateway row did not mask the document or did not refuse the injected result, so it never reports the speed of a gateway that did nothing.

## Method

- **The same MCP server on every path.** [`src/upstream.ts`](src/upstream.ts) is a stdio MCP server with three tools that return fixed payloads ([`src/payloads.ts`](src/payloads.ts)). The client is the official MCP TypeScript SDK.
- **Paths.** `direct`: the client starts the server and calls it over stdio. `gateway, stdio`: the client starts the gateway, which starts the server. `gateway, Streamable HTTP`: the gateway listens on 127.0.0.1 and the client opens 1 or more sessions; each session calls sequentially, sessions run concurrently.
- **Workloads.** `echo`: a short clean argument and result. `document`: a 4 KB Turkish support ticket with a TC Kimlik No, an IBAN and an e-mail address, which the gateway masks. `injected`: a page with a prompt injection, which the gateway refuses.
- **Gateway config.** The defaults (PII and secret masking, injection scan of results, poisoning scan of `tools/list`, the toxic-flow check, a hash-chained audit log written to a file), no classifier model, no LLM judge. `--config-extra` measures other settings; say which when you publish numbers.
- **Measured.** Warm-up calls first (200 by default), then the measured calls. Latency is wall time per `tools/call` at the client (`performance.now()`), percentiles by nearest rank. CPU time is read from the OS (`/proc/<pid>/stat` on Linux, `ps` elsewhere) before and after the measured calls, for the process the client talks to. Memory is its resident set, sampled every 50 ms.
- **Added latency** is the gateway row's percentile minus the direct row's percentile.
- **Cost** is the gateway's CPU time per call at a vCPU-second price (`--vcpu-second-price`, default $0.000018, Cloud Run instance-based billing, Tier 1, list price, December 2026). Memory, requests and idle instances are not in it; for a monthly figure see [`deploy/gcp`](../../deploy/gcp/README.md#costs).
- **Sandboxed.** Each run gets its own home directory, so pins, caches and the audit log never touch yours.

## Results

[`results/`](results) holds one file per machine. Apple M1 Max, Node 23, gateway 1.53.1 (the published package), 2000 calls per row ([full table](results/gateway-darwin-arm64.md)); repeated runs on the same machine were within 5% on every median, while single p99 values move more:

| Workload | Added p50 / p95 / p99, stdio | Gateway CPU per call | Calls/s, one process (HTTP, 8 sessions) | Peak RSS |
| --- | --- | --- | --- | --- |
| `echo` | +0.35 / +0.61 / +1.30 ms | 0.42 ms | 2798 | 153 MiB |
| `document` (4 KB, masked) | +1.99 / +3.35 / +4.60 ms | 2.14 ms | 489 | 172 MiB |
| `injected` (refused) | +0.28 / +0.65 / +3.09 ms | 0.38 ms | 3375 | 152 MiB |

On a GitHub-hosted runner (AMD EPYC 7763, 4 vCPUs, shared; Node 22; gateway 1.53.1; [full table](results/gateway-linux-x64.md)) the numbers are two to three times higher: `echo` +1.01 / +1.47 / +2.87 ms, `document` +3.24 / +4.97 / +5.38 ms and 283 calls/s, `injected` +0.92 / +1.23 / +2.29 ms. GitHub assigns different CPUs to different runs (an earlier run got an Intel Xeon Platinum 8573C), so compare runner tables only when the CPU line matches. Size a deployment from runs on your own hardware.

**It already found a fix.** Profiling this workload showed the session's data fingerprints scanning every result for personal data a second time; 1.53.1 reuses the masker's findings: CPU per masked 4 KB call went from 3.02 to 2.14 ms and calls per second from 343 to 489.

What this shows:
- **Calls with small payloads cost well under a millisecond.** Refusing an injected result is no slower than passing a clean one.
- **Masking is the expensive part, and it grows with the size of the result.** A 4 KB result with personal data costs about 2 ms of CPU. The gateway runs its checks on one thread, so one process serves about 490 such calls per second; past that, calls queue (p50 about 16 ms with 8 concurrent sessions). Run more replicas (see [`deploy/enterprise`](../../deploy/enterprise)) when the traffic is mostly large results.
- **Compute cost is small next to the instance.** At list price, a million masked 4 KB calls is about $0.04 of CPU; the always-on instance (about $47 a month on Cloud Run) is the real cost.

## Limitations

- **One machine per file.** Numbers depend on the CPU, the OS and Node; compare rows from the same file only. CI runs the benchmark on a GitHub-hosted Linux runner (the `gateway-bench` workflow); shared runners are noisy, so treat their p99 as an upper bound.
- **The server is trivial.** Direct calls take about 0.05 ms, so the added latency is close to the gateway's total. Real MCP servers take milliseconds to seconds, and the gateway's share is smaller.
- **Loopback only.** No network between client, gateway and server; a real deployment adds its own network latency on both sides.
- **The defaults only.** The classifier model, the NER name model, the LLM judge, Redis-backed quotas and the remote exporters each add their own cost and are not in these rows. Measure them with `--config-extra`.
- **CPU time of the gateway process only.** The MCP server it starts is a separate process and is not counted.
- **Vendor-run.** GuardBee wrote and ran this. The harness, the payloads and the config are here so anyone can rerun it; independent runs are welcome as PRs to `results/`.
