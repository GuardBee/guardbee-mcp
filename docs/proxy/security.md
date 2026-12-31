# Defaults and hardening

**🇬🇧 English** | [🇹🇷 Türkçe](tr/security.md)

[← GuardBee MCP Security Proxy](../../packages/security-proxy/README.md)

What the defaults do, how to make them stricter, how the gateway can be bypassed, and what happens when something is down.

- [Default Security Profile](#default-security-profile)
- [Bypass and Resilience](#bypass-and-resilience)

## Default Security Profile

The defaults block what the rules are sure about and keep working when a dependency is down. Know what that means before you rely on them; the full coverage, by transport, OS and language, is in the [capability matrix](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/capability-matrix.md).

**What each injection mode catches** (F1 on the held-out split of [`injection-bench`](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/injection-bench), Turkish / English):

| Mode | Turn on with | F1 TR / EN | False positives TR / EN | Added latency |
|---|---|---|---|---|
| Rules only (default) | nothing | 28.6 / 20.9 (recall 17% / 12%) | 0.0% / 0.0% | ~0.03 ms |
| Rules + classifier | `classifier: {}`, with `@guardbee/injection-model` installed next to the proxy and `guardbee-injection-model download` run once | 91.6 / 90.4 | 2.8% / 3.4% | ~8 ms on CPU |
| Rules + LLM judge | `judge:` with a model you run | 89.6 / 90.8 (`qwen2.5:7b`) | 5.3% / 6.0% | ~1 s mean, ~2 s p95, plus the model's cost |

Rules alone are precise but miss most paraphrased attacks: for anything that reads untrusted content, add the judge. The classifier can only warn for now. **Known problem in 0.2.0:** the model takes many short, ordinary texts (tool arguments, file names, everyday sentences) for attacks, which this benchmark does not contain. Do not block with it yet: use `blockAt: 1` and `apply: [results, resources]`.

**Security-critical defaults** and how to harden each:

| Setting | Default | Why | Hardened |
|---|---|---|---|
| Build provenance | `provenance.mode: warn`: unsigned packages start, logged | many servers publish without provenance | `require` (`profile: strict`), and pin versions |
| Prompt-injection detection | rules only | no model to download | `classifier:` (see above) |
| Classifier / judge unreachable or slow | `onError: open`: the rules' verdict stands | a call is never refused for a missing sidecar | `onError: closed` (`profile: strict`) |
| Redis down (`state.backend: redis`) | `onError: local`: each replica counts alone | quotas keep working, per replica | `fail-closed` (`profile: strict`) refuses calls that have a quota or budget |
| Coding-agent hook error (bad config, crash) | fail-open: the agent's tool runs | a broken hook never stops the agent | `guardbee-hook install --fail-closed` |
| Tools no rule names | `defaults.action: allow` | rules list what to stop | `approve` or `block` with `allow` rules for read-only tools |
| Tool definition changed | persisted pins, `onChange: approve` (the person decides) | an update is often legitimate | `onChange: block`, re-approve with `pins approve` |
| Legacy SSE servers | moved behind the proxy by `init` (`transport: sse`), full policy | older servers still serve SSE only | move them to their Streamable HTTP `/mcp` endpoint when they have one |
| Sandbox | off; `network: open` once a sandbox is set | servers need their usual files | `init --sandbox`, `network: none` or `allowlist` |
| HTTP listener | `127.0.0.1`; any other host needs API keys or OIDC (enforced) | – | OIDC with groups, TLS at the load balancer |
| Audit payloads | hashes of arguments, no results | the log should not become a copy of the data | keep `includePayloads: false` |

Masking, the injection rules, tool-poisoning and credential-egress checks, and the lethal-trifecta block (`taint.mode: strict`) are on and blocking by default.

**`profile: strict`** sets the hardened values marked above in one line: `provenance.mode: require`, and `onError` closed for `state`, `classifier` and `judge` when those sections are present. It only fills what the file leaves out, so a value you write still wins. The hook's fail mode is a flag on the hook command, because it has to hold when the config cannot be read. [`examples/proxy/strict.yaml`](https://github.com/GuardBee/guardbee-mcp/blob/main/examples/proxy/strict.yaml) adds approval by default, blocked definition drift and the classifier.

```yaml
version: 1
profile: strict
```

**Audit log storage.** The log is hash-chained: `guardbee-proxy verify-audit` shows any line that was changed, removed or reordered. That makes tampering visible; it does not prevent it, since whoever can write the file can rewrite all of it. For evidence that holds up, send the events off the host as they happen and keep them where they cannot be rewritten:

- an `audit.exporters` destination (Splunk, Elasticsearch, syslog over TLS, Google SecOps, Microsoft Sentinel) or `audit.dashboard`, so a copy leaves the machine within seconds;
- write-once storage for the file or the SIEM's archive: S3 Object Lock in compliance mode, Azure immutable blob storage, or GCS bucket lock, with a retention period your policy sets;
- `verify-audit` on a schedule, and signed reports (`guardbee-proxy report --key`) for what you hand to an auditor.

**Rotation and retention (`audit.rotation`, file sink).** The live file is renamed `audit.<UTC timestamp>.jsonl` when the next event would pass `maxBytes` (at least 1 MiB) or, with `daily: true`, on the first event of a new UTC day; `retainDays` deletes rotated files older than that, at start, at each rotation and every hour. The live file is never deleted, nor any file whose name is not `<name>.<timestamp>.jsonl` next to it. The hash chain runs on across files: check them together, oldest first, with `guardbee-proxy verify-audit audit.*.jsonl audit.jsonl`. After retention has deleted the beginning, `--continued` accepts the first remaining event's `prevHash` and prints it, so you can match it against the copy in your SIEM or archive. On start the gateway reads only the end of the log to continue the chain.

```yaml
audit:
  sink: file
  filePath: /var/log/guardbee/audit.jsonl
  rotation: { maxBytes: 104857600, daily: true, retainDays: 180 }   # EU AI Act Art. 26(6): at least six months
```

## Bypass and Resilience

The gateway only protects calls that go through it. These are the ways around it, how each one shows up and how to close it; each is covered by a test (`approval-replay`, `bypass-visibility`, `isolation`, `secret-leakage`, `batch-queue`, `redis-counters`).

**Ways around the gateway**

| Bypass | How it shows up | How to close it |
|---|---|---|
| A server left in the client config by `init` (disabled, below `--min-grade`) | `init` writes it to the audit log (`ruleId: bypass:unprotected`); `guardbee-proxy report` lists the latest run's servers under *MCP servers outside the proxy* until an `init` run leaves nothing out | enable it in the client config and run `init --force` again, or remove it |
| A server added next to the gateway later, by hand or by a tool's installer | `npx @guardbee/mcp-config-auditor scan <client config>` reports `proxy_bypass` (high, MCP09); `discover --allowlist` across machines ([FLEET.md](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/FLEET.md)) | run the scan in CI or from MDM; keep the allowlist to the gateway entry only |
| Someone calls a remote upstream directly, without the gateway | nothing the gateway can see | give the upstream credential only to the gateway: `upstreams.<name>.auth` token exchange or per-user OAuth (the caller's own token is never forwarded; tested), or a static header kept in `guardbee-proxy.yaml` (mode 0600), not in client configs; reach the upstream only from the gateway's network (firewall, Kubernetes NetworkPolicy, the upstream's IP allowlist) |
| A stdio server reaches the network itself | `network:*` audit events with `network: allowlist` | `sandbox.network: none` or `allowlist` |
| A coding agent's own shell, file and web tools | not MCP calls | `guardbee-hook install` (`--fail-closed` to refuse when the hook cannot run) |

**Approvals.** An answer counts only for the call it was asked for: same tool, server, reason and arguments. Over 2026-07-28 the answer comes back in a signed `requestState` bound to the user and context; each state is accepted **once** (a replayed state and answer are refused with `-32602`), in the process always and across replicas when `state.backend: redis` is shared, so set `listen.stateKeyEnv` on every replica. With Redis down and `state.onError: fail-closed`, approval rounds are refused too; with `local` or `fail-open`, each replica still refuses a state it has seen.

**Users and contexts.** Over HTTP each user and `X-GuardBee-Context` value has its own taint, PII tokens, pins and anomaly counters: two users using the same context name get two contexts. Tokens for another audience or issuer, expired ones and another user's token on an existing session are refused.

**When a dependency is down**

| Down | Calls | Audit | Setting |
|---|---|---|---|
| Redis (`state`) | `local`: counted per replica; `fail-open`: uncounted; `fail-closed`: calls with a quota or budget refused | `state:unavailable`, `state:recovered` | `state.onError` |
| SIEM exporter or the dashboard | never wait for it | events queue (up to 10,000 per destination, oldest dropped first); a warning on stderr when the queue overflows and, on recovery, how many were dropped; the local log keeps everything | `audit.exporters`, `audit.dashboard` |
| OIDC provider (JWKS) or LDAP | refused: a token that cannot be checked is not accepted; LDAP `onError: deny` (default) | – | `listen.oidc`, `listen.ldap.onError` |
| Classifier or judge | `open`: the rules' verdict stands; `closed`: the classifier refuses the text, the judge refuses what the rules warned about | the reason says *classifier unavailable* or *judge unavailable* | `classifier.onError`, `judge.onError` |

**Secrets.** Credentials do not leave through the gateway's own outputs: tool results and upstream error messages are masked before the agent or a trace sees them; the audit log stores a hash of the arguments by default, and with `includePayloads: true` it keeps personal data but masks credentials; `init` writes `guardbee-proxy.yaml` and the client config backup with mode 0600 and takes the tokens out of the client config. Signed approval state is readable by the client (signed, not encrypted) and holds only hashes and answers, never arguments.
