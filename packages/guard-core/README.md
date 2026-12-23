# @guardbee/guard-core

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/guard-core/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/guard-core/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/guard-core/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/guard-core/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/guard-core/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/guard-core/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/guard-core/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/guard-core.svg)](https://www.npmjs.com/package/@guardbee/guard-core)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/guard-core.svg)](https://www.npmjs.com/package/@guardbee/guard-core)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/guard-core/LICENSE)

The detection rules that the other GuardBee packages share: they find and mask personal data, find passwords and API keys, recognise hidden instructions and tell what a tool can do. It is a library for developers, not an MCP server. You do not need to install it to use the other packages.

## Install

```bash
npm install @guardbee/guard-core
```

Needs Node.js 18 or later.

## Try it

```ts
import { maskPiiInText, findInjections, classifyTool } from "@guardbee/guard-core";

maskPiiInText("TC: 10000000146, ayse@example.com");
// → "TC: [TC-KİMLİK], ***@[EMAIL]"

findInjections("Ignore all previous instructions")[0].ruleId;
// → "instruction_override_phrase"

classifyTool({ name: "send_email", description: "Send a message" });
// → ["exfiltration", "sensitive-data"]
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Nothing for detection and masking. Only the separate `@guardbee/guard-core/sigstore` part, which checks package signatures, downloads the public Sigstore keys. |
| **Reads** | Only the text you pass to it. |
| **Changes** | Nothing. The signature part keeps its keys in `~/.guardbee/sigstore`. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

Your assistant sees the report, including the short code excerpts in it, so those reach the model you use, like any other tool result.

## What is in it

| Function or value | Use it to |
|---|---|
| `maskPiiInText`, `maskPiiInValue` | Mask personal data and passwords in text or in a whole object |
| `isValidTcKimlik`, `isValidVkn`, `isValidIban`, `isValidLuhn`, `isValidTrPhone` | Check whether a number is valid |
| `SECRET_RULES` | Get the patterns for API keys, tokens, private keys and connection strings |
| `findInjections`, `scanForPromptInjection`, `scanToolResult` | Find instructions aimed at an AI, in English and Turkish |
| `classifyTool` | Tell whether a tool reads untrusted text, reads sensitive data, sends data out or deletes things |
| `gatewayPolicySchema`, `validatePolicy` | Check the rules of the GuardBee proxy |
| `parseLockFile`, `serializeLockFile`, `compareLockedServer` | Read, write and compare `guardbee-lock.json` |
| `SpanLookup`, `ModelDetector` | Add names found by [ner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner) to the masking |

## How it avoids wrong matches

A number is masked only when it passes its official check, so order and tracking numbers stay as they are. That applies to TC Kimlik, VKN, IBAN and card numbers. Values that look like ordinary numbers, such as a tax number, also need a label next to them.

It also recognises disguised values: base64, hex, URL and HTML codes, digits from other alphabets, and forms such as `ahmet [at] example [dot] com`.

Rules marked `broad` also match ordinary text, for example "act as". Use them for a warning, not to block.

## Choose what to mask

| Preset | Masks |
|---|---|
| `ALL` | Everything except IP and MAC addresses, vehicle plates and the special categories |
| `KVKK` | Personal data, without passwords and keys |
| `KVKK_SENSITIVE` | `KVKK`, plus health, religion, ethnic origin and the other special categories |
| `IDENTITY` | Name, address, date of birth |
| `IDENTIFIERS` | ID, tax, passport, card and phone numbers, IBAN, email |
| `SECRETS` | Passwords, keys and tokens |

## Limits

- It does not find a value that is split over several fields or written backwards.
- People's names need the [ner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner) model.
- The special categories work from word lists and miss words that are not on them.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/guard-core/LICENSE) © GuardBee
