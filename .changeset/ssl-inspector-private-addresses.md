---
"@guardbee/mcp-ssl-inspector": minor
---

The MCP server no longer connects to loopback or private addresses: a client could otherwise make it connect into the network it runs in (GHSA-rfmm-xm8g-vf37). Every address a name resolves to is checked in the socket's own lookup, so a DNS answer cannot change between the check and the connect, and a literal IP is checked before any connection. The TLS handshake, the protocol probes and the HSTS request all go through the check. A refused host is reported as `ADDRESS_REFUSED`. To inspect internal services with the MCP server, set `GUARDBEE_SSL_ALLOW_PRIVATE=1`. Link-local addresses, where cloud metadata answers, and unspecified and reserved addresses are always refused. The CLI runs for the person who started it and still reaches private addresses.
