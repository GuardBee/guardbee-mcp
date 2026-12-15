---
"@guardbee/mcp-security-proxy": minor
---

With `policy.source: dashboard`, the gateway sends its name (`audit.dashboard.source`, the host name by default) as `x-guardbee-gateway-id`, so the dashboard's staged rollout gives a new policy version to the same share of gateways every time, and a rollback reaches every gateway on its next refresh.
