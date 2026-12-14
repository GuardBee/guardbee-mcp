---
"@guardbee/mcp-security-proxy": minor
---

Audit log rotation and retention for the file sink: `audit.rotation: { maxBytes, daily, retainDays }` starts a new file at a size or a new UTC day and deletes rotated files after `retainDays`, never the live file. The hash chain runs across files: `guardbee-proxy verify-audit audit.*.jsonl audit.jsonl` checks them together and names the file and line of a break; `--continued` accepts a chain whose earlier files were deleted and prints where it starts. On start the gateway now reads only the end of the log instead of the whole file.
