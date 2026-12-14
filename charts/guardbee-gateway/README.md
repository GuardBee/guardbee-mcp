# guardbee-gateway Helm chart

The GuardBee MCP security gateway in remote (HTTP) mode on Kubernetes. It uses the multi-arch image `ghcr.io/guardbee/mcp-security-proxy`, which is signed with cosign and ships with an SBOM.

```bash
helm install gateway ./charts/guardbee-gateway \
  --set-file config=./guardbee-proxy.yaml \
  --set secret.values.GUARDBEE_PROXY_KEY=$(openssl rand -hex 32) \
  --set secret.values.GITHUB_TOKEN=$GITHUB_TOKEN
```

**`config`** is your `guardbee-proxy.yaml`, mounted read-only from a ConfigMap.
- `listen` must be `transport: http`, `host: 0.0.0.0`, with `apiKeys` or `oidc`. The gateway refuses to listen on 0.0.0.0 without one.
- Secrets stay out of the ConfigMap: write `${VAR}` in the config and give the values in `secret.values`, or in `secret.existingSecret` (sealed-secrets, external-secrets, Vault). Every key becomes an environment variable.

**Security:**
- the pod runs as non-root with a read-only root filesystem, all capabilities dropped and seccomp `RuntimeDefault`;
- the service account token is not mounted.

The gateway's state (pins, provenance cache) goes to an `emptyDir` on `/home/node`, so the root filesystem stays read-only; without a writable home the gateway refuses to start and says so. Pins in an `emptyDir` are re-learned when a pod restarts: in production keep a reviewed `guardbee-lock.json` in the config (`lock`), so every pod trusts the same tool definitions from the start.

**Enterprise profile:** [`values-enterprise.yaml`](values-enterprise.yaml) with [`examples/proxy/enterprise.yaml`](../../examples/proxy/enterprise.yaml) (OIDC, Redis, SIEM, three replicas, PDB, spread over nodes). The same setup runs end to end in Docker in [deploy/enterprise](../../deploy/enterprise).

**Probes:** liveness and readiness use `/healthz`.

**Several replicas:**
- Quotas and LLM budgets must be shared. Set `state: { backend: redis, url: rediss://:${REDIS_PASSWORD}@… }` in `config` (see `examples/proxy/replicas.yaml`).
- MCP 2025-era sessions live on one pod. The pod that answers `initialize` sets `Mcp-Session-Id`, so the load balancer must **learn** the id from that response and route later requests carrying it to the same pod. Hashing the request header alone (nginx `upstream-hash-by: "$http_mcp_session_id"`) does not work: `initialize` has no id yet and lands on an arbitrary pod; in our test 6 of 10 sessions broke. What works:
  - HAProxy with `stick store-response res.hdr(mcp-session-id)` / `stick match req.hdr(mcp-session-id)` in front of the pods (a headless Service and `server-template`); [deploy/enterprise/haproxy.cfg](../../deploy/enterprise/haproxy.cfg) is the tested configuration;
  - Envoy (Envoy Gateway, Istio) with the header-based stateful session filter on `mcp-session-id`;
  - stateless MCP 2026-07-28 clients, which need no affinity;
  - or one replica.
- `autoscaling.enabled` adds an HPA on CPU, and `podDisruptionBudget.enabled` adds a PDB.

**Verify the image** (public on GHCR; cosign v3 or later, v2 reports no signatures):

```bash
cosign verify ghcr.io/guardbee/mcp-security-proxy:1 \
  --certificate-identity-regexp '^https://github.com/GuardBee/guardbee-mcp/' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```
