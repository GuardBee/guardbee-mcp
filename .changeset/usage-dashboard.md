---
"@guardbee/mcp-claude-usage-guard": minor
"@guardbee/mcp-token-optimizer": minor
---

Detailed usage in the terminal. `claude-usage-guard dashboard` (and the `usage_dashboard` tool) shows the plan meters with pace and forecast, the current session, tokens by kind, activity over time, and the top models, projects and sessions; `--watch` keeps it live. The token-optimizer status line takes `--detail` for a second line with the session's calls, tokens, cache hit rate and plan share. `plan_forecast` now uses the newest plan reading, including those the status line stores, instead of a possibly days-old `/usage` cache, and transcript scans are faster.

Plan-share estimates are more accurate. Weights follow the current price list (1-hour cache writes at 2x, cache reads at 0.05x on Opus and Sonnet 5.5+ and 0.025x on Fable 5.1+, per-version model prices), and calibration joins consecutive readings instead of using only intervals where the meter jumped, which overstated shares when readings arrive with every message. The status line and the reports now use the same rate. Weighted-token numbers are not comparable with earlier versions.
