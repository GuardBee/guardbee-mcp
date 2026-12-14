---
"@guardbee/mcp-config-auditor": patch
---

Fix: a Codex `config.toml` is parsed as TOML with `smol-toml`. The old line reader missed a server written as an inline table under `[mcp_servers]`, read a dotted key such as `env.NODE_OPTIONS` as a plain key, and misread escapes, `"""` strings and `[[...]]` tables. `discover` now sees every server and variable Codex sees. A file that is not valid TOML, or a server field of another type than Codex expects, is reported as unreadable instead of being read in part, as `shadow_config_unreadable` in `discover`, with the line and column of the error and none of the file's text (GHSA-r23x-4cxg-c5f7).
