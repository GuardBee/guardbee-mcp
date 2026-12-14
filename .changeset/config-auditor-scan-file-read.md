---
"@guardbee/mcp-config-auditor": patch
---

`scan_file` reads only a `.json` or `.jsonc` config or a `SKILL.md`, and skips any other path without opening it. A config that does not parse is now reported with the line and column of the error, never with the text the JSON engine quoted from the file, so the result of `scan_file`, `scan_directory` and `discover` no longer carries the start of a file the caller named (GHSA-fwwf-jx49-f4gg).
