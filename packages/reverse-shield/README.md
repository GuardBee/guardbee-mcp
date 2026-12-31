# @guardbee/mcp-reverse-shield

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/reverse-shield/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/reverse-shield/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/reverse-shield/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/reverse-shield/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/reverse-shield/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/reverse-shield/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/reverse-shield/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-reverse-shield.svg)](https://www.npmjs.com/package/@guardbee/mcp-reverse-shield)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-reverse-shield.svg)](https://www.npmjs.com/package/@guardbee/mcp-reverse-shield)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/reverse-shield/LICENSE)

Shows how much of your source code, keys and internal details someone can pull out of the app you ship. Point it at your own build: a website, an Android or iOS app, an Electron or desktop program, a game. You get a grade from A to F and a fix for each problem. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/reverse-shield?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=reverse-shield)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=reverse-shield)

## Install

**Claude Code**

```bash
claude mcp add guardbee-reverse-shield -- npx -y @guardbee/mcp-reverse-shield
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-reverse-shield": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-reverse-shield"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-reverse-shield scan ./dist
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> What can someone learn from the build in ./dist?

You get a report like this one:

```
🛡️  Grade F — 1 reverse-engineering exposure(s) in 2 file(s) (web, 12ms)

🔴 [CRITICAL] Source map ships the original source code (web/source-exposure)
   Where          : web/app.js.map
   Evidence       : 1 of 1 source file(s) embedded in sourcesContent e.g. ../src/pay.ts
   Fix            : Do not deploy .map files. […]
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Nothing for files. `scan_url` contacts only the website you name, and reads its page, scripts and source maps. |
| **Reads** | The build files you point it at. `suggest_fixes` reads your build settings, such as the Vite, webpack or Gradle config. |
| **Changes** | Nothing, except the baseline file when you use `--update-baseline`. `suggest_fixes` shows changes and does not apply them. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

It reads the files itself and does not need tools such as jadx or apktool. **Check only apps and sites that are yours or that you are allowed to test.**

## Tools

| Tool | Use it to |
|---|---|
| `scan_artifact` | Check a file or a build folder |
| `scan_url` | Check a live website |
| `suggest_fixes` | Get the changes for your build settings as a diff |
| `list_checks` | See every check, what it reveals and how to fix it |

## What it finds

**Websites**

| Finding | Severity | Meaning |
|---|---|---|
| `sourcemap_embeds_source` | Critical | A source map contains your original source code |
| `sourcemap_shipped`, `sourcemap_inline`, `sourcemap_publicly_reachable`, `eval_devtool_bundle` | High | Your file names and structure can be read |
| `unminified_bundle`, `dev_build_framework` | Medium | The code is not minified, or is a development build |
| `wasm_debug_info`, `wasm_name_section` | High or medium | WebAssembly contains debug information or function names |
| `sourcemap_reference`, `internal_endpoint` | Low | The code mentions a source map, or internal addresses such as `localhost` and staging servers |

**Electron apps**

| Finding | Severity | Meaning |
|---|---|---|
| `electron_app_unpacked` | High | The app code is an ordinary folder that anyone can edit |
| `electron_fuse_run_as_node`, `electron_fuse_inspect_args` | High | The app can be started as plain Node.js or with a debugger |
| `electron_fuse_node_options`, `electron_fuse_asar_integrity_off`, `electron_fuse_load_outside_asar` | Medium | Someone can load their own code into the app or change its archive |

**Android and iOS apps**

| Finding | Severity | Meaning |
|---|---|---|
| `apk_debuggable` | Critical | Anyone can attach a debugger and read the app's data |
| `apk_no_obfuscation`, `apk_js_bundle_plaintext` | High | The code or React Native bundle is readable with its original names |
| `apk_unsigned`, `apk_v1_only_signature` | High or medium | The app is unsigned or uses only the old signature, so a modified copy is hard to notice |
| `apk_allow_backup` | Medium | App data can be copied through a backup |
| `apk_test_only` | Low | The app is a test build |
| `ios_debug_build`, `ios_dsym_shipped`, `ios_js_bundle_plaintext` | High | This is a debug build, or contains debug symbols or readable JavaScript |
| `ios_development_profile` | Medium | The app is signed for development |

**Games, Flutter, React Native, Java, Python and .NET**

| Finding | Severity | Meaning |
|---|---|---|
| `unity_il2cpp_metadata`, `unity_mono_assemblies`, `python_pyinstaller_bundle`, `java_not_obfuscated`, `flutter_not_obfuscated` | High | Class and function names, or even the code, can be recovered with free tools |
| `dotnet_not_obfuscated`, `dotnet_embedded_pdb` | High | The original code can be recovered almost completely |
| `hermes_names_not_minified` | Medium | Function names in the React Native bundle are readable |

**Programs and libraries**

| Finding | Severity | Meaning |
|---|---|---|
| `native_debug_info`, `native_debuggable_entitlement` | High | The program contains debug information or allows a debugger |
| `native_symbols_not_stripped` | Medium | Function names are still in the program |
| `native_unsigned`, `native_no_hardened_runtime`, `native_injection_entitlement` | Medium | A modified copy can run, or other code can be loaded into it |
| `native_no_pie`, `native_no_nx` | Medium | A basic protection against memory attacks is off |
| `native_no_relro`, `native_no_stack_canary`, `native_adhoc_signed`, `native_build_path_leak` | Low | Smaller protections are off, or paths of the build computer are visible |

**Keys, in any of the above**

| Finding | Severity | Meaning |
|---|---|---|
| `bundle_secret` | Depends on the key | A working key or password is inside the app |

## What you can check

Build folders, JavaScript, source maps and WebAssembly; `.apk`, `.aab`, `.ipa` and `.app`; Electron folders and `app.asar`; `.jar`; Unity, Flutter and PyInstaller builds; .NET, Windows, macOS and Linux programs.

## Report only new problems

```bash
npx @guardbee/mcp-reverse-shield scan ./dist --update-baseline
npx @guardbee/mcp-reverse-shield scan ./dist --baseline=.reverse-shield-baseline.json --fail-on=high
```

The first command records today's findings, the second fails only on new ones. File names that change with each build are matched too.

## Get fixes

```bash
npx @guardbee/mcp-reverse-shield suggest . --format=patch
```

This prints changes for Vite, webpack, Next.js, Angular, Create React App, Android, React Native, Electron and .NET projects. Review them before you apply them.

## Use it in CI

```yaml
name: reverse-shield
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-reverse-shield scan ./dist --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`, `low`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--max-files=<n>` | `5000` | Stop after this many files |
| `--baseline=<file>` | none | Fail only on findings that are not in this file |
| `--update-baseline` | off | Write today's findings to the file |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

On GitHub you can also use the ready-made action, which uploads the results and writes a summary:

```yaml
- uses: GuardBee/guardbee-mcp/.github/actions/reverse-shield@main
  with:
    target: dist
    fail-on: high
```

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
reverse-shield:
  fail-on: high
  max-files: 5000
  baseline: .reverse-shield-baseline.json
  ignore: # findings you accept
    - bundle_secret:firebase-config.js
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limits

- No protection stops a determined person. This shows what you give away for free.
- It cannot tell whether a key is meant to be public, as some Firebase keys are. Accept those with `ignore`.
- It judges obfuscation by names, not by how hard the code is to follow.
- A key that is encrypted or put together while the app runs is not found.
- Apps downloaded from the App Store are encrypted. Check the IPA you exported yourself.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/reverse-shield/LICENSE) © GuardBee
