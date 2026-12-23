---
"@guardbee/mcp-config-auditor": minor
---

New `fix` command: pins npm and PyPI packages to their current version and removes auto-approve wildcards. It only shows the changes until you add `--apply`, and keeps a backup. The scan now also reads the version in `--package=name@1.2.3` and `uvx --from name==1.2.3`, which it used to miss.
