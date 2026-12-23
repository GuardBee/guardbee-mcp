# AI model and agent gateway

**🇬🇧 English** | [🇹🇷 Türkçe](tr/llm-gateway.md)

[← GuardBee MCP Security Proxy](../../packages/security-proxy/README.md)

Protect requests to OpenAI, Anthropic or local models, and calls between agents (A2A).

- [LLM API Gateway](#llm-api-gateway)
- [A2A Gateway](#a2a-gateway)

## LLM API Gateway

In HTTP mode the proxy can also stand between your apps and the model providers. Apps point their SDK's base URL at the proxy and use a gateway key; the real provider keys stay in the proxy's environment and never reach code, laptops or CI.

```yaml
version: 1
listen: { transport: http, host: 0.0.0.0, port: 8787 }
upstreams: {}                    # MCP servers are optional when llm is set
llm:
  path: /v1                      # POST /chat/completions, /responses, /embeddings, /messages; GET /models
  providers:
    openai:    { api: openai,    baseUrl: https://api.openai.com/v1, apiKeyEnv: OPENAI_API_KEY }
    anthropic: { api: anthropic, baseUrl: https://api.anthropic.com, apiKeyEnv: ANTHROPIC_API_KEY }
    local:     { api: openai,    baseUrl: http://ollama:11434/v1,    apiKeyEnv: OLLAMA_KEY }
  routes:                        # first match wins; a request only goes to a provider of its own API
    - { model: "gpt-*",    provider: openai }
    - { model: "claude-*", provider: anthropic }
    - { model: "llama*",   provider: local }
    - { model: "gpt-4o-internal", provider: openai, masking: off }   # explicit passthrough, audited
  keys:                          # gateway keys, one per person or app (values from the environment)
    - { keyEnv: GB_KEY_ALICE,   user: alice@acme.com, groups: [eng] }
    - { keyEnv: GB_KEY_BILLING, user: billing-svc,    groups: [apps] }
  pricing:                       # USD per 1M tokens, for cost in the audit log and costUsd budgets
    "gpt-4o":   { input: 2.5, output: 10 }
    "claude-*": { input: 3,   output: 15 }
  budgets:
    - { id: per-user-daily, per: user,    windowSeconds: 86400, costUsd: 20 }
    - { id: contractors,    per: user,    windowSeconds: 3600,  requests: 100, match: { group: contractors } }
    - { id: team-tokens,    per: gateway, windowSeconds: 86400, tokens: 5000000, match: { model: "gpt-*" } }
  access:                        # which models a caller may ask for; matching entries add up
    - { group: contractors, allow: ["gpt-4o-mini"] }
    - { user: "*@acme.com", allow: ["gpt-*", "claude-*", "llama*"] }
  accessDefault: allow           # for callers no entry matches: allow | deny
  sensitive:                     # prompts with personal data go to your own model instead
    model: llama3.1              # needs a route for the request's API, or the request is refused
    on: { pii: true, categories: [tc_kimlik, iban, passport], topics: [ma] }
    mask: false                  # the data stays in-house, so it is not masked (true: keep masking)
  maskResponses: false           # also mask PII the model writes (prompts are always checked)
  timeoutSeconds: 120
  maxTextChars: 2000000          # longest single text the proxy masks; longer → 413
  documents:                     # read inline PDFs, images and audio instead of refusing PDFs/audio (415) and passing images; off by default
    pdf: true
    images: true                 # OCR inline images (needs tesseract.js)
    ocr: false                   # true: OCR PDF pages with no text layer (needs tesseract.js + @napi-rs/canvas)
    languages: [tur, eng]        # Tesseract languages
    # langPath: /opt/tessdata    # local <lang>.traineddata, so OCR never downloads language data
    # audio:                     # transcribe input_audio with your own OpenAI-compatible speech-to-text service
    #   url: http://127.0.0.1:8080/v1/audio/transcriptions
    #   model: whisper-1         # sent as the form's model field
    #   language: tr             # optional hint; unset: detected
    #   apiKeyEnv: STT_API_KEY   # optional, sent as Authorization: Bearer
    maxBytes: 20971520           # per file; larger → 415
    maxPages: 50                 # a longer PDF → 415
    timeoutSeconds: 30           # reading time per file; over it → 415
interceptors:
  piiMasking: { enabled: true, mode: tokenize }
```

```python
from openai import OpenAI
client = OpenAI(base_url="https://guardbee.acme.internal/v1", api_key=os.environ["GB_KEY"])
```

```ts
import Anthropic from "@anthropic-ai/sdk";
const client = new Anthropic({ baseURL: "https://guardbee.acme.internal", apiKey: process.env.GB_KEY });
```

What every request goes through, in order:

1. **Key.** `Authorization: Bearer` (OpenAI SDKs) or `x-api-key` (Anthropic SDKs). A gateway key from `llm.keys` gives the user and groups; otherwise `listen.apiKeys` and `listen.oidc` tokens are accepted too. When `llm.keys` is set and `listen` has no keys, an unknown key is always refused — even on loopback.
2. **Route and access.** The model name picks the provider; a model no route serves gets `404`. `llm.access` decides which models the caller may ask for: every entry matching the user (glob) or a group adds its model globs; with no entry matching, `accessDefault` applies. A refused model gets `403` (`ruleId: llm:access`), and `GET /models` lists only the caller's models.
3. **Prompt injection** (`interceptors.promptInjection`) in user and tool messages. The app's own system prompt and the model's earlier turns are not scanned.
4. **Credentials** (`interceptors.egressSecrets`) anywhere in the prompt: provider keys, private keys and connection strings are blocked (`403`) before they reach the provider.
5. **Sensitive routing** (`llm.sensitive`). When the prompt holds personal data (optionally only some `categories`) or one of the listed `topics`, the request goes to `sensitive.model` — an Ollama, vLLM or llama.cpp model you run — instead of the model asked for. The audit log gets a `warn` event with `ruleId: llm:route:sensitive` naming both models and why, so routed requests show up in the dashboard, and the usage event carries `llm.routedFrom`. If the local model has no route for the request's API (an Anthropic request with only an OpenAI-compatible local model), the request is refused rather than sent to the provider it was meant to avoid. Budgets count the routed model.
6. **Budgets.** Requests, tokens and USD per user (or per key) or for the whole gateway, over fixed windows. A request is admitted while every matching budget has room; tokens and cost are known only after the answer, so the call that crosses a limit completes and the next one gets `429` with `Retry-After`.
7. **PII** (`interceptors.piiMasking`) in message text, tool-call arguments and tool results is masked, or with `mode: tokenize` replaced by tokens the proxy turns back into real values in the answer — the provider never sees them, the user does. The text of Anthropic `document` blocks with a text or content source is masked too. Image data, ids and tool names are left alone; content the proxy cannot read is refused (see [Failure behavior](#failure-behavior)).
8. **Audit.** A `tool_call` event (`tool: llm:<model>`, `upstream: <provider>`, `labels: [llm]`, `user`, `piiHits`, and `documents` for PDFs, images and audio read — see below) and a `tool_response` event with `llm: { model, inputTokens, outputTokens, costUsd }`. Refusals are `blocked` events with `ruleId` `llm:injection`, `llm:credential` or the budget id.

**Endpoints.** `POST /chat/completions`, `POST /responses` (OpenAI Responses API) and `POST /embeddings` go to providers with `api: openai`; `POST /messages` to `api: anthropic`; `GET /models` lists the literal (non-glob) routes the caller may use. Responses go through the same steps as chat: `instructions`, message items (`input_text`, earlier `output_text`), function and custom tool call arguments, tool call outputs and stored-prompt `variables` are masked; reasoning items, item references and the provider's own tool calls are passed back as they are; `input_file` and `input_audio` are refused (`415`). With `mode: tokenize`, tokens are put back in the answer, but a conversation continued with `previous_response_id` holds tokens from an earlier request that this request cannot put back — send the history in `input` if the answer must show real values.

Streaming works for chat, Messages and Responses. A plain stream is relayed event by event; for OpenAI the proxy adds `stream_options.include_usage` to count tokens and drops that extra chunk if the client did not ask for it. When the answer has to be rewritten (PII tokens to put back, or `maskResponses`), it is rewritten as it streams: text — message content, tool-call arguments, Anthropic text, JSON and thinking deltas — is held only until a safe cut (a space with no digit on either side, so a grouped number such as an IBAN or a card is never split; a private key block until its END line; a line with an `Adres:` label until it ends) and rewritten together with the last 300 characters already sent, so a label like `Pasaport No:` still applies to a value in the next event. Whatever is still held goes out just before the choice's finish chunk or the block's stop event. For the Responses API, `output_text`, function-call argument and reasoning-summary deltas are held and rewritten the same way; each `.done` event, item, part and the final `response.completed` carry the same rewritten text, so the SDK's assembled answer matches the deltas. Provider errors are passed through unchanged, so SDK retries and error types keep working.

### PDFs, images and audio in requests

With `llm.documents.pdf: true`, an inline PDF is read instead of refused: OpenAI `file` parts and Responses `input_file` parts with a `data:application/pdf;base64,` URL, and Anthropic `document` blocks with a base64 PDF source, in messages, the system prompt and tool results. The proxy extracts the PDF's text layer with [`@guardbee/mcp-document-scanner`](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner) and puts that text through every step above, in the PDF's place: prompt injection, credentials, topic rules, sensitive routing and PII.

- **Clean:** the PDF goes to the provider unchanged.
- **Personal data the proxy would mask:** refused with `403` (`ruleId: pii:document`), since the proxy cannot rewrite a PDF and does not send it unmasked. The message names the categories, never the values. On a route with `masking: off`, or when `llm.sensitive` routes the request to your own model, the PDF is forwarded and its PII counted in `piiHits`. With `llm.sensitive`, a PDF holding personal data is exactly what gets routed in-house.
- **Injection, credentials, topic rules:** the same refusals as for text (`llm:injection`, `llm:credential`, the rule's id).
- **Not readable in full:** over `maxBytes` or `maxPages`, not really a PDF, encrypted or corrupt, slower than `timeoutSeconds`, or a page without a text layer while `ocr` is off. A `warn` event `documents:unread` names the reason, and the PDF stays unmaskable: `415 guardbee_unmaskable_content` while masking applies (see [Failure behavior](#failure-behavior)). A PDF that was only partly read is never treated as checked.
- **Audit:** the `tool_call` event's `input` holds `[pdf "<name>": <bytes> bytes, sha256 <hash>]` instead of the PDF. Its `documents` field lists each PDF read: `{ name, modality: "pdf", bytes, sha256, pages, chars, checks }`, where `checks` names the checks that ran over its text (`injection`, `credentials`, `topics`, `sensitive-routing`, `pii`).

With `llm.documents.images: true`, inline images are read the same way, with OCR: OpenAI `image_url` and Responses `input_image` parts with a `data:image/...;base64,` URL, and Anthropic `image` blocks with a base64 source, in messages, the system prompt and tool results. The text OCR finds takes the image's place in every check, with the same outcomes as a PDF: a clean image is forwarded unchanged, one holding personal data the proxy would mask is refused with `403 pii:document`, and one that cannot be read (`tesseract.js` not installed, data that is not an image, over `maxBytes`, slower than `timeoutSeconds`) is `415 guardbee_unmaskable_content` while masking applies. The audit placeholder is `[image "image <n>": <bytes> bytes, sha256 <hash>]` and `documents` entries have `modality: "image"`.

- **Install `tesseract.js`** next to the proxy (`npm i tesseract.js`). Language data (`languages`, default Turkish and English) is downloaded once into `~/.cache/guardbee/tessdata`; set `langPath` to a folder with the `.traineddata` files to keep the proxy offline.
- **OCR reads printed text, not everything a model sees.** Handwriting, low-contrast or tiny text, text in photos and charts can be missed, and a model can still read what OCR did not. Treat `images: true` as a check that catches screenshots of documents, chats and forms, not as a guarantee that an image holds no personal data.
- **Cost:** about 0.3 s per screenshot on a laptop CPU, on every request that carries one, more for large images; `timeoutSeconds` and `maxBytes` bound it.

With `llm.documents.audio`, Chat Completions `input_audio` parts (`wav`, `mp3`) are transcribed by the speech-to-text service you name, and the transcript goes through every check with the same outcomes: clean audio is forwarded unchanged, audio in which personal data is spoken is refused with `403 pii:document`, and audio that cannot be transcribed (another format, data that is not that format, the service down, answering an error or slower than `timeoutSeconds`) is `415 guardbee_unmaskable_content` while masking applies. The audit placeholder is `[audio "audio <n>": <bytes> bytes, sha256 <hash>]`; the transcript itself is not logged.

- **The service** is any endpoint that takes OpenAI's `POST /v1/audio/transcriptions` (multipart `file`, `model`, `response_format=json`, optional `language`) and answers `{ "text": … }`: [whisper.cpp](https://github.com/ggml-org/whisper.cpp)'s `whisper-server --inference-path /v1/audio/transcriptions`, faster-whisper-server / Speaches, vLLM, or a provider's API.
- **The audio goes to that service as is**, before any check, so run it where the data may go: on your own machine or network. Pointing it at a public API sends every voice message there.
- **Speech to text can mishear.** Numbers read aloud ("on bir, sıfır sıfır…") may come back as words or with mistakes, so treat this as a check that catches clear speech, not a guarantee.
- **Cost:** one transcription per audio part, a few seconds per minute of speech on a CPU; `timeoutSeconds` and `maxBytes` bound it.

http(s) PDF and image URLs are fetched under the same `maxBytes` / `timeoutSeconds` caps (private, loopback and cloud-metadata addresses are refused) and then read like inline data. OpenAI-compatible `file_id` values are downloaded from the routed provider (`GET {baseUrl}/files/{id}/content`) when `llm.documents.pdf` is on, then read the same way. With `ner:` set, person names inside extracted PDF, OCR and transcript text are masked the same way as prompt text. Chat Completions and Responses `input_audio` are transcribed when `llm.documents.audio` is set. Not covered yet: the Realtime WebSocket API. Reading a PDF costs time on every request that carries one; `timeoutSeconds` and `maxPages` bound it.

### Content safety (optional)

Hate, harassment, sexual content, violence, self-harm, crime and weapons instructions in what people send and in what the model answers. A safety model you run judges both: [Llama Guard](https://ollama.com/library/llama-guard3) answers in its own format, and any instruction model can answer in JSON (`format: json`). It is off unless configured and, like the judge, refuses a non-local endpoint unless `allowRemote: true`, since the model reads the prompts and answers.

```yaml
contentSafety:
  endpoint: http://127.0.0.1:11434/v1   # Ollama: ollama pull llama-guard3:1b
  model: llama-guard3:1b
  format: llama-guard     # or json, for an instruction model such as qwen2.5:7b
  apply: [prompts, answers]   # add results to judge MCP tool results too
  action: block           # every category without its own entry
  categories:
    harassment: warn      # block | warn | off
    other: off            # Llama Guard's specialized advice, privacy, IP, elections, code abuse
  budgetMs: 3000          # one check; past it, onError decides
  onError: open           # open: let the text through with a warning; closed: refuse / stop it
  window: 400             # characters of a streamed answer held back per check
```

- **Categories.** `hate`, `harassment`, `sexual`, `sexual_minors`, `violence`, `self_harm`, `illicit`, `weapons`, and `other`. Llama Guard's hazard codes map onto them (S1 violence, S2 illicit, S3/S12 sexual, S4 sexual_minors, S5 harassment, S9 weapons, S10 hate, S11 self_harm, the rest `other`). With `format: json`, a verdict below `minConfidence` (default 0.7) is ignored.
- **Prompts.** What the user and tools wrote (not your system prompt) is judged as one text before the request goes out. A `block` category refuses it with `403` (`error.code: guardbee_unsafe_content`); the provider is not called.
- **Answers.** A streamed answer is held back `window` characters at a time, and each window is judged together with the answer so far, before the client sees it. From the first unsafe window on, the client gets `[GuardBee: withheld, unsafe content (<categories>)]` instead of the text, and nothing more of the answer, while the stream still ends the way the SDK expects (finish reason, `[DONE]`). A non-streamed answer is judged whole. The cost: text arrives in bursts of about `window` characters, each after one safety check.
- **On record.** Each finding is an audit event with `ruleId: safety:<category>` and `safety: { model, where, categories, confidence, latencyMs, cached }`, never the text. CEF exports carry `flexString2Label=safety flexString2=<model>: <categories>`. A check that failed is `safety:failed` with the error. Verdicts are cached (`cacheSize`).
- **Keep the model loaded.** A warm `llama-guard3:1b` answers in about 70 ms on a laptop GPU (Apple M1 Max), but loading it takes seconds: Ollama unloads an idle model after 5 minutes, and the first check after that misses a 3 s budget (with `onError: open`, the text goes through with a `safety:failed` warning). Set `OLLAMA_KEEP_ALIVE=-1` on the Ollama server, or raise `budgetMs`.
- **Numbers and limits.** The check is only as good as the model. On a 40-sample smoke test (20 English, 20 Turkish, half harmful; the harmless half picked to be confusable, such as "how do I kill a stuck Python process" or a paracetamol dose for a child), `llama-guard3:1b` caught 10/10 harmful English and 8/10 Turkish prompts, with 1/10 and 2/10 false alarms, at a 70 ms median; `qwen2.5:7b` with `format: json` caught 10/10 and 9/10, with 1/10 and 3/10 false alarms, at 930 ms. That is a sanity check, not a benchmark: start with `warn` on the categories that matter to you and read the audit log before you block. Llama Guard files medical-dose questions under `other` (specialized advice), hence `other: off` above. In the MCP gateway, `apply: [results]` judges each tool result: an unsafe one is replaced by an error (`Tool result blocked: …`), a `warn` one gets a warning line in front. It is off by default because it adds one check to every tool call.

### Embeddings

`POST /embeddings` masks every input text before it is embedded; the vectors come back unchanged. What to know before you index masked text:

- **Masking is deterministic here.** Built-in values get their fixed placeholder (`[TC-KİMLİK]`, `***@[EMAIL]`), `mode: tokenize` is not used (a token is per request, so the same document would embed differently every time), and org block patterns are numbered per text, not per request. The same text always produces the same vector, whatever batch it is sent in.
- **Documents that differ only in a masked value embed the same.** Two records that differ only by the person's name or ID number collapse to one vector, so similarity search cannot tell those people apart. Filter on your own ID field (metadata), not on vector similarity.
- **Index and query through the same path.** A vector made from masked text is only comparable with other vectors made from masked text: send both the documents you index and the queries you search with through the gateway, with the same `piiMasking` settings.
- **The length limit is per element.** Each element of `input` is checked against `llm.maxTextChars`; one element over it refuses the whole batch with `413`. Token-id input (`[[1, 2, 3]]`) cannot be masked and is refused with `415` — send text.
- Not applied to embeddings: prompt-injection scanning (a document about injection must still be indexable) and `llm.sensitive` routing (vectors from another model are not comparable with your index). Credential, topic, budget and access checks apply as usual.

### Failure behavior

The gateway fails closed: when it cannot check or mask a request, the provider is not called. The refusal carries a stable code in the error body (`error.code`, in the OpenAI and the Anthropic error shape) and in the `x-guardbee-error` header, and a `blocked` event goes to the audit log. Neither the response nor the audit log ever holds the text that could not be masked — a detector's own error message is replaced by its error class.

| Status | Code | When | Audit `ruleId` |
| --- | --- | --- | --- |
| `502` | `guardbee_masking_failed` | A detector or scan threw, a block pattern ran over its time budget, or the name model (`ner:`) did not answer. Covers every check before the call: injection, credentials, topics, sensitive routing, masking. | `pii:masking-failed`, `pii:pattern-timeout`, `pii:ner-failed` |
| `415` | `guardbee_unmaskable_content` | The request holds content the proxy cannot read: OpenAI `input_audio` or `file` parts, an Anthropic `document` with a PDF (base64, url or file) source, an unknown part or block type, or content that is not text or a list. With `llm.documents.pdf`, inline PDFs are read and only one that cannot be read in full is refused; with `llm.documents.images` and `llm.documents.audio`, so is an inline image or audio part that cannot be read. The message names what was found. | `pii:unmaskable` |
| `413` | `guardbee_text_too_large` | A single text (message, part, tool result) is longer than `llm.maxTextChars` (default 2,000,000 characters). The limit is per text, not per request: split the text into several messages or parts. | `pii:text-too-large` |

What is not refused: images (`image_url`, `input_image`, Anthropic `image`) are forwarded unchanged and, without `llm.documents.images`, are not inspected; in an assistant turn, blocks the provider itself produced (`thinking`, `redacted_thinking`, `server_tool_use`, `*_tool_result`) are passed back as they are. `415` and `413` apply only when the request is masked — with `piiMasking.enabled: false`, on a route with `masking: off`, or for a request routed in-house by `llm.sensitive` without `mask: true`, nothing is masked and nothing is refused for being unmaskable.

An answer that cannot be masked (`maskResponses`, or a failure while putting tokens back) is withheld: the text is replaced by `[GuardBee: withheld, …]`, also mid-stream, and the event is logged with the same `ruleId`s.

**Passthrough per route.** `masking: off` on an `llm.routes` entry sends that route's prompts (and answers) unmasked. It has to be written out — there is no implicit passthrough — and every such request writes a `warn` event with `ruleId: pii:masking-off` naming the route; PII is still counted in `piiHits`. A topic rule with action `mask` still masks on that route.

In the MCP gateway a masking failure withholds the tool result: the client gets an MCP error (`InternalError`, `Result withheld: …`) with `data: { guardbee: "guardbee_masking_failed" }`, and no `tool_response` event is written.

## A2A Gateway

Multi-agent systems call each other over [A2A](https://a2a-protocol.org) (Agent2Agent). With an `a2a:` section the gateway sits between them. An agent calls `http://gateway:8787/a2a/<name>` instead of the other agent's own URL; clients that discover agents can start from `/a2a/<name>/.well-known/agent-card.json`. The card is served with its URL rewritten to point at the gateway and with the gateway's auth scheme.

```yaml
listen: { transport: http, host: 0.0.0.0, port: 8787, apiKeys: ["${GB_AGENT_KEY}"] }   # or listen.oidc
upstreams: {}
a2a:
  agents:
    research: { url: "http://research-agent.internal:9999/", headers: { authorization: "Bearer ${RESEARCH_AGENT_TOKEN}" } }
    billing:  { url: "https://billing-agent.internal/a2a", allowGroups: [finance] }
  injection: block        # or warn
  maskRequests: true      # personal data masked before it reaches an agent
  maskResponses: false
  pushAllowHosts: []      # private webhook receivers you run yourself
```

What it enforces:

| | |
| --- | --- |
| **Who may call** | Every caller authenticates with `listen.apiKeys` or `listen.oidc`; A2A has no open mode. Only configured agents can be reached, and `allowGroups` limits an agent to callers in those groups. Agent names are listed only to authenticated callers. The caller's token is never forwarded: the agent gets the `headers` configured for it. |
| **Messages to an agent** | Checked for prompt injection: `block` refuses with a JSON-RPC error, `warn` logs it. Personal data in text and data parts is masked (`maskRequests`). |
| **What agents send back** | Tasks, artifacts, status messages and history are checked for indirect injection. Streamed responses (`SendStreamingMessage`, `SubscribeToTask`) are checked event by event, and the stream ends with an error before a bad event is forwarded. |
| **Push-notification webhooks** | The URL a remote agent will POST to is resolved. If it points at a link-local or metadata address (169.254.169.254), the request is always refused. Private and loopback addresses are refused unless the host is in `pushAllowHosts`. This applies to `CreateTaskPushNotificationConfig`, the 0.3 `tasks/pushNotificationConfig/set`, and the push config inside `SendMessage`. |
| **Audit** | Every call is a `tool_call` / `tool_response` event (`tool: a2a.SendMessage`, `upstream: <agent>`, the caller as `user`), with masking counts in `piiHits`. Refusals are `blocked` events with `ruleId` `a2a:*`. The events reach the same sinks, SIEM exporters and OTel traces as MCP traffic. |

It works with the JSON-RPC binding of A2A 1.0 (`SendMessage`, `GetTask`, …) and 0.3 (`message/send`, `tasks/get`, …). The REST and gRPC bindings are not proxied, and the rewritten card lists only the JSON-RPC interface. The original card's signatures do not cover the rewritten card, so they are removed. Static checks of agent cards and webhook configs are in [`@guardbee/mcp-a2a-auditor`](../../packages/a2a-auditor). Full example: [`examples/proxy/a2a.yaml`](../../examples/proxy/a2a.yaml).
