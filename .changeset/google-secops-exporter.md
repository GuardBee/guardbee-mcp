---
"@guardbee/mcp-security-proxy": minor
---

Audit events can now go to Google Security Operations (Chronicle): `audit.exporters` takes `type: google-secops` with the instance's `customerId`, a `logType`, and a `region` or `url`. The token comes from a service account key file (`credentialsFile`) or the metadata server on Cloud Run, GKE and Compute Engine; a `401` refreshes it and resends the batch.
