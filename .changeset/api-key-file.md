---
"@guardbee/mcp-config-auditor": minor
---

`--upload` and `--allowlist-from-dashboard` read the API key from the file `GUARDBEE_API_KEY_FILE` names when `GUARDBEE_API_KEY` is not set, and warn when that file is readable by other users. The fleet install scripts in `deploy/mdm` (Jamf and other macOS MDMs, Intune, Linux) use it, so the key is never in a scheduled-task definition or a process listing.
