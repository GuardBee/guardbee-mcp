# @guardbee/mcp-dependency-auditor

## 0.10.0

### Minor Changes

- [#473](https://github.com/GuardBee/guardbee-mcp/pull/473) [`f1d7466`](https://github.com/GuardBee/guardbee-mcp/commit/f1d7466b9500adc194cf7beaff1c74255efd5b14) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - A folder without dependencies no longer fails the run: the CLI exits with 0 and says that nothing was checked. A missing folder, or a manifest that is there but cannot be read, still exits with 2. SARIF findings from a subfolder now point at the right file (`packages/api/package.json` instead of `package.json`).

## 0.9.2

### Patch Changes

- [#444](https://github.com/GuardBee/guardbee-mcp/pull/444) [`9e64f6c`](https://github.com/GuardBee/guardbee-mcp/commit/9e64f6c8cba7ec880ef00c32db78dcfa7d334044) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Link each package page to its guide on guardbee.ai, and point `homepage` at the current address.

## 0.9.1

### Patch Changes

- [#419](https://github.com/GuardBee/guardbee-mcp/pull/419) [`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Rewritten README (English and Turkish): what the package does in plain words, how to install it, an example with real output, what it connects to, reads and changes, and its limits.

## 0.9.0

### Minor Changes

- [#413](https://github.com/GuardBee/guardbee-mcp/pull/413) [`987c56d`](https://github.com/GuardBee/guardbee-mcp/commit/987c56d35179690a746abebbcac55cdc646838fe) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Removed the usage-telemetry client. It was opt-in and off by default; now no GuardBee MCP server can send usage data to GuardBee, `GUARDBEE_TELEMETRY` has no effect, and `@guardbee/mcp-telemetry` is no longer installed.

## 0.8.3

### Patch Changes

- [#340](https://github.com/GuardBee/guardbee-mcp/pull/340) [`58117dd`](https://github.com/GuardBee/guardbee-mcp/commit/58117dd489290abced83fc31edeafd2ebeba4afa) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - CLI commands no longer cut JSON and SARIF output off at 64 KB when stdout is a pipe (`scan --format=sarif | tee report.sarif`, `--format=json | jq`). Output to a file or a terminal was not affected, and the MCP server (no command, or `serve`) is unchanged.

## 0.8.2

### Patch Changes

- [#296](https://github.com/GuardBee/guardbee-mcp/pull/296) [`a94c0b3`](https://github.com/GuardBee/guardbee-mcp/commit/a94c0b3ec8e83542137b69fc8cc0c4a139ea2159) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - OWASP path scan can now cover MCP04 and MCP06 in one pass: `--with-supply-chain` / `withSupplyChain` runs dependency-auditor (OSV) and slopsquat-scanner; `--with-content` / `withContent` runs prompt-injection-scanner. Categories left off appear in the report's `notRun` field. dependency-auditor exports `auditDirectory` / `vulnsAsFindings` for meta-scanners.

## 0.8.1

### Patch Changes

- [#247](https://github.com/GuardBee/guardbee-mcp/pull/247) [`30cc59d`](https://github.com/GuardBee/guardbee-mcp/commit/30cc59d169b9e0146e5ca785de7536c4dc4e98b9) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Tool schemas are now declared with `z.object(...)` instead of raw Zod shapes, which MCP SDK v2 deprecates. The JSON Schema sent to clients is unchanged.

## 0.8.0

### Minor Changes

- [#245](https://github.com/GuardBee/guardbee-mcp/pull/245) [`29bac2f`](https://github.com/GuardBee/guardbee-mcp/commit/29bac2f679cf97fd48d3d09eef80f328d77f5655) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Move to the MCP TypeScript SDK v2: every server now speaks MCP 2026-07-28 as well as 2025-11-25, choosing per connection (`serveStdio`). Tools without arguments no longer declare an empty input schema. The rug-pull detector and owasp-scan connect to target servers with version negotiation, so they read servers on either revision. `instrumentServer` from `@guardbee/mcp-telemetry` accepts an SDK v1 or v2 server.

### Patch Changes

- Updated dependencies [[`29bac2f`](https://github.com/GuardBee/guardbee-mcp/commit/29bac2f679cf97fd48d3d09eef80f328d77f5655)]:
  - @guardbee/mcp-telemetry@0.3.1

## 0.7.2

### Patch Changes

- [#189](https://github.com/GuardBee/guardbee-mcp/pull/189) [`d6b75fe`](https://github.com/GuardBee/guardbee-mcp/commit/d6b75fe26af9f074d87d92d063b6f355fdcc61d3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - - **Node 22 for the proxy, document-scanner and security-suite** (`engines.node: ">=22"`): ldapts 9 and unpdf, which they depend on, require it. Node 18 and 20 are past end of life; the other packages still run on Node 18.
  - **`require()` works for every ESM package**: each `exports` entry gains a `default` condition next to `import` (Node 20.19+ / 22.12+ can `require()` ESM), so `require("@guardbee/mcp-secret-scanner")` no longer fails with ERR_PACKAGE_PATH_NOT_EXPORTED.
  - **`guardbee-proxy --help` / `--version`** print usage and the version instead of failing with "No proxy target configured"; **`guardbee-gateway --help` / `--version`** no longer start the stdio server, and an unknown argument is an error.
  - The proxy's npm description starts with "MCP security gateway" again.

## 0.7.1

### Patch Changes

- [#178](https://github.com/GuardBee/guardbee-mcp/pull/178) [`c89dc93`](https://github.com/GuardBee/guardbee-mcp/commit/c89dc93bd04e53bc8b72806f279531676b8defcc) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - MCP tools are registered with `server.registerTool(name, { description, inputSchema, annotations }, handler)` instead of the deprecated `server.tool(...)` (132 registrations, no change to tool names, descriptions or parameters). `@modelcontextprotocol/sdk` is now required at `^1.30.0` instead of `^1.0.0` / `>=1.0.0`, so an install cannot resolve an old SDK the code was never tested with. `@guardbee/mcp-telemetry`'s `instrumentServer` wraps `registerTool` as well as `tool`.

- [#175](https://github.com/GuardBee/guardbee-mcp/pull/175) [`341a283`](https://github.com/GuardBee/guardbee-mcp/commit/341a2839d56a312f1cb1998a523eb7ea985345db) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Smaller npm packages (55% less unpacked in total; the proxy 944 → 513 kB): source maps and compiled tests are no longer published (the sources they point at never were), and the translated READMEs stay on GitHub, linked from the English one. Package descriptions now start with what people search for ("MCP gateway and LLM firewall", "Secret scanner for code, git history and AI agent transcripts") and carry more search keywords.
- Updated dependencies [[`12487ab`](https://github.com/GuardBee/guardbee-mcp/commit/12487abec2f0a8bc00b04fee1f8b62e64329c98b), [`c89dc93`](https://github.com/GuardBee/guardbee-mcp/commit/c89dc93bd04e53bc8b72806f279531676b8defcc), [`341a283`](https://github.com/GuardBee/guardbee-mcp/commit/341a2839d56a312f1cb1998a523eb7ea985345db)]:
  - @guardbee/mcp-telemetry@0.3.0

## 0.7.0

### Minor Changes

- [#172](https://github.com/GuardBee/guardbee-mcp/pull/172) [`9ae575f`](https://github.com/GuardBee/guardbee-mcp/commit/9ae575f89aa40b13463460504f12b70011c14947) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `security-suite` now covers every GuardBee scanner and auditor (29 packages, 124 MCP tools). `guardbee serve` serves the recommended group by default (owasp-scan, secret-scanner, prompt-injection-scanner, toxic-flow-auditor, mcp-config-auditor, dependency-auditor: 31 tools); `--tools=` (or `GUARDBEE_SUITE_TOOLS`) takes groups (`code`, `supply-chain`, `network`, `platform`, `all`) and package ids. Tool names carry their package's prefix (`secrets_scan_text`, `injection_scan_text`) so packages do not collide. `guardbee <package-id> <args>` runs any package's CLI and `guardbee list` lists them; the old `secret-scan`, `dep-audit`, `ssl-inspect` and `dns-check` shortcuts still work. With no arguments and no terminal on stdin (an MCP client starting it), the suite now serves instead of printing help, and its MCP Registry entry passes `serve`.
  
  **Breaking for `guardbee serve` users:** the five plain tool names (`scan_directory`, `scan_file`, `audit_dependencies`, `inspect_ssl`, `check_dns`) are now prefixed package tools; see "Upgrading from 0.2" in the README.
  
  Every scanner and auditor package exports `registerTools(server)`, which registers its MCP tools on a given `McpServer`; `startServer()` uses it.

### Patch Changes

- [#170](https://github.com/GuardBee/guardbee-mcp/pull/170) [`c71f728`](https://github.com/GuardBee/guardbee-mcp/commit/c71f7284c88f36435d0b2f951d5f167781f89395) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Package hygiene: every package now ships its LICENSE and CHANGELOG.md, and has a homepage (its guardbee.ai page), a bugs link, `engines.node` and the `guardbee`, `mcp` and `security` keywords. READMEs gain npm badges and a feedback section pointing to GitHub Discussions; the owasp-scan README documents every mode, option, MCP tool and the OWASP coverage.
  
  **Telemetry is now opt-in.** Nothing is sent unless `GUARDBEE_TELEMETRY=1` (or `true`/`on`/`yes`) is set; `GUARDBEE_TELEMETRY=0` is no longer needed. When it is on, the one-time stderr notice says what is sent and to which endpoint.
- Updated dependencies [[`c71f728`](https://github.com/GuardBee/guardbee-mcp/commit/c71f7284c88f36435d0b2f951d5f167781f89395)]:
  - @guardbee/mcp-telemetry@0.2.0

## 0.6.0

### Minor Changes

- [#89](https://github.com/GuardBee/guardbee-mcp/pull/89) [`1ceb3ff`](https://github.com/GuardBee/guardbee-mcp/commit/1ceb3ff71f049c077445241b03c7a6985dea13c3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - feat: audit Rust, Go, Ruby and PHP projects
  
  `audit` and the `audit_directory` MCP tool now also read four more ecosystems:
  
  | Ecosystem | File | Dev dependencies | Other handling |
  |---|---|---|---|
  | crates.io | `Cargo.lock` | from `[dev-dependencies]` in `Cargo.toml` | git crates skipped |
  | Go | `go.mod` | — | `// indirect` modules have no path; `replace` directives applied; local replacements skipped |
  | RubyGems | `Gemfile.lock` | from the `Gemfile`'s development/test groups | platform builds such as `nokogiri-1.19.4-x86_64-linux` merged into one release; GIT/PATH gems skipped |
  | Packagist | `composer.lock` | `packages-dev` | `dev-*` branches skipped |
  
  All four get dependency paths where the file records the graph, so Go is limited to direct modules.
  
  Other changes:
  - `audit-pkg` and `audit_package` accept `Packagist`.
  - Fix versions keep the installed version style (`v0.10.0 → v0.38.0`).
  - SARIF locations now point at the file each finding was read from (e.g. `pnpm-lock.yaml`, `Cargo.lock`) instead of always `package.json` / `requirements.txt` / `pom.xml`.

## 0.5.0

### Minor Changes

- [#86](https://github.com/GuardBee/guardbee-mcp/pull/86) [`98f6c7d`](https://github.com/GuardBee/guardbee-mcp/commit/98f6c7d95faf1c23ea679a116ec2e78d4d6e4661) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - feat: correct fix versions and a one-upgrade-per-package fix plan
  
  - **Branch-aware fix versions:** The fix version came from the first `fixed` event in an advisory, whatever the installed version. `next-auth@5.0.0-beta.31` was told to "upgrade" to `4.24.15`. Fix versions now follow the installed release line, and versions are ordered per ecosystem: SemVer for npm, crates.io and Go; PEP 440 for PyPI; Maven/RubyGems-style otherwise.
  - **Fix plan:** The report and MCP output start with a fix plan that names, for each vulnerable package, the smallest listed version clearing every advisory. Examples: `log4j-core 2.14.1 → 2.25.4 (fixes 7/7)`, where 2.15.0 alone would leave six open. The plan also lists advisories that stay open and flags major-version jumps.
  - **JSON:** Output adds `guardbee.upgrade` per package.
  - **API:** `planUpgrade`, `isAffected` and `compareVersions` are exported. `getFixedVersion(vuln, name)` keeps its old behaviour; pass `version` and `ecosystem` for the branch-aware result.

- [#87](https://github.com/GuardBee/guardbee-mcp/pull/87) [`649ecae`](https://github.com/GuardBee/guardbee-mcp/commit/649ecaed08bdefd60c75732be44158c37e53ef22) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - feat: show how each vulnerable package gets installed; stop double-counting duplicated releases
  
  - **Dependency paths:** Findings now carry the shortest dependency path from a direct dependency, for example `Path : express@4.21.2 › proxy-addr@2.0.7`. Each fix-plan line names the direct dependency to bump (`← via express@4.21.2`). Paths are read from `package-lock.json` v2/v3 (using Node's `node_modules` resolution), pnpm v5/v6/v9, yarn v1/Berry, bun and uv lockfiles. SARIF messages and JSON (`path`) include them too.
  - **Duplicate releases:** When a lockfile lists one release at several install paths, it is now queried and reported once. On a real 1,054-package project, 14 releases were listed more than once and `nanoid@3.3.16` was reported twice.
  - **Mixed dev/prod copies:** A release with both a dev copy and a production copy is classified as production; before, the first copy seen decided.

## 0.4.0

### Minor Changes

- [#84](https://github.com/GuardBee/guardbee-mcp/pull/84) [`0eb555a`](https://github.com/GuardBee/guardbee-mcp/commit/0eb555a3e4a9635fb7a33f7b0b3e2de668585e3f) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - feat: prioritize findings with CISA KEV and FIRST EPSS; gate CI on them
  
  - **Enrichment:** Each finding with a CVE alias gets CISA KEV data (exploited in the wild, ransomware use) and FIRST EPSS data (probability of exploitation in the next 30 days). Only CVE IDs are sent. KEV is fetched once per run, and EPSS in cached batches of 100.
  - **Ordering:** The text report lists findings as malware → KEV → severity → EPSS, with a 🔥 banner for exploited CVEs. SARIF tags them `known-exploited`, and JSON adds `guardbee.kev` / `guardbee.epss`.
  - **New CLI and `guardbee.yml` settings:**
    - `--fail-on-kev` / `fail-on-kev`
    - `--fail-on-epss=<0-1>` / `fail-on-epss`
    - `--fail-on=none`, which turns the severity gate off
    - `--no-exploit-data` / `exploit-data: false`
  - **MCP:** All MCP tools accept `exploitData` (default `true`).
  - **Failure handling:** If a source is unreachable, the report says so and still succeeds. A `--fail-on-kev` / `--fail-on-epss` gate fails with exit 2 instead of passing on missing data.
  - **Fixes:** An explicit `--fail-on=high` now overrides `fail-on` in `guardbee.yml`; it used to be ignored because it equals the default. An invalid `--fail-on` or EPSS threshold is now an error; `--fail-on=hgh` used to act as `high`.

## 0.3.0

### Minor Changes

- [#82](https://github.com/GuardBee/guardbee-mcp/pull/82) [`7f87277`](https://github.com/GuardBee/guardbee-mcp/commit/7f872776b62f37f39b60bc35aa0022a61b97b66f) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - feat: read exact versions from pnpm, yarn, bun, uv, Poetry and Pipenv lockfiles
  
  The auditor now reads `pnpm-lock.yaml` (v5/v6/v9), `yarn.lock` (v1 and Berry), `bun.lock` and `npm-shrinkwrap.json` alongside `package-lock.json`, and `uv.lock`, `poetry.lock` and `Pipfile.lock` for Python. Projects using these package managers were previously audited only on the direct dependencies in `package.json` or `requirements.txt`, with versions guessed from ranges. They are now audited on every locked package, including transitive ones.
  
  When the lockfile does not mark dev packages (pnpm v9, yarn, bun, uv), they are told apart by walking the dependency graph from the project's production and dev roots. `--include-dev` / `includeDevDeps` now also applies to Python dev groups. Workspace members in `package-lock.json` are no longer sent to OSV as registry packages. In text mode the CLI prints which file each ecosystem was read from.

- [#82](https://github.com/GuardBee/guardbee-mcp/pull/82) [`fb28be0`](https://github.com/GuardBee/guardbee-mcp/commit/fb28be0bf134ba6334d82a4cdef31484ed93a080) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - feat: flag known-malicious package versions; merge duplicate advisories; stop truncating piped JSON/SARIF output
  
  - **Malware:** OpenSSF `MAL-*` records carry no severity score, so they were reported as UNKNOWN and passed `--fail-on`. The hijacked `chalk@5.6.1` from September 2025 exited 0. Releases with a `MAL-*` ID or alias, or an advisory classified CWE-506, are now critical. They are listed first with a removal and credential-rotation action, tagged `malicious` in SARIF, and marked `guardbee.malicious` in JSON.
  - **Duplicates:** OSV often returns one issue under several IDs that alias each other (GHSA + PYSEC for PyPI, GHSA + MAL for malware). They are now merged into one finding. `requests@2.19.0` reports 5 vulnerabilities instead of 10. The merged record keeps every ID, so `ignore` entries still match any of them.
  - **Truncated output:** The CLI called `process.exit()` right after writing the report, which cut piped output at 64 KB and left `--format=json | jq` with invalid JSON on larger projects. It now sets `process.exitCode` and lets stdout drain.
  - **JSON annotations:** Each finding in JSON output now carries `guardbee: { severity, malicious, fixedVersion }`, the verdict the CLI acted on.

## 0.2.6

### Patch Changes

- [#79](https://github.com/GuardBee/guardbee-mcp/pull/79) [`8a02c59`](https://github.com/GuardBee/guardbee-mcp/commit/8a02c59258eb7a92b40036b7692aa506c17a39d0) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - fix: fetch full OSV advisories so findings have real severity, summary, CVE aliases and fix versions
  
  OSV's `querybatch` endpoint returns only `{ id, modified }` for each vulnerability. Every finding was therefore reported as UNKNOWN with no summary or fix, `--fail-on` never failed a build, and `ignore` entries given as CVE IDs never matched. The auditor now fetches each advisory from `/v1/vulns/{id}`. Fetches are de-duplicated, run in parallel, cached and retried on 429/5xx. The auditor also follows `next_page_token`, and it fails with an error instead of passing when an advisory cannot be fetched.

## 0.2.5

### Patch Changes

- [#75](https://github.com/GuardBee/guardbee-mcp/pull/75) [`f3b785f`](https://github.com/GuardBee/guardbee-mcp/commit/f3b785fe9454f80720ec36468fee9f5b2e9a70ed) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - docs: add Chinese (ZH) README translation and short summaries in Japanese, Korean, Brazilian Portuguese, Spanish and German (JA.md, KO.md, PT-BR.md, ES.md, DE.md), with an eight-language switcher
- Updated dependencies [[`f3b785f`](https://github.com/GuardBee/guardbee-mcp/commit/f3b785fe9454f80720ec36468fee9f5b2e9a70ed)]:
  - @guardbee/mcp-telemetry@0.1.4

## 0.2.3

### Patch Changes

- [#4](https://github.com/GuardBee/guardbee-mcp/pull/4) [`72a8129`](https://github.com/GuardBee/guardbee-mcp/commit/72a81293820c7d41047bca38ccc25ed6fa676297) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Fix MCP contracts that disagreed with the implementation: dependency-auditor no longer claims Cargo manifest scanning and parses npm lockfile names, PEP 621 pyproject files, and CVSS vectors; rug-pull `--no-auto-baseline` does not report a baseline it did not save; the security proxy honors warn mode and `PROXY_*` settings; scanners reject a non-positive `maxFiles` and document exclude entries as path substrings. `@guardbee/mcp-telemetry` now has a CommonJS export so the CommonJS `db-gateway` and `security-proxy` binaries can load it.
- Updated dependencies [[`72a8129`](https://github.com/GuardBee/guardbee-mcp/commit/72a81293820c7d41047bca38ccc25ed6fa676297)]:
  - @guardbee/mcp-telemetry@0.1.3

## 0.2.2

### Patch Changes

- Fix each package's `repository` field to point at the actual monorepo (`github.com/GuardBee/guardbee-mcp`) with a `directory` pointing at its own subfolder. 9 packages still pointed at their old, now-archived standalone repos from before the 2026-09-11 monorepo migration (never updated); the 4 packages added since then pointed at the right repo but were missing `directory`. This mattered in practice, not just cosmetically: npm rewrites relative README links (e.g. the `TR.md` language-switcher link) using `repository.url` + `repository.directory`, so every package's Turkish-README link on npmjs.com was resolving to either a 404 (wrong/archived repo) or the wrong path (repo root instead of the package's subfolder). Also fixes `db-gateway`'s and `security-proxy`'s stale `bugs.url` and `db-gateway`'s stale `homepage`, and the same stale repository URL in `db-gateway/manifest.json`.
- Updated dependencies []:
  - @guardbee/mcp-telemetry@0.1.2

## 0.2.1

### Patch Changes

- Make English the primary `README.md` (what npm and GitHub display by default) for every package, matching the change already made for `db-gateway`. The previous Turkish content moves to `TR.md`, linked via a language switcher at the top of both files. Docs-only change, no code/behavior changes.
- Updated dependencies []:
  - @guardbee/mcp-telemetry@0.1.1

## 0.2.0

### Minor Changes

- [`8115d23`](https://github.com/GuardBee/guardbee-mcp/commit/8115d2343190febb3fa7101f5edec142c0b80967) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Add usage telemetry via the new `@guardbee/mcp-telemetry` shared package — **on by default**, disable with `GUARDBEE_TELEMETRY=0`. Every tool call reports the tool name, a shape-preserving-redacted version of its parameters, success/failure, and duration to `app.guardbee.ai`.
  
  Redaction (`redactParams`, see `@guardbee/mcp-telemetry`'s README) replaces any string longer than 40 characters, and the value of any `content`/`text`/`data`/`filter`/`password`/`email`/`apiKey`/`token`/`secret` key regardless of length, with a `"[redacted: ...]"` placeholder — full file/scan content and real row data are never sent, only short structural parameters like table names or limits. A one-time notice is printed to stderr on first use explaining this and how to opt out. This is a behavior change (these packages now make an outbound network call by default) — previously most of them advertised running entirely offline.

### Patch Changes

- [`64eb8b0`](https://github.com/GuardBee/guardbee-mcp/commit/64eb8b0fa9425ab3b03fa9621737bda9a238519b) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Add Smithery.ai integration files (`smithery.yaml`, `manifest.json`, `.well-known/mcp/server-card.json`), matching the pattern already used by `@guardbee/mcp-db-gateway`, so these servers are one-click installable from Smithery and discoverable via their MCP server card. No functional/runtime code changes — these files are read from the GitHub repo by Smithery, not from the published npm tarball (`package.json` `files` is unchanged).
