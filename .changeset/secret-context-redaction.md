---
"@guardbee/mcp-secret-scanner": patch
---

A finding's context line now hides every secret reported in the scan, not only the finding's own match. Before, a line that held a second secret, or the same secret twice, showed the other one in full.

A `baseline` given to `scan_directory` or `scan_git` must be a `.json` file, and a file that is not a baseline is refused without quoting it. Before, the JSON parse error that came back showed the start of whatever file the path named.
