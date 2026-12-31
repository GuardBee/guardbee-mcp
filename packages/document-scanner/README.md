# @guardbee/mcp-document-scanner

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-document-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-document-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-document-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-document-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner/LICENSE)

Finds personal data and passwords inside PDFs, scans, screenshots and photos before you give them to an AI. It reads the text in a PDF directly and uses text recognition (OCR, Turkish and English) for images and scanned pages. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/document-scanner?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=document-scanner)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=document-scanner)

## Install

**Claude Code**

```bash
claude mcp add guardbee-document-scanner -- npx -y @guardbee/mcp-document-scanner
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-document-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-document-scanner"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-document-scanner scan ./contracts
```

Needs Node.js 22 or later.

## Try it

Ask your assistant:

> Is there personal data in the files in ./contracts?

For this file:

```text
Contact: jane@example.com
Card: 4111 1111 1111 1111
```

You get a report like this one:

```
⚠️  Found 2 item(s) in 1 document(s) (7ms)

docs/note.txt (text, 1 page(s) read)
  [HIGH] credit_card (personal) — page 1, text: 41************11
  [MEDIUM] email (personal) — page 1, text: ja************om
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Nothing, unless you install the optional OCR package. That one downloads its language files (about 10 MB) the first time. |
| **Reads** | The documents and folders you point it at. |
| **Changes** | Nothing in your documents. OCR language files are kept in `~/.cache/guardbee/tessdata`. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

Your assistant sees the report with masked values: the first two and last two characters.

## Tools

| Tool | Use it to |
|---|---|
| `scan_document` | Check one file, or every PDF and image in a folder |
| `scan_base64` | Check an attachment or image given as Base64 |
| `list_detectors` | See every kind of data it knows |

## What it finds

- **Personal data:** Turkish national ID, tax, passport, social security (SGK) and MERSİS numbers, IBAN, card number, birth date, address, email, registered email (KEP) and phone number. Numbers that have check digits are verified first.
- **Credentials:** API keys, tokens and private keys of common services.
- **Only when you ask for them** with `--include`: `ip_address`, `mac_address`, `plate_tr` (Turkish number plate).

## Read images and scanned pages

Text recognition is optional. Install it together with the scanner:

```bash
npm i -g @guardbee/mcp-document-scanner tesseract.js @napi-rs/canvas
guardbee-document-scanner scan ./contracts
```

`tesseract.js` reads images, and `@napi-rs/canvas` prepares scanned PDF pages for it. Without them, PDFs that contain text still work, and the report says which pages it could not read. To work offline, put the language files (`tur.traineddata`, `eng.traineddata`) in a folder and pass it with `--lang-path`.

## Use it in CI

```yaml
name: document-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-document-scanner scan ./docs --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`, `low`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--no-ocr` | off | Read only the text in PDFs |
| `--lang=<list>` | `tur,eng` | Languages for text recognition |
| `--include=<list>` | none | Turn on the extra kinds of data above |
| `--text` | off | Also check `.txt`, `.md` and `.csv` files in a folder |
| `--max-pages=<n>` | `50` | Pages to read in each PDF |
| `--max-files=<n>` | `500` | Files to check in a folder |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

## Limits

- Names, signatures and handwriting are not recognised.
- A blurry scan can hide a digit. The number then fails its check and is not reported.
- Files over 25 MB are not read.
- Word and Excel files are not supported.
- To check documents automatically while an agent works, use [security-proxy](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy).

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner/LICENSE) © GuardBee
