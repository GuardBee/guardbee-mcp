# @guardbee/mcp-config-auditor

## 0.17.4

### Patch Changes

- [#454](https://github.com/GuardBee/guardbee-mcp/pull/454) [`c54cb22`](https://github.com/GuardBee/guardbee-mcp/commit/c54cb2294bd1b350bb03d6d40d004eb7900d8ef4) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - A directory scan now reads `.mcp.json`, the project config of Claude Code. It was skipped, so its findings were missing. Files that are not MCP configs no longer count toward `--max-files`: in a repository with more than 5,000 files the scan could stop before it reached a config and report nothing.

## 0.17.3

### Patch Changes

- [#444](https://github.com/GuardBee/guardbee-mcp/pull/444) [`9e64f6c`](https://github.com/GuardBee/guardbee-mcp/commit/9e64f6c8cba7ec880ef00c32db78dcfa7d334044) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Link each package page to its guide on guardbee.ai, and point `homepage` at the current address.
- Updated dependencies [[`9e64f6c`](https://github.com/GuardBee/guardbee-mcp/commit/9e64f6c8cba7ec880ef00c32db78dcfa7d334044)]:
  - @guardbee/mcp-rug-pull-detector@0.8.2

## 0.17.2

### Patch Changes

- Updated dependencies [[`3b3081f`](https://github.com/GuardBee/guardbee-mcp/commit/3b3081ff1f7de3911b53dba66e4b7af8daf16f95)]:
  - @guardbee/mcp-rug-pull-detector@0.8.0

## 0.17.1

### Patch Changes

- Updated dependencies [[`86a06a1`](https://github.com/GuardBee/guardbee-mcp/commit/86a06a1c9e1694b9c3b664da9c0e7cd06c7f6271)]:
  - @guardbee/mcp-rug-pull-detector@0.7.0

## 0.17.0

### Minor Changes

- [#431](https://github.com/GuardBee/guardbee-mcp/pull/431) [`11c8649`](https://github.com/GuardBee/guardbee-mcp/commit/11c8649054b19febdf207b20c5e9eb7f7f8ac8b5) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `discover` now checks every server it finds: look-alike package names, auto-approved tools, secrets in the settings, remote servers without encryption or a login, and packages without a fixed version. Before, that took `--include-content-audit`, which is still accepted, and it did not work for Codex, Zed, opencode and servers set up per project in Claude Code. The most serious findings come first.
  
  Without an allowlist, `discover` no longer reports `allowlist_not_configured` and `unreviewed_mcp_server` as findings, so a computer with a clean setup exits with `0`. They are in `notes` in the JSON output, and the inventory sent to the dashboard still has them. If you run `discover` in a script, it can now fail on problems it did not report before; use `--fail-on` to choose the level.
  
  An empty config file, which VS Code can leave behind, is no longer reported as unreadable.

### Patch Changes

- [#424](https://github.com/GuardBee/guardbee-mcp/pull/424) [`4906389`](https://github.com/GuardBee/guardbee-mcp/commit/4906389e1391a26b78cef216f469a93293a003ec) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Installing no longer prints "Unsupported engine" warnings. The Sigstore TUF client, which fetches the trust root for signature checks, now ships inside `@guardbee/guard-core` instead of being a separate dependency. `guardbee lock` needs one package less for signature checks.

- [#424](https://github.com/GuardBee/guardbee-mcp/pull/424) [`03ac820`](https://github.com/GuardBee/guardbee-mcp/commit/03ac820c330752204cb270dee132acb4c479bcdc) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Shorter package descriptions.
- Updated dependencies [[`4906389`](https://github.com/GuardBee/guardbee-mcp/commit/4906389e1391a26b78cef216f469a93293a003ec)]:
  - @guardbee/guard-core@1.15.0

## 0.16.0

### Minor Changes

- [#421](https://github.com/GuardBee/guardbee-mcp/pull/421) [`bf970c1`](https://github.com/GuardBee/guardbee-mcp/commit/bf970c1234ad11c9610928414e368a2b333b299f) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - New `fix` command: pins npm and PyPI packages to their current version and removes auto-approve wildcards. It only shows the changes until you add `--apply`, and keeps a backup. The scan now also reads the version in `--package=name@1.2.3` and `uvx --from name==1.2.3`, which it used to miss.

### Patch Changes

- Updated dependencies [[`bf970c1`](https://github.com/GuardBee/guardbee-mcp/commit/bf970c1234ad11c9610928414e368a2b333b299f)]:
  - @guardbee/guard-core@1.14.0

## 0.15.1

### Patch Changes

- [#419](https://github.com/GuardBee/guardbee-mcp/pull/419) [`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Rewritten README (English and Turkish): what the package does in plain words, how to install it, an example with real output, what it connects to, reads and changes, and its limits.

- [#419](https://github.com/GuardBee/guardbee-mcp/pull/419) [`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Update the Sigstore client (`@sigstore/tuf` 5). It installs fewer packages and no longer brings in versions of `glob` and `minimatch` with known vulnerabilities.
- Updated dependencies [[`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3), [`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3)]:
  - @guardbee/guard-core@1.13.2
  - @guardbee/mcp-rug-pull-detector@0.6.1

## 0.15.0

### Minor Changes

- [#413](https://github.com/GuardBee/guardbee-mcp/pull/413) [`987c56d`](https://github.com/GuardBee/guardbee-mcp/commit/987c56d35179690a746abebbcac55cdc646838fe) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Removed the usage-telemetry client. It was opt-in and off by default; now no GuardBee MCP server can send usage data to GuardBee, `GUARDBEE_TELEMETRY` has no effect, and `@guardbee/mcp-telemetry` is no longer installed.

### Patch Changes

- Updated dependencies [[`987c56d`](https://github.com/GuardBee/guardbee-mcp/commit/987c56d35179690a746abebbcac55cdc646838fe)]:
  - @guardbee/mcp-rug-pull-detector@0.6.0

## 0.14.1

### Patch Changes

- [#392](https://github.com/GuardBee/guardbee-mcp/pull/392) [`f130d0a`](https://github.com/GuardBee/guardbee-mcp/commit/f130d0ac4a13705b77b50110d25f91ed97816d37) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `--grades` no longer stops `discover` when the MCP Index cannot be downloaded: it warns and goes on without grades, so `--upload` still sends the inventory. `--min-grade` still exits 2 without the index, since it is a gate. The fleet install scripts pin 0.14.1.

## 0.14.0

### Minor Changes

- [#390](https://github.com/GuardBee/guardbee-mcp/pull/390) [`9e91620`](https://github.com/GuardBee/guardbee-mcp/commit/9e916209f57dd81c0b975140ab93285ba0b83804) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `--upload` and `--allowlist-from-dashboard` read the API key from the file `GUARDBEE_API_KEY_FILE` names when `GUARDBEE_API_KEY` is not set, and warn when that file is readable by other users. The fleet install scripts in `deploy/mdm` (Jamf and other macOS MDMs, Intune, Linux) use it, so the key is never in a scheduled-task definition or a process listing.

## 0.13.0

### Minor Changes

- [#388](https://github.com/GuardBee/guardbee-mcp/pull/388) [`04d7414`](https://github.com/GuardBee/guardbee-mcp/commit/04d7414ae9e4b1ae9b159da2a4a81a210b600ae4) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `discover` now always reports `proxy_bypass` (a server configured next to the GuardBee gateway instead of behind it), not only with `--include-content-audit`, and the inventory counts them in `summary.bypass`. A fleet inventory uploaded to the dashboard now shows the machines where agents reach MCP servers around the gateway.

## 0.12.2

### Patch Changes

- [#366](https://github.com/GuardBee/guardbee-mcp/pull/366) [`32dbc42`](https://github.com/GuardBee/guardbee-mcp/commit/32dbc425ebbc266e62ba60d1923a7c9b06cf6509) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Fix: a Codex `config.toml` is parsed as TOML with `smol-toml`. The old line reader missed a server written as an inline table under `[mcp_servers]`, read a dotted key such as `env.NODE_OPTIONS` as a plain key, and misread escapes, `"""` strings and `[[...]]` tables. `discover` now sees every server and variable Codex sees. A file that is not valid TOML, or a server field of another type than Codex expects, is reported as unreadable instead of being read in part, as `shadow_config_unreadable` in `discover`, with the line and column of the error and none of the file's text (GHSA-r23x-4cxg-c5f7).
- Updated dependencies [[`3ebb926`](https://github.com/GuardBee/guardbee-mcp/commit/3ebb92677d68119b250741a64f8f5a7f7ce7faf7)]:
  - @guardbee/guard-core@1.11.2

## 0.12.1

### Patch Changes

- [#360](https://github.com/GuardBee/guardbee-mcp/pull/360) [`6dedc2b`](https://github.com/GuardBee/guardbee-mcp/commit/6dedc2ba654f029ec6175563ce65812c74e81744) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `scan_file` reads only a `.json` or `.jsonc` config or a `SKILL.md`, and skips any other path without opening it. A config that does not parse is now reported with the line and column of the error, never with the text the JSON engine quoted from the file, so the result of `scan_file`, `scan_directory` and `discover` no longer carries the start of a file the caller named (GHSA-fwwf-jx49-f4gg).

## 0.12.0

### Minor Changes

- [#349](https://github.com/GuardBee/guardbee-mcp/pull/349) [`6691e0f`](https://github.com/GuardBee/guardbee-mcp/commit/6691e0f628b5a7b526505129b1434036f3dff7df) Thanks [@ayanburak](https://github.com/ayanburak)! - `discoverProjectSources` finds the MCP client files of a project: `.mcp.json`, `.cursor`, `.vscode`, `.gemini`, `.kiro`, `.roo`, `opencode.json` and the guardbee-proxy YAML. It reads the server definitions and keeps no secrets: environment and header values are dropped, arguments and URLs are redacted. The user's home directory is not read. Gemini `httpUrl` servers are now read as remote servers. A file with `servers`, `mcpServers` and `mcp.servers` is read in full. A Codex project config, `.codex/config.toml`, is not read yet: `lock` and `lock verify` warn about it.
  
  New `lock` and `lock verify` commands, experimental: the lock file format and the options may still change in a minor release. `lock` resolves every MCP server the project configures to an exact npm, PyPI or OCI artifact, records its integrity and provenance identity, starts the servers it can at that version to record their tools, prompts and resource templates, and writes `guardbee-lock.json` all at once. A server that does not resolve, or a secret found in the lock text, stops it before anything is written. A server whose listing holds a secret or a definition named `__proto__` is locked without its listing, `unsafe-listing`, with a warning, and the other servers are locked in full; `--live=on` refuses it. Why a server was not listed is a fixed code in the lock, such as `needs-env` or `start-failed`; the words are only printed, with configured secrets removed before the message is cut. The configuration digest covers the command as written, every other field of a server's entry such as `cwd`, `envFile` and `headersHelper`, and the value of every env variable, secrets redacted, which reach the digest only and are never written. Only a secret value is redacted, so a command appended after `API_KEY=…` in `sh -c` code changes the digest. A server whose configuration hides a value from the digest where a change could alter what runs is never started: `lock` records it as `unsafe-config`, and `--live=on` refuses it. The same holds for a server with `envFile` or `docker run --env-file`, and for a package launch the lock cannot pin, such as `npx github:…`, a git or tarball URL, a path, an `npm:` alias, `uvx --from git+…`, `yarn dlx` or `env npx …`. An npm or PyPI package is listed in an empty temporary directory, from the registry it was checked on, with no user, global or project config file, so a `node_modules`, `.npmrc`, `pip.conf` or `uv.toml` in the project does not change what it installs. A local command and an image start in the project root. `lock --dry-run` prints the lock with the same escaping as the JSON report, so a server's text cannot run as a CI workflow command. Text from servers is printed with bidirectional and invisible characters shown as `<U+XXXX>`, and escaped in JSON. A lock entry for an upstream of a `guardbee-proxy.yaml` carries a `gatewayDigest` over its `sandbox`, `network`, `auth`, `protocol`, `transport` and `provenance` settings, so a pull request that loosens one fails `lock verify` with `lock/gateway-config-changed`, high. An entry without one is read, its gateway settings are not checked, and `lock verify` says so once in `notices`, which `VerifyLockResult` and the JSON report carry. The lock file is written through a new temporary file with a random name, never through an existing one, and its directory is flushed after the rename.
  
  `lock verify` checks the project against the lock without an MCP client and fails on a new server, a configuration or version change, another tarball under the locked version, a provenance regression, a changed signer or identity, a name defined in two of `servers`, `mcpServers` and `mcp.servers`, `lock/duplicate-server`, high, and a changed tool, prompt or resource template. A server is started for its live listing only when its configuration and artifact match the lock and its configuration hides no value from the digest; otherwise it is reported as `lock/live-refused`, high, and a locked server that cannot be listed is `lock/live-unavailable`, high as well. In a pull request the lock file is written by the same author as the configuration, so the live listing is also held to a trusted lock: `--base-ref=<ref>` reads `guardbee-lock.json` at a git revision, `--base-lock=<file>` reads a copy, and a GitHub Actions pull request or a GitLab merge request pipeline reads its base branch when it was fetched. A server then starts only when its entry there has the same transport, configuration digest and artifact, and a local command never starts, since the lock does not pin its files. Neither does a server whose configuration names a file of the checkout, through a container mount, a variable that steers docker or podman, or a path in an argument or environment value. An image starts in an empty directory there, so a relative path among its runner's options names nothing of the checkout. A pull request run with no trusted lock starts nothing. `--live=auto` reports such a server as `live skipped` with the reason, and `--live=require` fails it as `lock/live-refused`. It prints text, JSON or SARIF, writes SARIF next to the text with `--sarif-out`, and on GitHub Actions keeps a server's text from running as a workflow command. Exit codes: 0 clean, 1 drift at `--fail-on`, default high, 2 a check that could not run. Two things stay outside the check: the content of a local script the command runs, outside a pull request run, and URL query values, which are redacted. `buildLock`, `verifyLock` and the report formatters are exported for use as a library, and the messages agree in number, such as `1 server matches the lock`. Fix: `audit` read only the first of `mcpServers`, `servers` and `mcp.servers` that a file had, so the servers of the others were never audited. It now audits all of them, and reports a name defined twice as `duplicate_server_name`, high. `guardbee lock` refuses a file with such a name, with exit code 1. The format and every rule are in docs/lockfile.md.
  
  The package now depends on `yaml`. `@guardbee/mcp-rug-pull-detector` for live listing and the four `@sigstore/*` packages for signature checks are optional peer dependencies, loaded only by `lock` and `lock verify` when a check needs them; `discover`, `scan` and the other commands never load them. When one is missing, `lock` and `lock verify` exit 2 and name the package and the install command, and `lock verify` never passes a package whose attestation it could not check; `--live=off` needs no listing package. The package still runs on Node.js 18: the Sigstore packages need Node.js 20.17 or 22.9 and later, and on an older Node.js such a check cannot run and `lock` or `lock verify` exits 2 with that reason.

### Patch Changes

- Updated dependencies [[`e8e6b75`](https://github.com/GuardBee/guardbee-mcp/commit/e8e6b75e63efb216ae39447ee8f4e91b62fc3e8e), [`3eb6773`](https://github.com/GuardBee/guardbee-mcp/commit/3eb67733fa19ebc7763ad5ee59ab843705a4ddb1)]:
  - @guardbee/guard-core@1.11.0
  - @guardbee/mcp-rug-pull-detector@0.5.0

## 0.11.1

### Patch Changes

- [#340](https://github.com/GuardBee/guardbee-mcp/pull/340) [`58117dd`](https://github.com/GuardBee/guardbee-mcp/commit/58117dd489290abced83fc31edeafd2ebeba4afa) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - CLI commands no longer cut JSON and SARIF output off at 64 KB when stdout is a pipe (`scan --format=sarif | tee report.sarif`, `--format=json | jq`). Output to a file or a terminal was not affected, and the MCP server (no command, or `serve`) is unchanged.
- Updated dependencies [[`58117dd`](https://github.com/GuardBee/guardbee-mcp/commit/58117dd489290abced83fc31edeafd2ebeba4afa)]:
  - @guardbee/guard-core@1.8.0

## 0.11.0

### Minor Changes

- [#327](https://github.com/GuardBee/guardbee-mcp/pull/327) [`6aa6450`](https://github.com/GuardBee/guardbee-mcp/commit/6aa6450e48b2d255b29431d07aab3f06aa14a6d8) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `guardbee-owasp-scan installed`: find every MCP server configured on the machine, connect to each and audit its tools in one command. Reports tool poisoning and toxic flows per server, lethal trifectas and tool shadowing that only exist across servers, tool definitions that changed since the last run (pins in `~/.guardbee/tool-pins`) and Shadow MCP against an allowlist. Remote servers use the headers from their config and fall back to legacy SSE; local servers start only with `--run-stdio`. `live --url` also falls back to SSE.
  
  Discovery now reads Codex (`~/.codex/config.toml`), Kiro, Copilot CLI, Amazon Q, LM Studio, Roo Code and opencode configs.

### Patch Changes

- Updated dependencies [[`2c3904d`](https://github.com/GuardBee/guardbee-mcp/commit/2c3904de62c20e536a07663c891500bec7ab4dd0)]:
  - @guardbee/guard-core@1.7.0

## 0.10.0

### Minor Changes

- [#315](https://github.com/GuardBee/guardbee-mcp/pull/315) [`8ae54fc`](https://github.com/GuardBee/guardbee-mcp/commit/8ae54fc721676a1e94fffb2028251d06ddec9bb6) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - security-proxy ([#309](https://github.com/GuardBee/guardbee-mcp/issues/309), bypass and resilience):
  - Approvals over MCP 2026-07-28 are single-use: a signed `requestState` and its answer sent again no longer run the approved call a second time. Each state carries a nonce and is accepted once, in the process and across replicas through the shared `state` counters.
  - `guardbee-proxy init` records what it leaves outside the proxy (SSE, disabled, below `--min-grade`) in the audit log; `guardbee-proxy report` lists the latest run's servers under "MCP servers outside the proxy".
  - With `audit.includePayloads: true`, credentials in logged arguments and results are masked (personal data is kept as before).
  - Upstream error messages are masked like results before they reach the agent or a trace span.
  - The client config backup `init` writes is mode 0600.
  - A SIEM or dashboard queue that overflows during an outage warns once, and reports how many events were dropped when the destination is back.
  - README: Bypass and Resilience section.
  
  mcp-config-auditor: new `proxy_bypass` finding (high, MCP09:2025) for a server that runs next to the GuardBee gateway in the same client config instead of behind it.

## 0.9.0

### Minor Changes

- [#268](https://github.com/GuardBee/guardbee-mcp/pull/268) [`53949c6`](https://github.com/GuardBee/guardbee-mcp/commit/53949c627192b2eb3c6eee8cc28341a6eacb7058) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Fleet-wide shadow MCP inventory:
  
  - `discover --allowlist-from-dashboard` checks every machine against the organization allowlist managed in the GuardBee dashboard (merged with `--allowlist`).
  - `--grades` adds MCP Index grades to the uploaded inventory.
  - `fetchDashboardAllowlist`, `allowlistUrlFor` and `inventoryKey` are exported.
  - FLEET.md has Jamf, Intune, systemd and CI recipes.

- [#264](https://github.com/GuardBee/guardbee-mcp/pull/264) [`fb81d57`](https://github.com/GuardBee/guardbee-mcp/commit/fb81d57371b9e06a3ff6c05a8877717276e51a89) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - GuardBee MCP Index: A–F trust grades for the servers in the official MCP Registry, rebuilt weekly from their published packages (static scan with the GuardBee scanners, OSV vulnerabilities and malware, Sigstore build provenance, maintenance; rubric in packages/mcp-index/RUBRIC.md).
  
  - guard-core: `loadMcpIndex` (downloads the whole index, cached for a day, so lookups send no names), `lookupMcpGrade` (by what a command launches: npm, PyPI, image), `gradeBelow`, `isMcpGrade`, index types.
  - mcp-config-auditor: `--grades` on `scan <file>` and `discover` shows each server's grade; `--min-grade=<A-F>` reports servers below it (`mcp_index_grade_below_minimum`, MCP04); `--index-url`, `--offline`.
  - security-proxy: `guardbee-proxy init --grades` shows the grades; `--min-grade <A-F>` leaves servers below it out of both the gateway and the client config (they stay in the backup).

### Patch Changes

- Updated dependencies [[`2b600e1`](https://github.com/GuardBee/guardbee-mcp/commit/2b600e19a04dd645100937dd713685b01bd8ecba), [`ca17dea`](https://github.com/GuardBee/guardbee-mcp/commit/ca17dea9e1167efcbe36ac0c8b73b3fe3ca941ae), [`fb81d57`](https://github.com/GuardBee/guardbee-mcp/commit/fb81d57371b9e06a3ff6c05a8877717276e51a89)]:
  - @guardbee/guard-core@1.5.0

## 0.8.1

### Patch Changes

- [#247](https://github.com/GuardBee/guardbee-mcp/pull/247) [`30cc59d`](https://github.com/GuardBee/guardbee-mcp/commit/30cc59d169b9e0146e5ca785de7536c4dc4e98b9) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Tool schemas are now declared with `z.object(...)` instead of raw Zod shapes, which MCP SDK v2 deprecates. The JSON Schema sent to clients is unchanged.

## 0.8.0

### Minor Changes

- [#245](https://github.com/GuardBee/guardbee-mcp/pull/245) [`29bac2f`](https://github.com/GuardBee/guardbee-mcp/commit/29bac2f679cf97fd48d3d09eef80f328d77f5655) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Move to the MCP TypeScript SDK v2: every server now speaks MCP 2026-07-28 as well as 2025-11-25, choosing per connection (`serveStdio`). Tools without arguments no longer declare an empty input schema. The rug-pull detector and owasp-scan connect to target servers with version negotiation, so they read servers on either revision. `instrumentServer` from `@guardbee/mcp-telemetry` accepts an SDK v1 or v2 server.

### Patch Changes

- Updated dependencies [[`29bac2f`](https://github.com/GuardBee/guardbee-mcp/commit/29bac2f679cf97fd48d3d09eef80f328d77f5655)]:
  - @guardbee/mcp-telemetry@0.3.1

## 0.7.0

### Minor Changes

- [#219](https://github.com/GuardBee/guardbee-mcp/pull/219) [`69b9796`](https://github.com/GuardBee/guardbee-mcp/commit/69b9796faea2f324c65d59b49d2a924da064ba93) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Provenance for PyPI packages and container images. `uvx` / `uv tool run` upstreams are checked against PEP 740 attestations (every file of the release, signed by its Trusted Publisher's workflow) and pinned to `pkg==<version>`; `docker run` / `podman run` upstreams resolve the tag to a digest, verify the image's cosign keyless signature (expected signer: the image owner's GitHub account on ghcr.io, or `provenance.signers`) and run pinned to `image@sha256:…`. `guardbee-proxy provenance --format sarif` writes the findings for code scanning. guard-core adds `checkPypiProvenance`, `checkOciProvenance`, `parseImageReference` and `pypiAttestationToBundle`, and `parseLaunch` skips uvx options that take a value. mcp-config-auditor flags `docker run` servers started by tag (`unpinned_container_image`).

## 0.6.2

### Patch Changes

- [#189](https://github.com/GuardBee/guardbee-mcp/pull/189) [`d6b75fe`](https://github.com/GuardBee/guardbee-mcp/commit/d6b75fe26af9f074d87d92d063b6f355fdcc61d3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - - **Node 22 for the proxy, document-scanner and security-suite** (`engines.node: ">=22"`): ldapts 9 and unpdf, which they depend on, require it. Node 18 and 20 are past end of life; the other packages still run on Node 18.
  - **`require()` works for every ESM package**: each `exports` entry gains a `default` condition next to `import` (Node 20.19+ / 22.12+ can `require()` ESM), so `require("@guardbee/mcp-secret-scanner")` no longer fails with ERR_PACKAGE_PATH_NOT_EXPORTED.
  - **`guardbee-proxy --help` / `--version`** print usage and the version instead of failing with "No proxy target configured"; **`guardbee-gateway --help` / `--version`** no longer start the stdio server, and an unknown argument is an error.
  - The proxy's npm description starts with "MCP security gateway" again.

## 0.6.1

### Patch Changes

- [#178](https://github.com/GuardBee/guardbee-mcp/pull/178) [`c89dc93`](https://github.com/GuardBee/guardbee-mcp/commit/c89dc93bd04e53bc8b72806f279531676b8defcc) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - MCP tools are registered with `server.registerTool(name, { description, inputSchema, annotations }, handler)` instead of the deprecated `server.tool(...)` (132 registrations, no change to tool names, descriptions or parameters). `@modelcontextprotocol/sdk` is now required at `^1.30.0` instead of `^1.0.0` / `>=1.0.0`, so an install cannot resolve an old SDK the code was never tested with. `@guardbee/mcp-telemetry`'s `instrumentServer` wraps `registerTool` as well as `tool`.

- [#175](https://github.com/GuardBee/guardbee-mcp/pull/175) [`341a283`](https://github.com/GuardBee/guardbee-mcp/commit/341a2839d56a312f1cb1998a523eb7ea985345db) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Smaller npm packages (55% less unpacked in total; the proxy 944 → 513 kB): source maps and compiled tests are no longer published (the sources they point at never were), and the translated READMEs stay on GitHub, linked from the English one. Package descriptions now start with what people search for ("MCP gateway and LLM firewall", "Secret scanner for code, git history and AI agent transcripts") and carry more search keywords.
- Updated dependencies [[`12487ab`](https://github.com/GuardBee/guardbee-mcp/commit/12487abec2f0a8bc00b04fee1f8b62e64329c98b), [`c89dc93`](https://github.com/GuardBee/guardbee-mcp/commit/c89dc93bd04e53bc8b72806f279531676b8defcc), [`341a283`](https://github.com/GuardBee/guardbee-mcp/commit/341a2839d56a312f1cb1998a523eb7ea985345db)]:
  - @guardbee/mcp-telemetry@0.3.0

## 0.6.0

### Minor Changes

- [#172](https://github.com/GuardBee/guardbee-mcp/pull/172) [`9ae575f`](https://github.com/GuardBee/guardbee-mcp/commit/9ae575f89aa40b13463460504f12b70011c14947) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `security-suite` now covers every GuardBee scanner and auditor (29 packages, 124 MCP tools). `guardbee serve` serves the recommended group by default (owasp-scan, secret-scanner, prompt-injection-scanner, toxic-flow-auditor, mcp-config-auditor, dependency-auditor: 31 tools); `--tools=` (or `GUARDBEE_SUITE_TOOLS`) takes groups (`code`, `supply-chain`, `network`, `platform`, `all`) and package ids. Tool names carry their package's prefix (`secrets_scan_text`, `injection_scan_text`) so packages do not collide. `guardbee <package-id> <args>` runs any package's CLI and `guardbee list` lists them; the old `secret-scan`, `dep-audit`, `ssl-inspect` and `dns-check` shortcuts still work. With no arguments and no terminal on stdin (an MCP client starting it), the suite now serves instead of printing help, and its MCP Registry entry passes `serve`.
  
  **Breaking for `guardbee serve` users:** the five plain tool names (`scan_directory`, `scan_file`, `audit_dependencies`, `inspect_ssl`, `check_dns`) are now prefixed package tools; see "Upgrading from 0.2" in the README.
  
  Every scanner and auditor package exports `registerTools(server)`, which registers its MCP tools on a given `McpServer`; `startServer()` uses it.

### Patch Changes

- [#170](https://github.com/GuardBee/guardbee-mcp/pull/170) [`c71f728`](https://github.com/GuardBee/guardbee-mcp/commit/c71f7284c88f36435d0b2f951d5f167781f89395) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Package hygiene: every package now ships its LICENSE and CHANGELOG.md, and has a homepage (its guardbee.ai page), a bugs link, `engines.node` and the `guardbee`, `mcp` and `security` keywords. READMEs gain npm badges and a feedback section pointing to GitHub Discussions; the owasp-scan README documents every mode, option, MCP tool and the OWASP coverage.
  
  **Telemetry is now opt-in.** Nothing is sent unless `GUARDBEE_TELEMETRY=1` (or `true`/`on`/`yes`) is set; `GUARDBEE_TELEMETRY=0` is no longer needed. When it is on, the one-time stderr notice says what is sent and to which endpoint.
- Updated dependencies [[`c71f728`](https://github.com/GuardBee/guardbee-mcp/commit/c71f7284c88f36435d0b2f951d5f167781f89395)]:
  - @guardbee/mcp-telemetry@0.2.0

## 0.5.0

### Minor Changes

- [#137](https://github.com/GuardBee/guardbee-mcp/pull/137) [`29b478f`](https://github.com/GuardBee/guardbee-mcp/commit/29b478f7106d6001cf113e8c2ed112a9d83ad7c9) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Shadow MCP discovery: also reads Gemini CLI, Cline and Zed configs (JSON with comments, `context_servers`) and Claude Code's per-project servers; `discover --format=json` adds a secret-free inventory (env and header names only, redacted arguments and URLs, package version and pinning, findings per server); `--upload` sends it to the GuardBee dashboard with a workspace API key.

## 0.4.1

### Patch Changes

- [#75](https://github.com/GuardBee/guardbee-mcp/pull/75) [`f3b785f`](https://github.com/GuardBee/guardbee-mcp/commit/f3b785fe9454f80720ec36468fee9f5b2e9a70ed) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - docs: add Chinese (ZH) README translation and short summaries in Japanese, Korean, Brazilian Portuguese, Spanish and German (JA.md, KO.md, PT-BR.md, ES.md, DE.md), with an eight-language switcher
- Updated dependencies [[`f3b785f`](https://github.com/GuardBee/guardbee-mcp/commit/f3b785fe9454f80720ec36468fee9f5b2e9a70ed)]:
  - @guardbee/mcp-telemetry@0.1.4

## 0.4.0

### Minor Changes

- [#33](https://github.com/GuardBee/guardbee-mcp/pull/33) [`16634d3`](https://github.com/GuardBee/guardbee-mcp/commit/16634d383623d377de696027112c0618decc092d) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Add OWASP MCP09 Shadow MCP host discovery (`discover` CLI + MCP tools) with organization allowlist matching for server names, packages, and remote hosts.

## 0.3.0

### Minor Changes

- [#8](https://github.com/GuardBee/guardbee-mcp/pull/8) [`e9cd29c`](https://github.com/GuardBee/guardbee-mcp/commit/e9cd29c9e92f9ce02e7f26d7c8a37ccdb782afe9) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Audit agent SKILL.md files for unrestricted shell and write tools, instruction override, credential reads, literal secrets, and lookalike skill names.

## 0.2.0

### Minor Changes

- [#6](https://github.com/GuardBee/guardbee-mcp/pull/6) [`7f0e01f`](https://github.com/GuardBee/guardbee-mcp/commit/7f0e01f9b15e033928c395ccffbb0118842a604c) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Add an MCP client-config auditor, live tool-catalog poisoning checks, cross-server tool shadowing, and proxy guards for tool-result injection and mid-session definition drift. Findings that these checks emit carry OWASP MCP Top 10 tags.

### Patch Changes

- Updated dependencies [[`72a8129`](https://github.com/GuardBee/guardbee-mcp/commit/72a81293820c7d41047bca38ccc25ed6fa676297)]:
  - @guardbee/mcp-telemetry@0.1.3
