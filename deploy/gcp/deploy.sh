#!/usr/bin/env bash
# GuardBee MCP gateway on Google Cloud Run.
#
#   PROJECT_ID=my-project REGION=europe-west1 \
#   OIDC_ISSUER=https://accounts.google.com OIDC_AUDIENCE=guardbee-gateway \
#   ./deploy.sh            # prints every command; creates nothing
#   ./deploy.sh --apply    # runs them
#
# MODE=single (default): one instance, counters in memory. Works with every MCP
#   client: a 2025-era session lives on the instance that created it, and Cloud
#   Run's session affinity is cookie-based, which MCP clients do not send.
# MODE=scaled: Memorystore for Redis holds quotas, budgets and replay protection,
#   and up to MAX_INSTANCES instances serve. Use it with MCP 2026-07-28 clients
#   (no sessions); 2025-era sessions can land on another instance and be lost.
#
# Needs gcloud (authenticated), openssl, and docker for the signature check.
set -euo pipefail

: "${PROJECT_ID:?set PROJECT_ID}"
: "${REGION:?set REGION, e.g. europe-west1}"
: "${OIDC_ISSUER:?set OIDC_ISSUER, your identity provider (https://...)}"
: "${OIDC_AUDIENCE:?set OIDC_AUDIENCE, the audience tokens for the gateway carry}"
OIDC_USER_CLAIM="${OIDC_USER_CLAIM:-email}"
MODE="${MODE:-single}"
MAX_INSTANCES="${MAX_INSTANCES:-3}"
VERSION="${VERSION:-$(cat "$(dirname "$0")/VERSION")}"   # audit.sink: stdout needs 1.49.0 or later
SERVICE="${SERVICE:-guardbee-gateway}"
NETWORK="${NETWORK:-default}"
SUBNET="${SUBNET:-default}"
CONFIG="${CONFIG:-$(dirname "$0")/gateway.yaml}"

APPLY=0
[[ "${1:-}" == "--apply" ]] && APPLY=1
[[ "$MODE" == single || "$MODE" == scaled ]] || { echo "MODE is single or scaled" >&2; exit 2; }
[[ "$OIDC_ISSUER" == https://* ]] || { echo "OIDC_ISSUER must be https://" >&2; exit 2; }

SA="${SERVICE}@${PROJECT_ID}.iam.gserviceaccount.com"
SOURCE_IMAGE="ghcr.io/guardbee/mcp-security-proxy:${VERSION}"
# Cloud Run pulls from Artifact Registry: a remote repository mirrors the public GHCR image
MIRROR="${REGION}-docker.pkg.dev/${PROJECT_ID}/ghcr/guardbee/mcp-security-proxy"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

step() { printf '\n== %s\n' "$*"; }
# Print a command the way it runs: `gc` is gcloud with the project
show() {
  local words=("$@")
  [[ "${words[0]}" == gc ]] && words=(gcloud --project="$PROJECT_ID" --quiet "${words[@]:1}")
  printf '+'; printf ' %q' "${words[@]}"; printf '\n'
}
run() {
  show "$@"
  if (( APPLY )); then "$@"; fi
}
# A command whose output the next steps need; in a dry run, a placeholder
capture() {
  local placeholder="$1"; shift
  show "$@" >&2
  if (( APPLY )); then "$@"; else printf '%s' "$placeholder"; fi
}
exists() { (( APPLY )) && "$@" >/dev/null 2>&1; }
gc() { gcloud --project="$PROJECT_ID" --quiet "$@"; }

step "APIs"
APIS=(run.googleapis.com secretmanager.googleapis.com artifactregistry.googleapis.com)
[[ "$MODE" == scaled ]] && APIS+=(redis.googleapis.com compute.googleapis.com)
run gc services enable "${APIS[@]}"

step "Verify the image signature, pin its digest"
DIGEST="$(capture 'sha256:<digest>' docker buildx imagetools inspect "$SOURCE_IMAGE" --format '{{json .Manifest.Digest}}' | tr -d '"')"
run docker run --rm ghcr.io/sigstore/cosign/cosign:v3.0.2 verify "$SOURCE_IMAGE@$DIGEST" \
  --certificate-identity-regexp '^https://github.com/GuardBee/guardbee-mcp/' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com

step "Artifact Registry remote repository for ghcr.io"
exists gc artifacts repositories describe ghcr --location="$REGION" ||
  run gc artifacts repositories create ghcr --location="$REGION" --repository-format=docker \
    --mode=remote-repository --remote-docker-repo=https://ghcr.io --description="Mirror of public GHCR images"

step "Service account (no project roles; only read access to its own secrets)"
exists gc iam service-accounts describe "$SA" ||
  run gc iam service-accounts create "$SERVICE" --display-name="GuardBee MCP gateway"

secret() { # name, file
  if exists gc secrets describe "$1"; then
    run gc secrets versions add "$1" --data-file="$2"
  else
    run gc secrets create "$1" --replication-policy=automatic --data-file="$2"
  fi
  run gc secrets add-iam-policy-binding "$1" --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor
}

SECRETS="/etc/guardbee/guardbee-proxy.yaml=${SERVICE}-config:latest,GUARDBEE_STATE_KEY=${SERVICE}-state-key:latest"
ENV_VARS=""
NETWORK_FLAGS=()
STATE="# state: memory (MODE=single)"

if [[ "$MODE" == scaled ]]; then
  step "Memorystore for Redis (AUTH, TLS)"
  REDIS="${SERVICE}-state"
  exists gc redis instances describe "$REDIS" --region="$REGION" ||
    run gc redis instances create "$REDIS" --region="$REGION" --tier=basic --size=1 --redis-version=redis_7_2 \
      --network="$NETWORK" --enable-auth --transit-encryption-mode=server-authentication
  HOST="$(capture '<redis-host>' gc redis instances describe "$REDIS" --region="$REGION" --format='value(host)')"
  PORT="$(capture '6378' gc redis instances describe "$REDIS" --region="$REGION" --format='value(port)')"
  capture '' gc redis instances get-auth-string "$REDIS" --region="$REGION" --format='value(authString)' > "$WORK/redis-password"
  capture '' gc redis instances describe "$REDIS" --region="$REGION" --format='value(serverCaCerts[0].cert)' > "$WORK/redis-ca.pem"
  secret "${SERVICE}-redis-password" "$WORK/redis-password"
  secret "${SERVICE}-redis-ca" "$WORK/redis-ca.pem"
  SECRETS="$SECRETS,REDIS_PASSWORD=${SERVICE}-redis-password:latest,/etc/redis-ca/ca.pem=${SERVICE}-redis-ca:latest"
  # Memorystore's TLS certificate comes from its own CA
  ENV_VARS="NODE_EXTRA_CA_CERTS=/etc/redis-ca/ca.pem"
  NETWORK_FLAGS=(--network="$NETWORK" --subnet="$SUBNET" --vpc-egress=private-ranges-only)
  STATE="state:
  backend: redis
  url: rediss://:\${REDIS_PASSWORD}@${HOST}:${PORT}/0
  onError: fail-closed"
fi

step "Configuration and state key in Secret Manager"
python3 - "$CONFIG" "$WORK/guardbee-proxy.yaml" "$OIDC_ISSUER" "$OIDC_AUDIENCE" "$OIDC_USER_CLAIM" "$STATE" <<'PY'
import sys
src, dst, issuer, audience, claim, state = sys.argv[1:]
text = open(src).read()
for key, value in {"__OIDC_ISSUER__": issuer, "__OIDC_AUDIENCE__": audience, "__OIDC_USER_CLAIM__": claim, "#__STATE__": state}.items():
    if key not in text:
        sys.exit(f"{src}: {key} is missing")
    text = text.replace(key, value)
open(dst, "w").write(text)
PY
echo "rendered config: $WORK/guardbee-proxy.yaml"
(( APPLY )) || sed 's/^/    /' "$WORK/guardbee-proxy.yaml"
secret "${SERVICE}-config" "$WORK/guardbee-proxy.yaml"
if ! exists gc secrets describe "${SERVICE}-state-key"; then
  openssl rand -hex 32 | tr -d '\n' > "$WORK/state-key"
  secret "${SERVICE}-state-key" "$WORK/state-key"
fi

step "Cloud Run service"
MAX=1
[[ "$MODE" == scaled ]] && MAX="$MAX_INSTANCES"
# --no-cpu-throttling: SSE streams and the audit exporters' timers run between requests.
# --allow-unauthenticated: MCP clients send the identity provider's token, which the gateway
#   checks (listen.oidc); Cloud Run IAM would demand a Google ID token instead.
run gc run deploy "$SERVICE" --region="$REGION" --image="$MIRROR@$DIGEST" \
  --service-account="$SA" --port=8787 --cpu=1 --memory=1Gi --concurrency=80 \
  --min-instances=1 --max-instances="$MAX" --no-cpu-throttling --timeout=3600 \
  --set-secrets="$SECRETS" ${ENV_VARS:+--set-env-vars="$ENV_VARS"} \
  ${NETWORK_FLAGS[@]+"${NETWORK_FLAGS[@]}"} --ingress=all --allow-unauthenticated
URL="$(capture 'https://<service-url>' gc run services describe "$SERVICE" --region="$REGION" --format='value(status.url)')"

step "Done"
echo "MCP endpoint: $URL/mcp   health: $URL/healthz"
echo "Audit events: Cloud Logging, resource.type=\"cloud_run_revision\" resource.labels.service_name=\"$SERVICE\" jsonPayload.type:*"
(( APPLY )) || echo "Dry run: nothing was created. Run again with --apply."
