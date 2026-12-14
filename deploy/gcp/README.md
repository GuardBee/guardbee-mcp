# GuardBee MCP gateway on Google Cloud

[`deploy.sh`](deploy.sh) runs the gateway on **Cloud Run** in your project: the signed image mirrored through Artifact Registry, the configuration and keys in **Secret Manager**, a dedicated service account, audit events in **Cloud Logging**, and, in `scaled` mode, **Memorystore for Redis** for counters shared by the instances.

```bash
cp gateway.yaml my-gateway.yaml      # add your upstreams
PROJECT_ID=my-project REGION=europe-west1 \
OIDC_ISSUER=https://login.example.com/realms/acme OIDC_AUDIENCE=guardbee-gateway \
CONFIG=my-gateway.yaml ./deploy.sh           # dry run: prints every command, creates nothing
CONFIG=my-gateway.yaml ./deploy.sh --apply   # creates the resources (see Costs first)
```

Run it again to roll out a new configuration or `VERSION`: existing resources are kept, secrets get a new version, and Cloud Run deploys a new revision.

## What it creates

| Resource | Why |
|---|---|
| Artifact Registry remote repository `ghcr` | Cloud Run pulls from Artifact Registry; it mirrors the public `ghcr.io/guardbee/mcp-security-proxy`. The deploy pins the digest whose cosign signature the script verified first. |
| Service account `guardbee-gateway` | No project roles; read access to its own secrets only. |
| Secrets `guardbee-gateway-config`, `-state-key` (`-redis-password`, `-redis-ca` in `scaled`) | The config is mounted as `/etc/guardbee/guardbee-proxy.yaml`; nothing secret is in the image or in environment variables you set by hand. |
| Cloud Run service `guardbee-gateway` | `--min-instances=1 --no-cpu-throttling --timeout=3600`: SSE streams and the audit exporters' timers keep running between requests. `--allow-unauthenticated` at the Cloud Run layer because MCP clients send your identity provider's token, which the gateway checks (`listen.oidc`). |
| Memorystore for Redis (`scaled` only) | Basic tier, 1 GB, AUTH and TLS; the gateway trusts its CA through `NODE_EXTRA_CA_CERTS`. Reached over Direct VPC egress. |

Audit events are written with `audit.sink: stdout` (gateway 1.49.0 or later), one JSON line per event, so Cloud Logging stores them as `jsonPayload`:

```
resource.type="cloud_run_revision" resource.labels.service_name="guardbee-gateway" jsonPayload.type="blocked"
```

Add `audit.exporters` to the config to also send them to Google SecOps, Sentinel, Splunk or Elastic.

## Modes: sessions on Cloud Run

| `MODE` | Instances | Counters | Clients |
|---|---|---|---|
| `single` (default) | 1 | in memory | every MCP client |
| `scaled` | 1 to `MAX_INSTANCES` | Memorystore | MCP 2026-07-28 clients |

An MCP 2025-era session lives on the instance that answered `initialize`. Cloud Run's session affinity is a cookie, and MCP clients do not send cookies, so with several instances a session can reach an instance that does not know it. `single` avoids that. `scaled` is for clients that speak MCP 2026-07-28, which carries no session. For several instances with 2025-era clients, run the gateway on GKE behind a load balancer that learns `Mcp-Session-Id` from the response (see below).

## Costs

List prices, Tier 1 regions, December 2026; check the [Cloud Run](https://cloud.google.com/run/pricing) and [Memorystore](https://cloud.google.com/memorystore/docs/redis/pricing) pricing pages and the calculator for your region. Startup program credits cover all of them.

| Item | Per month |
|---|---|
| Cloud Run, 1 always-on instance (1 vCPU, 1 GiB; free tier applied once per billing account) | about $47 |
| each further instance in `scaled` mode while it runs | about $53 |
| Memorystore Basic 1 GB (`scaled` only), $0.049 per GB-hour | about $36 |
| Secret Manager (a few secret versions), Artifact Registry (one image), Cloud Logging (first 50 GiB) | under $1 |

So `single` is about $47 a month, `scaled` from about $83. A dry run costs nothing. Deleting the service, the Redis instance, the secrets and the repository stops the charges.

## Tested

- Every `gcloud` command and flag the script emits exists in the current Google Cloud CLI (`--help` of each command), including `--remote-docker-repo=https://…`, `--transit-encryption-mode=server-authentication`, `--redis-version=redis_7_2` and `--vpc-egress=private-ranges-only`.
- `shellcheck` clean; dry runs in both modes print the commands and the rendered config.
- The `scaled` path, emulated locally: the public image with the config and the CA mounted as Cloud Run mounts secrets, against a Redis with TLS from a private CA. With `NODE_EXTRA_CA_CERTS` the quota is counted in Redis and the third call is refused for the quota; without it the TLS check fails and, with `onError: fail-closed`, calls with a quota are refused (`state:unavailable`, "self-signed certificate in certificate chain").
- Not run against a real project yet: an `--apply` creates billable resources.

## GKE

Use the Helm chart with [`values-enterprise.yaml`](../../charts/guardbee-gateway/values-enterprise.yaml):

- **Workload Identity:** annotate the chart's service account (`serviceAccount.annotations: { iam.gke.io/gcp-service-account: guardbee-gateway@PROJECT.iam.gserviceaccount.com }`) and read secrets with the Secret Manager CSI driver or External Secrets instead of `secret.values`.
- **Binary Authorization:** the image is signed with cosign by `https://github.com/GuardBee/guardbee-mcp/` workflows (issuer `https://token.actions.githubusercontent.com`); require that signature with a policy that verifies Sigstore signatures, and deploy by digest.
- **Sessions:** put HAProxy with [`haproxy.cfg`](../enterprise/haproxy.cfg)'s stick table, or Envoy/Istio with header-based stateful sessions, in front of the pods; see the chart README.
- **Redis:** Memorystore as above, with `state.url: rediss://…` and the CA through `NODE_EXTRA_CA_CERTS` (mount it from a Secret).

## Google Cloud Marketplace

What a listing needs, and where the gateway stands:

| Requirement | Status |
|---|---|
| Production-ready product, same features as off-Marketplace | yes: the same open-source gateway and image |
| Meaningful Google Cloud consumption by the buyer | yes: it runs in the buyer's project (Cloud Run or GKE, Memorystore, Logging) |
| Listing type | **Kubernetes app** (Helm chart, images in the partner's Artifact Registry, `schema.yaml` for the deployer) fits a self-hosted gateway; **SaaS** fits a hosted gateway, which does not exist yet (#240) |
| Partner account, Cloud Marketplace Producer Portal, tax and payout details | to do (account owner) |
| Pricing model | to decide: free listing with paid support, per-instance usage metering, or a subscription |
| Images in Artifact Registry under the partner's project, signed; deployer image for Kubernetes apps | to do |
| Usage reporting to the Service Control API (for usage-based pricing) | to do |
