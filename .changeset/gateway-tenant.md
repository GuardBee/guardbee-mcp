---
"@guardbee/mcp-security-proxy": minor
---

`tenant` for one gateway per tenant: `tenant.id` is written into every audit event (inside its hash) and keeps the tenant's Redis keys (`{<keyPrefix>:tenant:<id>}`), tool pins and upstream tokens apart from other tenants' gateways sharing the same Redis or disk; with `listen.oidc`, `tenant.claim` (and `value`) refuses tokens the same identity provider issued for another tenant, with an `auth:tenant_mismatch` audit event. Without `tenant`, nothing changes.
