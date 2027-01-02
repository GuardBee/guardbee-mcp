---
"@guardbee/mcp-db-gateway": minor
---

Security: an `activeRole` (or `GATEWAY_ROLE`) that is not in `roles` now stops the server with an error that lists the defined roles. Before, a typo only logged a warning and the server ran without any role restrictions. An empty `GATEWAY_ROLE` is an error too once roles are defined; unset it to run without a role. `activeRole: undefined` in code no longer drops the role set in `GATEWAY_ROLE`. The demo command line ignores `GATEWAY_ROLE`, since the demo data has no roles.
