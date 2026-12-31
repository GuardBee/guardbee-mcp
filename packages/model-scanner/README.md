# @guardbee/mcp-model-scanner

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/model-scanner/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/model-scanner/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/model-scanner/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/model-scanner/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/model-scanner/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/model-scanner/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/model-scanner/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-model-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-model-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-model-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-model-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/model-scanner/LICENSE)

Some AI model files can run code on your computer the moment you load them. This tool checks model files for that and other traps **without loading them**: files on your disk, or a whole Hugging Face repository before you use it. Runs on your machine, needs no account or API key.

**[Guide on guardbee.ai](https://guardbee.ai/mcp-servers/model-scanner?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=model-scanner)** · [What we found in public MCP servers](https://guardbee.ai/blog/mcp-server-security-report-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=model-scanner)

## Install

**Claude Code**

```bash
claude mcp add guardbee-model-scanner -- npx -y @guardbee/mcp-model-scanner
```

**Claude Desktop, Cursor and other MCP clients**

```json
{
  "mcpServers": {
    "guardbee-model-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-model-scanner"]
    }
  }
}
```

**Without an MCP client**

```bash
npx @guardbee/mcp-model-scanner scan ./models
```

Needs Node.js 18 or later.

## Try it

Ask your assistant:

> Is it safe to load the model files in ./models?

You get a report like this one:

```
🔴 [CRITICAL] Dangerous global reference: posix.system (process-execution)
   File           : evil.pkl
   Match          : STACK_GLOBAL posix.system
   Context        : byte offset 28 in pickle stream
```

## Access and privacy

| | |
|---|---|
| **Connects to** | Nothing for local files. For a Hugging Face repository, only `huggingface.co`, or the address in `HF_ENDPOINT`. |
| **Reads** | The model files you point it at, and `HF_TOKEN` if a repository needs it. It does not unpickle or run them. |
| **Changes** | Nothing in your files. Hugging Face files are downloaded for the check: whole up to 256 MB, and the parts that matter for larger ones. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | Runs no install scripts. |

Your assistant sees the report, not the model files.

## Tools

| Tool | Use it to |
|---|---|
| `scan_file` | Check one model file |
| `scan_directory` | Check every model file in a folder |
| `scan_hf_repo` | Check a Hugging Face repository at a fixed commit |
| `list_patterns` | See the dangerous functions it knows |

## What it finds

| Format | What it looks for |
|---|---|
| PyTorch, pickle, dill, joblib (`.pt`, `.pth`, `.ckpt`, `.pkl`, `.pickle`, `.bin`, `.dill`, `.joblib`, `.jbl`) | Calls to functions that run commands or code, reach the network, or read and write files. Functions it does not know are reported as medium (`pickle_unknown_global`) for you to review |
| NumPy (`.npy`, `.npz`) | Embedded pickles, including a pickle renamed to `.npy` |
| safetensors | A pickle or zip in disguise, and a damaged or manipulated header |
| Keras (`.h5`, `.hdf5`, `.keras`) | Lambda layers, which hold code that runs on load |
| GGUF | Chat templates that can run code (`gguf_chat_template_ssti`), hidden instructions to the model, and sizes that do not fit the file |
| TensorFlow (`.pb`, `.pbtxt`, `.tflite`) | Operations that read or write files, run Python or send data out |
| ONNX | References to files outside the model folder |

## Check a Hugging Face repository

```bash
npx @guardbee/mcp-model-scanner scan hf://openai-community/gpt2@607a30d783dfa663caf39e06633721c8d4cfcd7e
```

You can give a branch, tag or commit. The branch is first resolved to a commit, and the report names that commit, so you know exactly which version was checked.

## Use it in CI

```yaml
name: model-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-model-scanner scan ./models --fail-on=high
```

| Option | Default | Effect |
|---|---|---|
| `--fail-on=<level>` | `any` | Fail on findings at this severity or above: `critical`, `high`, `medium`, `low`. `any` fails on every finding, `none` never fails |
| `--format=json`, `--format=sarif` | `text` | `json` for scripts, `sarif` for GitHub code scanning and other tools that read SARIF |
| `--max-files=<n>` | `2000` | Stop after this many files |

Exit codes: `0` nothing at or above the threshold, `1` something found, `2` bad arguments or an error.

You can keep the settings in `guardbee.yml`; command-line options win over it:

```yaml
model-scanner:
  fail-on: high
  max-files: 2000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limits

- A clean report is not proof that a model is safe. If you can choose, prefer `safetensors` files, which cannot contain code.
- It checks the file, not how the model behaves, such as harmful or manipulated answers.
- Plain pickle files are checked for the first 10 MB, and the report says when it read only part of a file.
- For ONNX and HDF5 it searches for known patterns and does not read the full structure.
- joblib files compressed with bz2, xz, lzma or lz4, and GGUF version 1, are reported as not checked.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/model-scanner/LICENSE) © GuardBee
