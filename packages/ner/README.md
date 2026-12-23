# @guardbee/ner

**🇬🇧 English** | [🇹🇷 Türkçe](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner/TR.md) | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/ner.svg)](https://www.npmjs.com/package/@guardbee/ner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/ner.svg)](https://www.npmjs.com/package/@guardbee/ner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner/LICENSE)

Finds people's names in Turkish text so that they can be masked before the text reaches an AI. Fixed rules can recognise an ID number or an email address, but not a name; this package uses a small language model for that. It runs on your own computer, without a graphics card. It is a library, not an MCP server.

## Install

```bash
npm install @guardbee/ner
npx guardbee-ner download     # the model, about 186 MB
npx guardbee-ner detect "Av. Mehmet Karaca dosyayı aldı"
```

Needs Node.js 18 or later.

## Access and privacy

| | |
|---|---|
| **Connects to** | `huggingface.co`, only when you run `download`. After that it works offline. |
| **Reads** | The text you give it, and the model files. |
| **Changes** | It saves the model in `~/.cache/guardbee/ner`. `GUARDBEE_NER_CACHE` or `--dir` changes the place. |
| **Sends to GuardBee** | Nothing. No telemetry, no account. |
| **On install** | This package itself runs none. Its dependency `onnxruntime-node`, which runs the model, has an install script that sets up its native library. |

The downloaded files are compared with fixed SHA-256 values, and the model does not load if they differ. Texts are never logged.

## Use it

**In your code**

```ts
import { NerModel } from "@guardbee/ner";
import { maskPiiInText } from "@guardbee/guard-core";

const ner = await NerModel.load();
const text = "Müşteri Ayşe Yılmaz'ın TC'si 10000000146";
const [found] = await ner.detect([text]);
maskPiiInText(text, undefined, undefined, undefined, () => found);
// → "Müşteri [KİŞİ]'ın TC'si [TC-KİMLİK]"
```

**As a separate service**, so that your app does not have to load the model:

```bash
GUARDBEE_NER_TOKEN=change-me npx guardbee-ner serve --port 8765
curl -s localhost:8765/v1/detect -H 'authorization: Bearer change-me' \
  -d '{"texts":["DAVACI: AYŞE YILMAZ"]}'
# {"spans":[[{"start":8,"end":19,"detector":"person_name"}]]}
```

It listens only on your own computer unless you set `--host`. If you open it to a network, set `GUARDBEE_NER_TOKEN`. `GET /healthz` answers when it is ready.

**In the GuardBee proxy**, see [security-proxy](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy).

**On a computer without internet**, run `download` elsewhere, copy the folder, and check it with `npx guardbee-ner verify --dir <folder>`.

## If something goes wrong

A missing or changed model file, or a failed detection, gives an error. Treat every error as "do not send this text": an unchecked text must never count as clean.

## How accurate it is

| Test in [pii-bench](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/pii-bench/README.md) | F1 score |
|---|---|
| Generated texts | 99.5 |
| Difficult names, written by hand | 97.1 |

Half of the documents take 8 ms or less, and 95% take 15 ms or less, on an Apple M1 Max. The model is [akdeniz27/bert-base-turkish-cased-ner](https://huggingface.co/akdeniz27/bert-base-turkish-cased-ner) (MIT license).

## Limits

- It finds only names of people, not places or organisations.
- Words that are also names, such as Barış, Umut or Deniz, can be misread at the start of a sentence.
- Names written in lower case, as in chats, are missed more often.
- A person's name inside an institution's name may be masked as well.
- It is made for Turkish text.

## Help and license

Found a wrong result or missing check? [Open an issue](https://github.com/GuardBee/guardbee-mcp/issues) or ask in [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). To report a vulnerability, see [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). To work on the code, see [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner/LICENSE) © GuardBee
