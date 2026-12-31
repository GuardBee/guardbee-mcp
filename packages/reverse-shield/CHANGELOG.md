# @guardbee/mcp-reverse-shield

## 0.9.2

### Patch Changes

- [#444](https://github.com/GuardBee/guardbee-mcp/pull/444) [`9e64f6c`](https://github.com/GuardBee/guardbee-mcp/commit/9e64f6c8cba7ec880ef00c32db78dcfa7d334044) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Link each package page to its guide on guardbee.ai, and point `homepage` at the current address.

## 0.9.1

### Patch Changes

- [#419](https://github.com/GuardBee/guardbee-mcp/pull/419) [`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Rewritten README (English and Turkish): what the package does in plain words, how to install it, an example with real output, what it connects to, reads and changes, and its limits.

- [#419](https://github.com/GuardBee/guardbee-mcp/pull/419) [`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - The package no longer includes test files, and states the Node.js version it needs (18 or later).
- Updated dependencies [[`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3), [`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3)]:
  - @guardbee/guard-core@1.13.2

## 0.9.0

### Minor Changes

- [#413](https://github.com/GuardBee/guardbee-mcp/pull/413) [`987c56d`](https://github.com/GuardBee/guardbee-mcp/commit/987c56d35179690a746abebbcac55cdc646838fe) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Removed the usage-telemetry client. It was opt-in and off by default; now no GuardBee MCP server can send usage data to GuardBee, `GUARDBEE_TELEMETRY` has no effect, and `@guardbee/mcp-telemetry` is no longer installed.

## 0.8.2

### Patch Changes

- [#363](https://github.com/GuardBee/guardbee-mcp/pull/363) [`6aad44a`](https://github.com/GuardBee/guardbee-mcp/commit/6aad44aa04871c8c411d710d6f1d8e81bb700582) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `scan_artifact` opens a `baseline` only when it is a `.json` file, and a baseline that cannot be used is reported by its path and the reason, never with the text the JSON engine quoted from the file (GHSA-qh6j-h84h-v4qp). A baseline larger than 16 MiB, or one that is not a regular file, is refused before it is read.
- Updated dependencies [[`3ebb926`](https://github.com/GuardBee/guardbee-mcp/commit/3ebb92677d68119b250741a64f8f5a7f7ce7faf7)]:
  - @guardbee/guard-core@1.11.2

## 0.8.1

### Patch Changes

- [#340](https://github.com/GuardBee/guardbee-mcp/pull/340) [`58117dd`](https://github.com/GuardBee/guardbee-mcp/commit/58117dd489290abced83fc31edeafd2ebeba4afa) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - CLI commands no longer cut JSON and SARIF output off at 64 KB when stdout is a pipe (`scan --format=sarif | tee report.sarif`, `--format=json | jq`). Output to a file or a terminal was not affected, and the MCP server (no command, or `serve`) is unchanged.
- Updated dependencies [[`58117dd`](https://github.com/GuardBee/guardbee-mcp/commit/58117dd489290abced83fc31edeafd2ebeba4afa)]:
  - @guardbee/guard-core@1.8.0

## 0.8.0

### Minor Changes

- [#298](https://github.com/GuardBee/guardbee-mcp/pull/298) [`21d5acd`](https://github.com/GuardBee/guardbee-mcp/commit/21d5acdf9a3088cca9dbe87348f14139d0d99c27) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Hermes function-name checks cover bytecode versions 84–100 that share the v98 12-byte small-header layout (not only version 98). Versions outside that range stay notes-only.

## 0.7.0

### Minor Changes

- [#291](https://github.com/GuardBee/guardbee-mcp/pull/291) [`39b5cf1`](https://github.com/GuardBee/guardbee-mcp/commit/39b5cf101cd07347003018f23f098e2ba3049ee0) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - reverse-shield: `hermes_names_not_minified` (medium). A React Native bundle compiled to Hermes bytecode is now read (string table and function headers, bytecode version 98) and flagged when its functions keep their source names, which hermes-dec and hbctool print back. Other bytecode versions are noted as before.

## 0.6.1

### Patch Changes

- [#283](https://github.com/GuardBee/guardbee-mcp/pull/283) [`45faf64`](https://github.com/GuardBee/guardbee-mcp/commit/45faf6444cf56151f73c2f56773a2f882950effd) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Web scans no longer report a JWT as a leaked credential when it is the signed token of a media URL (`master.m3u8?token=eyJ…`, `image.jpg?token=…`) handed to every visitor, or when its `exp` has already passed. Live tokens elsewhere in a bundle are still reported.

## 0.6.0

### Minor Changes

- [#279](https://github.com/GuardBee/guardbee-mcp/pull/279) [`ed5184c`](https://github.com/GuardBee/guardbee-mcp/commit/ed5184c0db0a511afb5c19e3ac90ce8d9ac67b89) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Quieter live URL scans and a server-free entry point.
  
  - `scanUrl` skips platform-served scripts (HubSpot, WordPress core) and open-source libraries, and ignores reachable source maps that only cover dependencies.
  - Internal-host findings on a live page keep private IPs, internal TLDs and the site's own staging hosts; `localhost` URLs shipped by frameworks are dropped.
  - Supabase `anon` JWTs are no longer reported as credentials (`service_role` still is); Google browser keys in web pages are reported as medium with referrer-restriction guidance.
  - New `@guardbee/mcp-reverse-shield/scan` export with the scanners but without `@modelcontextprotocol/server`; both entry points now also resolve for `require()` on Node 22+.

## 0.5.0

### Minor Changes

- [#276](https://github.com/GuardBee/guardbee-mcp/pull/276) [`17686c6`](https://github.com/GuardBee/guardbee-mcp/commit/17686c6339bee9b3fa6eb272c65236d45121b443) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Flutter apps are now judged on Dart obfuscation: `flutter_not_obfuscated` (high) when the AOT snapshot (`libapp.so`, `App.framework/App`) keeps the program's class and method names, measured by the share of two- and three-letter identifiers `--obfuscate` leaves (1% without the flag, 31–37% with it on Dart SDK snapshots). WebAssembly modules in bundles, build folders, APK assets, ASARs and iOS apps are checked for DWARF (`wasm_debug_info`, high), a function-name section (`wasm_name_section`, medium) and a `sourceMappingURL`. iOS bundles that carry `.dSYM` debug symbols get `ios_dsym_shipped` (high). `suggest_fixes`' Flutter instructions now answer `flutter_not_obfuscated`.

### Patch Changes

- Updated dependencies [[`2b600e1`](https://github.com/GuardBee/guardbee-mcp/commit/2b600e19a04dd645100937dd713685b01bd8ecba), [`ca17dea`](https://github.com/GuardBee/guardbee-mcp/commit/ca17dea9e1167efcbe36ac0c8b73b3fe3ca941ae), [`fb81d57`](https://github.com/GuardBee/guardbee-mcp/commit/fb81d57371b9e06a3ff6c05a8877717276e51a89)]:
  - @guardbee/guard-core@1.5.0

## 0.4.0

### Minor Changes

- [#262](https://github.com/GuardBee/guardbee-mcp/pull/262) [`de1b35d`](https://github.com/GuardBee/guardbee-mcp/commit/de1b35d8ec7144d15b52f91cd9e314cdb8abf084) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Credentials are now found outside JavaScript too: Android dex strings, the `resources.arsc` / `resources.pb` string pool, `assets/` and `res/raw/`; iOS plists (`GoogleService-Info.plist`) and the main executable; JSON, plist, `.env`, properties and YAML files inside an ASAR, a JAR (Spring Boot `application.properties`) or a build folder; Hermes bytecode, `.so` libraries and native/.NET binaries. Findings keep the `bundle_secret` id, so existing `ignore` rules and baselines still apply, and carry the target they were found in. A Google/Firebase API key in an Android or iOS package is reported as medium with a note to restrict it, since those ship by design. One key found in several files of a scan (dex and a `.so`, every ABI) is one finding.

### Patch Changes

- Updated dependencies [[`de1b35d`](https://github.com/GuardBee/guardbee-mcp/commit/de1b35d8ec7144d15b52f91cd9e314cdb8abf084)]:
  - @guardbee/guard-core@1.4.1

## 0.3.1

### Patch Changes

- [#247](https://github.com/GuardBee/guardbee-mcp/pull/247) [`30cc59d`](https://github.com/GuardBee/guardbee-mcp/commit/30cc59d169b9e0146e5ca785de7536c4dc4e98b9) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Tool schemas are now declared with `z.object(...)` instead of raw Zod shapes, which MCP SDK v2 deprecates. The JSON Schema sent to clients is unchanged.

## 0.3.0

### Minor Changes

- [#245](https://github.com/GuardBee/guardbee-mcp/pull/245) [`29bac2f`](https://github.com/GuardBee/guardbee-mcp/commit/29bac2f679cf97fd48d3d09eef80f328d77f5655) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Move to the MCP TypeScript SDK v2: every server now speaks MCP 2026-07-28 as well as 2025-11-25, choosing per connection (`serveStdio`). Tools without arguments no longer declare an empty input schema. The rug-pull detector and owasp-scan connect to target servers with version negotiation, so they read servers on either revision. `instrumentServer` from `@guardbee/mcp-telemetry` accepts an SDK v1 or v2 server.

### Patch Changes

- Updated dependencies [[`29bac2f`](https://github.com/GuardBee/guardbee-mcp/commit/29bac2f679cf97fd48d3d09eef80f328d77f5655)]:
  - @guardbee/mcp-telemetry@0.3.1

## 0.2.0

### Minor Changes

- [#241](https://github.com/GuardBee/guardbee-mcp/pull/241) [`571d311`](https://github.com/GuardBee/guardbee-mcp/commit/571d311527260535d9b938ba2d952e6ddd587ae5) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - iOS (`.ipa` and `.app`: Debug-configuration builds, development profiles, React Native and web code), Android App Bundles (`.aab`), and engine checks for Unity (IL2CPP metadata, Mono assemblies), PyInstaller, Java/Spring Boot JARs and Flutter. New `suggest_fixes` tool / `suggest` command turns findings into build-config diffs (Vite, webpack, Next.js, Angular, CRA, Gradle, Android manifest, React Native, electron-builder, .NET). Baselines (`--baseline`, `--update-baseline`, SARIF `baselineState`), `ignore` rules in guardbee.yml, and a GitHub Action at `.github/actions/reverse-shield`.

## 0.1.1

### Patch Changes

- [#229](https://github.com/GuardBee/guardbee-mcp/pull/229) [`b8fa74f`](https://github.com/GuardBee/guardbee-mcp/commit/b8fa74f92932ec0ab503aff6e99184b1a3a9d1ba) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - First release through the Release workflow, so the package carries npm provenance like the rest of the family (0.1.0 was published by hand to register the Trusted Publisher).
