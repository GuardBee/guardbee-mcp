---
"@guardbee/mcp-security-proxy": minor
---

New `audit.sink: stdout` (HTTP mode): each audit event is one bare JSON line on standard output, so Cloud Logging, Kubernetes log pipelines and other collectors store it as a structured entry; `console` keeps its `[guardbee-proxy]` prefix on stderr. A `file` sink pointed at `/dev/stdout` (which hung the gateway at start, reading its own output) is now refused with a pointer to `stdout`.
