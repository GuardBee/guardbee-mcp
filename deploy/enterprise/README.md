# Enterprise reference deployment

The GuardBee MCP gateway the way an enterprise runs it, in one `docker compose` you can start, test and take apart:

| Service | Stands in for | What it shows |
|---|---|---|
| `keycloak` | your identity provider (Okta, Entra ID, Google…) | OIDC users and groups (`listen.oidc`) |
| `gateway-a`, `gateway-b` | the gateway pods | two replicas of `@guardbee/mcp-security-proxy` 1.48.1, read-only root filesystem, no capabilities |
| `redis` | your managed Redis | quotas, LLM budgets and approval replay protection shared by the replicas (`state`) |
| `lb` | your load balancer | HAProxy that keeps each MCP session on its replica |
| `everything` | your MCP servers | the MCP reference server, behind the gateway |
| `siem` | Splunk, Elastic, Google SecOps, Microsoft Sentinel | audit events exported over syslog (`audit.exporters`) |

The gateway configuration is [`gateway.yaml`](gateway.yaml); the Kubernetes version of the same setup is the Helm chart with [`values-enterprise.yaml`](../../charts/guardbee-gateway/values-enterprise.yaml) and [`examples/proxy/enterprise.yaml`](../../examples/proxy/enterprise.yaml).

## Run it

```bash
cd deploy/enterprise
cp .env.example .env          # replace every value: openssl rand -hex 32
docker compose up -d --build --wait
docker compose --profile test run --rm smoke
docker compose down -v        # when done
```

The quota check uses up `alice`'s hourly echo quota: to run `smoke` again within the hour, reset the counters first with `docker compose restart redis` (Redis keeps no data on disk here).

The gateway listens on `http://127.0.0.1:8787/mcp`. The evaluation users are `alice` (group `engineers`) and `bob` (group `contractors`), with the passwords in `keycloak/realm-guardbee.json`; get a token with the password grant on the `guardbee-cli` client. They exist for this evaluation only.

## What is tested

`smoke` checks, end to end through the load balancer:

| # | Check |
|---|---|
| 1 | A request without a token gets `401` with a `WWW-Authenticate: Bearer` challenge |
| 2 | An OIDC user lists the upstream's tools, namespaced (`everything__echo`) |
| 3 | A TC Kimlik number and an e-mail address in a tool result are masked before the client sees them |
| 4 | A group rule from the identity provider: `contractors` are refused `everything__get-env`, `engineers` are not |
| 5 | A per-user quota counted across both replicas through Redis: the 6th call is refused for the quota |
| 6 | Sessions are spread over both replicas, and a session keeps reaching its replica |
| 7 | The SIEM receives the refusals (group rule, quota), every event carries its hash, and no tool arguments are exported |

Failure behaviour, tested by stopping containers while the stack runs:

| Failure | Behaviour |
|---|---|
| Redis down, `onError: fail-closed` | calls with a quota are refused (`quota not checked: shared counters unavailable`); calls without one go through; the outage is an audit event (`state:unavailable`) |
| Redis back | quotas count again, no restart needed |
| One gateway replica down | HAProxy sends new sessions to the other replica (`option redispatch`, health checks every 2s); sessions that lived on the stopped replica must be re-initialized by the client |
| Gateway cannot write its home directory | it refuses to start and says what to mount (1.48.1 and later; before, `tools/list` failed with `ENOENT`) |

## Documented, not tested here

These are part of the gateway and documented in its [README](../../packages/security-proxy/README.md), but this stack does not exercise them, because they need a service outside it:

- policy and approvals from the GuardBee dashboard (`policy.source: dashboard`, `approval.channels: [dashboard]`);
- LDAP / Active Directory groups (`listen.ldap`);
- build-provenance checks of stdio packages (`provenance`) and the reviewed lock file (`lock`);
- the Google SecOps, Microsoft Sentinel, Splunk and Elasticsearch exporters against the real services (covered by unit tests with the services' API shapes);
- OpenTelemetry trace export.

## Sessions and load balancing

An MCP 2025-era session lives on one replica: the replica that answers `initialize` creates it and returns `Mcp-Session-Id`. The load balancer has to learn that id from the response and route every later request carrying it to the same replica. [`haproxy.cfg`](haproxy.cfg) does this with a stick table (`stick store-response res.hdr(mcp-session-id)`). Hashing the request header alone (nginx `hash $http_mcp_session_id`, ingress-nginx `upstream-hash-by`) does not work: `initialize` carries no id yet, so the session is created on one replica and its later requests are hashed to another; in our test 6 of 10 sessions broke that way. Envoy's header-based stateful sessions also work, and MCP 2026-07-28 clients need no affinity at all.

## Hardening checklist for production

Identity and access
- [ ] `listen.oidc` points at your identity provider over `https://`, with an `audience` only the gateway accepts.
- [ ] No `listen.apiKeys` alongside OIDC unless a service account needs one; rotate any you keep.
- [ ] Several tenants: one gateway (Helm release, namespace) per tenant, each with `tenant.id`, and `tenant.claim` when they share an identity provider's issuer.
- [ ] Group rules for who may call which tools; `approve` for destructive and egress tools.

Secrets
- [ ] Secrets come from a secret manager (`secret.existingSecret` in Helm, or Docker secrets), never from the config file.
- [ ] `GUARDBEE_STATE_KEY` is at least 32 random bytes, the same on every replica, and rotated with a rolling restart.

State and replicas
- [ ] `state.url` uses `rediss://` (TLS) and a password; Redis is not reachable from outside the cluster.
- [ ] `state.onError: fail-closed` where a quota or budget must never be exceeded, `local` where availability matters more.
- [ ] The load balancer learns `Mcp-Session-Id` from the response (see above), with health checks on `/healthz`.
- [ ] A reviewed `guardbee-lock.json` (`lock`) so every replica trusts the same tool definitions from the first call.

Runtime
- [ ] The image is pinned by digest and verified with `cosign verify` (see the chart README).
- [ ] Read-only root filesystem, non-root user, all capabilities dropped, no new privileges; only the home directory and `/tmp` are writable.
- [ ] Upstreams use `network: { mode: allowlist, allowHosts: [...] }`; cloud metadata and link-local addresses are always refused.
- [ ] Egress from the gateway pods is limited to the upstreams, the identity provider, Redis and the SIEM (NetworkPolicy or firewall).

Audit
- [ ] `audit.exporters` sends every event to your SIEM, and alerts are set on `blocked`, `toxic_flow` and `state:unavailable`.
- [ ] The SIEM archive is write-once (S3 Object Lock, GCS bucket lock, Azure immutable storage) with the retention your policy sets.
- [ ] `guardbee-proxy verify-audit` runs on a schedule; signed reports (`report --key … --framework kvkk|gdpr|eu-ai-act|…`) go to the auditors.

## Customer evaluation checklist

When you evaluate the gateway, tick only what you saw working in your environment:

- [ ] Users from our identity provider can reach the tools; a token for another audience is refused.
- [ ] A group rule from our directory refuses a tool for one group and allows it for another.
- [ ] Personal data from our systems (national IDs, IBANs, e-mails) is masked in tool results.
- [ ] A quota holds across all replicas.
- [ ] Killing one replica does not stop new sessions.
- [ ] Our SIEM receives the events, with users and rule IDs, and no tool arguments unless we turn them on.
- [ ] A signed report for our framework (KVKK, GDPR, EU AI Act, ISO/IEC 42001, SOC 2, NIST AI RMF) verifies with our public key.
