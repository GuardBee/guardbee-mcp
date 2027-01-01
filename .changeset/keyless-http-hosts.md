---
"@guardbee/mcp-security-proxy": minor
---

Security: an HTTP listener on loopback without `listen.apiKeys` or `listen.oidc` now refuses requests whose `Host` or `Origin` is not this machine, so a web page open in the browser cannot drive the gateway. If you reach such a gateway under another name (a reverse proxy, `host.docker.internal`), list it in the new `listen.allowedHosts`, or set a key. Listeners with a key and stdio are unchanged.
