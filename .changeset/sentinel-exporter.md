---
"@guardbee/mcp-security-proxy": minor
---

Audit events can now go to Microsoft Sentinel: `audit.exporters` takes `type: sentinel` with a data collection endpoint, the DCR's immutable ID and its `Custom-…` stream. Rows carry `TimeGenerated`, the fields analysts filter on as columns and the whole event as `Event`. The token comes from an Entra ID app registration (`tenantId`, `clientId`, `clientSecretEnv`) or the managed identity; a `401` refreshes it and resends the batch.
