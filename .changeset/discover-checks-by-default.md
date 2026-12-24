---
"@guardbee/mcp-config-auditor": minor
---

`discover` now checks every server it finds: look-alike package names, auto-approved tools, secrets in the settings, remote servers without encryption or a login, and packages without a fixed version. Before, that took `--include-content-audit`, which is still accepted, and it did not work for Codex, Zed, opencode and servers set up per project in Claude Code. The most serious findings come first.

Without an allowlist, `discover` no longer reports `allowlist_not_configured` and `unreviewed_mcp_server` as findings, so a computer with a clean setup exits with `0`. They are in `notes` in the JSON output, and the inventory sent to the dashboard still has them. If you run `discover` in a script, it can now fail on problems it did not report before; use `--fail-on` to choose the level.

An empty config file, which VS Code can leave behind, is no longer reported as unreadable.
