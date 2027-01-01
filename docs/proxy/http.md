# Shared server (HTTP)

**🇬🇧 English** | [🇹🇷 Türkçe](tr/http.md)

[← GuardBee MCP Security Proxy](../../packages/security-proxy/README.md)

Run the gateway for a team: logins, limits, several copies, Kubernetes and MCP versions.

- [Remote Mode (HTTP)](#remote-mode-http)
- [MCP Protocol Versions](#mcp-protocol-versions)

## Remote Mode (HTTP)

The proxy can run as a shared network service instead of a subprocess of one client. Agents connect over Streamable HTTP, and upstreams can be remote Streamable HTTP servers too.

```yaml
version: 1
listen:
  transport: http              # stdio (default) | http
  host: 0.0.0.0                # 0.0.0.0 in a container; 127.0.0.1 on a laptop
  port: 8787
  path: /mcp
  apiKeys: ["${GUARDBEE_PROXY_KEY}"]   # agents send Authorization: Bearer <key>
  oidc:                       # and/or: users sign in with your identity provider
    issuer: https://login.acme.com
    audience: guardbee-gateway
  maxSessions: 100
upstreams:
  github:
    command: npx
    args: ["-y", "@modelcontextprotocol/server-github"]
  linear:
    url: https://mcp.linear.app/mcp     # a Streamable HTTP upstream
    headers: { Authorization: "Bearer ${LINEAR_TOKEN}" }
    network: { mode: allowlist, allowHosts: ["mcp.linear.app"] }   # only these hosts, even through a redirect
audit:
  sink: file
  filePath: /var/log/guardbee/audit.jsonl
  dashboard:
    url: https://app.guardbee.ai/api/v1/gateway/events
    apiKeyEnv: GUARDBEE_API_KEY        # workspace API key with the gateway.write scope
```

- **Sessions are isolated.** Each MCP session gets its own taint state, PII tokens and tool pins, so one agent's toxic flow never blocks another. All sessions share the upstream connections. Audit events carry the `sessionId`. MCP 2026-07-28 has no sessions; see [MCP Protocol Versions](#mcp-protocol-versions) for what takes their place.
- **No key, no network.** Listening on anything other than loopback without `listen.apiKeys` or `listen.oidc` is a config error. Keys are compared in constant time, and a wrong or missing key gets `401`.
- **Without a key, only this machine.** A listener on loopback without `listen.apiKeys` or `listen.oidc` answers only requests whose `Host` is `localhost`, `127.0.0.1` or `[::1]` and whose `Origin`, if any, is one of these; others get `403` and an audit event `http:origin`. So a web page open in your browser cannot drive the gateway. If you reach it under another name (a reverse proxy, `host.docker.internal`), list that name in `listen.allowedHosts`, or better, set a key. Applies to the MCP and LLM endpoints.
- **Network egress (`upstreams.<name>.network`):** every connection the proxy makes to an HTTP upstream, including each redirect hop, is checked at connect time: the name is resolved, every address is checked, and the socket connects to the checked address, so a DNS answer that changes between check and connect (rebinding) cannot reach an internal host. Link-local addresses (cloud metadata such as `169.254.169.254`), `0.0.0.0` and reserved ranges are always refused, in any encoding (octal/hex IPv4, IPv4-mapped or NAT64 IPv6). `blockPrivate` refuses loopback and private addresses (RFC 1918, CGNAT, `fc00::/7`); unset, it follows the configured URL: a server on `localhost` or a private address may stay there, a public one may not reach your network. `mode: allowlist` with `allowHosts` (`*.example.com` globs) limits the hosts. Refused connections are audit events `type: blocked`, `ruleId: network:private | network:metadata | network:reserved | network:host`, with `destination` (host and address, never the request), so they reach the SIEM exporters and the dashboard. Stdio servers open their own sockets; limiting those needs an OS sandbox and is not covered here.
- **Directory groups (`listen.ldap`):** LDAP / Active Directory groups are added to the groups a caller already has — an OIDC user, or an LLM gateway key's user — so `group` matches in rules, quotas, `llm.access` and budgets can use the groups your organisation already maintains. The directory never makes a caller known: authentication stays with API keys, OIDC or gateway keys.

  ```yaml
  listen:
    ldap:
      url: ldaps://dc.acme.com                # certificates verified; caFile for a private CA
      bindDn: "CN=svc-guardbee,OU=Service,DC=acme,DC=com"
      bindPasswordEnv: LDAP_BIND_PASSWORD
      baseDn: "DC=acme,DC=com"
      userFilter: "(|(mail={user})(userPrincipalName={user}))"   # {user} is escaped (RFC 4515)
      groupAttribute: memberOf                 # AD; or groupSearch: { baseDn, filter: "(member={dn})", nameAttribute: cn }
      groupName: cn                            # CN=Platform Eng,OU=… → "Platform Eng"; dn keeps the DN
      cacheSeconds: 300
      onError: deny                            # directory down: 503 (default) | token-groups: go on without it
  ```

  SAML is not a proxy setting: MCP and the LLM endpoints authenticate with bearer tokens, and identity providers that speak SAML (Entra ID, Okta, ADFS, Keycloak) also issue OIDC tokens — use `listen.oidc` with them, and `listen.ldap` for groups the token does not carry.
- **Users (`listen.oidc`):** the proxy accepts JWTs from your OpenID Connect provider (Okta, Entra ID, Auth0, Keycloak, Google…) next to or instead of API keys. It checks the signature against the issuer's JWKS (found through its discovery document, or `jwksUri`), the issuer, the `audience` (required: a token minted for another service is refused) and the lifetime. The user comes from `userClaim` (default `sub`; `email` is common) and the groups from `groupsClaim` (default `groups`, a list or a space-separated string). Rules can match `user` (glob, e.g. `"*@contractor.com"`) and `group`, and every audit event carries `user`. A session belongs to the user who opened it: another user's token gets `403` on it. A `401` carries `WWW-Authenticate: Bearer resource_metadata=…`, and `/.well-known/oauth-protected-resource` (RFC 9728) names the issuer, so MCP clients that implement the authorization spec find where to sign in; behind a reverse proxy set `oidc.resource` to the public URL.
- **Where the log goes (`audit.sink`):** `console` (default) writes each event to stderr after a `[guardbee-proxy]` prefix; `file` appends to `filePath` and continues the hash chain across restarts; `stdout` (HTTP mode only, since over stdio stdout carries the MCP messages) writes each event as one bare JSON line, which Cloud Logging, the Kubernetes log pipeline and other collectors store as a structured entry. Point a log collector at `stdout`, not at a `file` sink on `/dev/stdout`: the file sink reads its file at start, and the config refuses that path.
- **SIEM export (`audit.exporters`):** every audit event also goes, batched and off the request path, to Splunk, Elasticsearch/OpenSearch, a syslog collector, Google Security Operations or Microsoft Sentinel. Credentials come from environment variables; events are the same hashed, payload-free (unless `includePayloads`) events as the local log.

  ```yaml
  audit:
    exporters:
      - { type: splunk,  url: "https://splunk:8088/services/collector/event", tokenEnv: SPLUNK_HEC_TOKEN, index: security }
      - { type: elastic, url: "https://es:9200", index: guardbee-audit, apiKeyEnv: ES_API_KEY }   # or usernameEnv / passwordEnv
      - { type: syslog,  host: siem.acme.internal, port: 6514, protocol: tls, format: cef, caFile: /etc/ssl/acme-ca.pem }
      - { type: google-secops, customerId: "<SecOps customer ID>", logType: GUARDBEE_MCP, region: europe }   # credentialsFile: /secrets/sa.json, or the metadata server
      - { type: sentinel, endpoint: "https://dce-x.westeurope-1.ingest.monitor.azure.com", dcrImmutableId: dcr-…, stream: Custom-GuardBeeAudit_CL }   # managed identity; or tenantId / clientId / clientSecretEnv
  ```

  Splunk gets HEC events (`sourcetype: guardbee:audit`). Elasticsearch gets `_bulk` `create` operations with the event hash as `_id`, so a retried batch never duplicates (a `409` counts as sent), and `@timestamp`. Syslog is RFC 5424 over UDP, TCP or TLS (certificates always verified; `caFile` for a private CA), with octet-counting (default) or newline framing, facility 13 (log audit) by default and the message as CEF (default) or JSON. CEF puts `act`, `suser`, `rt`, `msg` and `tool` / `upstream` / `ruleId` / `sessionId` / `piiHits` / `labels` in `cs1`–`cs6`; severity 8 for `blocked` and `toxic_flow`, 5 for `warn` and `approval`, 3 otherwise. Each destination keeps its own queue (up to 10,000 events): a SIEM that is down gets the events later; one that refuses them (`401`, a mapping error) is reported once on stderr. Google SecOps gets the events through the Chronicle ingestion API (`unstructuredlogentries:batchCreate`) as JSON log text with the event time, under the `logType` you give: create it as a custom log type with a parser that maps the fields (`type`, `user`, `tool`, `ruleId`, `reason`, `hash`…) to UDM. `region` picks the regional endpoint (`europe`, `europe-west12`, …; unset is the US multi-region), or set the full `url`. The token comes from a service account key (`credentialsFile`) or, without one, from the metadata server (Cloud Run, GKE Workload Identity, Compute Engine); the service account needs ingestion rights on the instance (Malachite Ingestion). A `401` gets a fresh token and the batch is sent again; a key the token endpoint refuses is reported once. Microsoft Sentinel gets the events through the Azure Monitor Logs Ingestion API: create a custom table (e.g. `GuardBeeAudit_CL`) and a data collection rule whose input stream declares the columns `TimeGenerated` (datetime), `Computer`, `EventType`, `Tool`, `Upstream`, `UserName`, `RuleId`, `Reason`, `SessionId`, `EventHash` (string), `Severity` (int), `Labels`, `PiiHits` and `Event` (dynamic, the whole event); unset fields are left out of the row. The token comes from an app registration (`tenantId`, `clientId`, `clientSecretEnv`) or, without one, the managed identity (`managedIdentityClientId` for a user-assigned one); the identity needs *Monitoring Metrics Publisher* on the DCR. A `401` gets a fresh token; `403` (missing role) and `404` (wrong DCR or stream) are reported once.
- **Several replicas (`state`):** quotas and LLM budgets are counted in the process by default, so each replica behind a load balancer would allow the full limit. With `state.backend: redis` every replica counts against the same numbers: the check and the count run as one Lua script, so replicas never both take the last call, and keys expire with their window (Redis 6 or later; the keys share one hash tag, so Redis Cluster works too). The proxy speaks RESP itself: nothing to install. If Redis cannot be reached, `onError` decides: `local` (default) counts in the process until it is back, `fail-open` lets calls through uncounted, `fail-closed` refuses calls that have a quota or budget; the outage and the recovery are audit events (`ruleId: state:unavailable | state:recovered`). Anomaly windows stay per session, which is per replica anyway: an MCP session lives on one replica.

  ```yaml
  state:
    backend: redis                                  # memory (default) | redis
    url: rediss://:${REDIS_PASSWORD}@redis.internal:6380/0   # rediss:// = TLS, certificates verified; /0 = database
    keyPrefix: guardbee                             # keys: {guardbee}:quota:… and {guardbee}:budget:…
    onError: local                                  # local | fail-open | fail-closed
    timeoutMs: 250
  ```
- **Tenants (`tenant`):** for serving several customers or business units, run **one gateway per tenant**. A gateway process is one trust domain: its sessions share the upstream connections (a stdio server is one process for every caller), the policy and the pins, so tenants are kept apart by process, not inside one. `tenant` makes that safe when the gateways share an identity provider, a Redis or a disk:

  ```yaml
  tenant:
    id: acme                      # letters, digits, _ . -
    claim: tid                    # with listen.oidc: Entra ID tid, Auth0/Okta org_id, Google Workspace hd…
    value: 9188040d-6c67-4c5b-b112-36a304b66dad   # the claim's value for this tenant; default id
  ```

  | Shared | Without `tenant` | With `tenant` |
  |---|---|---|
  | Identity provider | a valid token for another tenant with the same issuer and audience is accepted | refused unless `claim` equals `value` (`401`); the attempt is an audit event, `ruleId: auth:tenant_mismatch` |
  | Redis (`state`) | the same user name in two tenants shares one quota and budget counter, and approval replay protection | keys under `{<keyPrefix>:tenant:<id>}` |
  | Disk | `~/.guardbee/pins.json` and `upstream-tokens.enc` shared | `pins.<id>.json`, `upstream-tokens.<id>.enc` (an explicit `pins.file`, `upstreamAuth.tokenFile` or `GUARDBEE_PINS_FILE` is kept) |
  | Audit, SIEM | events cannot be told apart | every event carries `tenant: <id>`, inside its hash |

  Give each tenant its own dashboard workspace (`audit.dashboard.apiKeyEnv`), its own `listen.stateKeyEnv` and `upstreamAuth` encryption key, and its own upstream credentials; in Kubernetes, one Helm release per tenant in its own namespace, with a NetworkPolicy. Without `claim`, tokens are bound to the tenant only by `issuer` and `audience`: enough with an issuer per tenant (an Entra ID tenant's own issuer, a Keycloak realm), not with a shared one.
- `GET /healthz` returns `{"ok": true, "sessions": N, "contexts": M}` (2025-era sessions and 2026-07-28 contexts). Sessions and contexts above `maxSessions` get `503`.
- **Dashboard:** `audit.dashboard` sends every audit event, batched, to the GuardBee dashboard with a workspace API key taken from `apiKeyEnv`. The key never sits in the file. If the dashboard is unreachable, events wait in memory (up to 10,000) and go out later. A rejected key is reported once on stderr. Tool calls never wait for the dashboard.
- `init` now also moves Streamable HTTP servers (`url` + `headers`) behind the proxy. Legacy SSE servers move too, with `transport: sse`.

Docker (the published image is signed; [INSTALL.md](https://github.com/GuardBee/guardbee-mcp/blob/main/INSTALL.md) shows how to verify it and the Helm chart):

```bash
docker run -p 8787:8787 -e GUARDBEE_PROXY_KEY=... -e GUARDBEE_API_KEY=... \
  -v "$PWD/guardbee-proxy.yaml:/etc/guardbee/guardbee-proxy.yaml:ro" ghcr.io/guardbee/mcp-security-proxy:1
```

## MCP Protocol Versions

The proxy speaks MCP **2026-07-28** and **2025-11-25** (and the 2025 revisions before it) on both sides, and mixes them: a 2025-era agent can use a 2026-07-28 server through the proxy, and the other way round. It is built on the MCP TypeScript SDK v2.

- **Agents.** Over stdio the revision is settled when the client connects. Over HTTP each request says which revision it speaks: 2025-era clients get a session as before (`Mcp-Session-Id`), 2026-07-28 requests are served without one.
- **Upstreams.** By default the proxy asks each server for 2026-07-28 (`server/discover`) and falls back to the 2025 `initialize` handshake. Pin a revision per upstream with `protocol`:

  ```yaml
  upstreams:
    linear:
      url: https://mcp.linear.app/mcp
      protocol: auto          # default | 2025-11-25 (no probe) | 2026-07-28 (modern only)
  ```

  On stdio, `auto` starts the server once more for a moment to probe it; set `protocol: 2025-11-25` for a server that must not be started twice. A server in a `docker` or `podman` sandbox defaults to `2025-11-25`; with `auto` or `2026-07-28` it is probed in its own container.
- **What replaces the session (HTTP, 2026-07-28).** Taint, PII tokens, tool pins and anomaly counters are kept per **user and context**: the user from the OIDC token (callers with an API key count as one user), and the context from an optional `X-GuardBee-Context` header (1–128 letters, digits, `.`, `_`, `:`, `-`), for example one value per agent conversation. Without the header a user's calls share one context, which errs on the side of blocking: data one conversation read still counts when another tries to send something out. A context is dropped after `listen.contextIdleSeconds` (default 1800) without a request; sessions and contexts together are capped by `listen.maxSessions`. Discovery and `subscriptions/listen` requests (recognised from the `Mcp-Method` header) take no context.
- **Approvals.** A 2026-07-28 server cannot send the client an elicitation request in the middle of a call. When a rule needs approval before a call, the proxy answers the call with `input_required`; the client shows the form and sends the call again with the answer, and only then does the call reach the server. The answer travels in a signed `requestState` bound to the user, the tool and the exact arguments, so it cannot be reused for another call or forged. Approvals that can only be asked after the server answered (topic rules on results) and sampling approvals go to the dashboard channel when `approval.channels` has one, and are refused otherwise. Behind a load balancer, give every replica the same key so any of them can check the answer:

  ```yaml
  listen:
    stateKeyEnv: GUARDBEE_STATE_KEY   # at least 32 bytes; default: a random key per process
  ```
- **Sampling.** A 2026-07-28 client cannot be asked for a completion in the middle of another server's call, so with such a client servers' sampling requests are refused (`sampling:unavailable`). A 2026-07-28 *server* that asks for sampling during a call is still handled as before when the agent is on 2025-11-25.
- **Legacy SSE upstreams.** A server that only serves the older HTTP+SSE transport goes behind the proxy with `transport: sse`; it gets the same policy, headers, `auth` and `network` rules as a Streamable HTTP upstream (the egress rules guard the stream and the message endpoint the server names). It is spoken to with the 2025-11-25 handshake; `protocol: 2026-07-28` needs Streamable HTTP. The proxy itself serves agents over stdio and Streamable HTTP only.

  ```yaml
  upstreams:
    legacy:
      url: https://mcp.example.com/sse
      transport: sse          # default: streamable-http
      headers: { Authorization: "Bearer ${LEGACY_TOKEN}" }
  ```
