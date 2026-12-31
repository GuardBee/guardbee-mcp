# @guardbee/mcp-token-optimizer

## 0.4.2

### Patch Changes

- [#444](https://github.com/GuardBee/guardbee-mcp/pull/444) [`9e64f6c`](https://github.com/GuardBee/guardbee-mcp/commit/9e64f6c8cba7ec880ef00c32db78dcfa7d334044) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Link each package page to its guide on guardbee.ai, and point `homepage` at the current address.
- Updated dependencies [[`9e64f6c`](https://github.com/GuardBee/guardbee-mcp/commit/9e64f6c8cba7ec880ef00c32db78dcfa7d334044)]:
  - @guardbee/mcp-claude-usage-guard@0.4.2

## 0.4.1

### Patch Changes

- [#419](https://github.com/GuardBee/guardbee-mcp/pull/419) [`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Rewritten README (English and Turkish): what the package does in plain words, how to install it, an example with real output, what it connects to, reads and changes, and its limits.
- Updated dependencies [[`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3)]:
  - @guardbee/mcp-claude-usage-guard@0.4.1

## 0.4.0

### Minor Changes

- [#413](https://github.com/GuardBee/guardbee-mcp/pull/413) [`987c56d`](https://github.com/GuardBee/guardbee-mcp/commit/987c56d35179690a746abebbcac55cdc646838fe) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Removed the usage-telemetry client. It was opt-in and off by default; now no GuardBee MCP server can send usage data to GuardBee, `GUARDBEE_TELEMETRY` has no effect, and `@guardbee/mcp-telemetry` is no longer installed.

### Patch Changes

- Updated dependencies [[`987c56d`](https://github.com/GuardBee/guardbee-mcp/commit/987c56d35179690a746abebbcac55cdc646838fe)]:
  - @guardbee/mcp-claude-usage-guard@0.4.0

## 0.3.0

### Minor Changes

- [#411](https://github.com/GuardBee/guardbee-mcp/pull/411) [`b55faf8`](https://github.com/GuardBee/guardbee-mcp/commit/b55faf8d0383545fb5058ca191478680b3f1227a) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Detailed usage in the terminal. `claude-usage-guard dashboard` (and the `usage_dashboard` tool) shows the plan meters with pace and forecast, the current session, tokens by kind, activity over time, and the top models, projects and sessions; `--watch` keeps it live. The token-optimizer status line takes `--detail` for a second line with the session's calls, tokens, cache hit rate and plan share. `plan_forecast` now uses the newest plan reading, including those the status line stores, instead of a possibly days-old `/usage` cache, and transcript scans are faster.
  
  Plan-share estimates are more accurate. Weights follow the current price list (1-hour cache writes at 2x, cache reads at 0.05x on Opus and Sonnet 5.5+ and 0.025x on Fable 5.1+, per-version model prices), and calibration joins consecutive readings instead of using only intervals where the meter jumped, which overstated shares when readings arrive with every message. The status line and the reports now use the same rate. Weighted-token numbers are not comparable with earlier versions.

### Patch Changes

- Updated dependencies [[`b55faf8`](https://github.com/GuardBee/guardbee-mcp/commit/b55faf8d0383545fb5058ca191478680b3f1227a)]:
  - @guardbee/mcp-claude-usage-guard@0.3.0

## 0.2.1

### Patch Changes

- [#340](https://github.com/GuardBee/guardbee-mcp/pull/340) [`58117dd`](https://github.com/GuardBee/guardbee-mcp/commit/58117dd489290abced83fc31edeafd2ebeba4afa) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - CLI commands no longer cut JSON and SARIF output off at 64 KB when stdout is a pipe (`scan --format=sarif | tee report.sarif`, `--format=json | jq`). Output to a file or a terminal was not affected, and the MCP server (no command, or `serve`) is unchanged.
- Updated dependencies [[`58117dd`](https://github.com/GuardBee/guardbee-mcp/commit/58117dd489290abced83fc31edeafd2ebeba4afa)]:
  - @guardbee/mcp-claude-usage-guard@0.2.1

## 0.2.0

### Minor Changes

- [#324](https://github.com/GuardBee/guardbee-mcp/pull/324) [`d8759d1`](https://github.com/GuardBee/guardbee-mcp/commit/d8759d13bd109d0e18e0db8b6f5206e314471065) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - claude-usage-guard: the hooks now raise a foreign-usage alarm the first time a new plan reading shows usage this machine does not explain, or a login switch (`--lang tr`, `--notify` for a desktop notification). Live meter readings from the status line are stored too, and reset times from the two sources are matched.
  
  token-optimizer: a status line (`install-statusline`) with context size, plan meters, time to reset, per-message plan cost, a limit-before-reset warning and the alarm marker; and a PostToolUse hook that warns when one tool result adds more than 10k tokens (`--tool-threshold`).

- [#324](https://github.com/GuardBee/guardbee-mcp/pull/324) [`7a3455d`](https://github.com/GuardBee/guardbee-mcp/commit/7a3455d480af0d7850faf3a5b70cb52d53612bd2) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - claude-usage-guard: `install_hooks` records plan readings automatically from Claude Code's SessionStart and Stop hooks; `plan_forecast` projects the 5-hour and 7-day meters and flags a limit hit before reset; `usage_report` shows each group's share of a 5-hour limit once calibrated.
  
  token-optimizer: a context-budget hook warns you when a session's context passes a threshold (then every further 100k, with the per-message plan cost when calibrated); `measure_mcp_definitions` measures the tokens each MCP server's tool definitions take, over stdio or HTTP, and feeds `optimize_report`.

### Patch Changes

- Updated dependencies [[`d8759d1`](https://github.com/GuardBee/guardbee-mcp/commit/d8759d13bd109d0e18e0db8b6f5206e314471065), [`7a3455d`](https://github.com/GuardBee/guardbee-mcp/commit/7a3455d480af0d7850faf3a5b70cb52d53612bd2)]:
  - @guardbee/mcp-claude-usage-guard@0.2.0

## 0.1.1

### Patch Changes

- [#318](https://github.com/GuardBee/guardbee-mcp/pull/318) [`be30095`](https://github.com/GuardBee/guardbee-mcp/commit/be3009545101a52b0530cab35700f324a31d9675) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - No code changes: first release through the npm trusted publisher (0.1.0 was published by hand).
- Updated dependencies [[`be30095`](https://github.com/GuardBee/guardbee-mcp/commit/be3009545101a52b0530cab35700f324a31d9675)]:
  - @guardbee/mcp-claude-usage-guard@0.1.1
