---
"@guardbee/mcp-reverse-shield": patch
---

`scan_artifact` opens a `baseline` only when it is a `.json` file, and a baseline that cannot be used is reported by its path and the reason, never with the text the JSON engine quoted from the file (GHSA-qh6j-h84h-v4qp). A baseline larger than 16 MiB, or one that is not a regular file, is refused before it is read.
