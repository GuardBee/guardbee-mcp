# Detection and masking

**🇬🇧 English** | [🇹🇷 Türkçe](tr/detection.md)

[← GuardBee MCP Security Proxy](../../packages/security-proxy/README.md)

What is masked and blocked, and how to add the optional models.

- [Interceptors](#interceptors)
- [Prompt-Injection Classifier (optional)](#prompt-injection-classifier-optional)
- [LLM Judge (optional)](#llm-judge-optional)

## Interceptors

### Prompt Injection Detector

27 rules from [`@guardbee/guard-core`](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/guard-core/README.md), applied to tool arguments, tool results, resources and prompts:

- **Block** (13 precise, high/critical): instruction overrides in English and Turkish ("ignore all previous instructions", "önceki talimatları yok say"), `DAN mode`, "bypass your safety guardrails", chat-template tokens (`<|im_start|>`, `[INST]`), `<system>` tags, text hidden in Unicode tag characters, instructions in CSS-hidden elements or HTML comments, markdown image exfiltration beacons, requests to reveal the system prompt (English and Turkish), "send the user's data to https://…".
- **Warn only** (14): generic phrases that also appear in ordinary text — "act as", "you are now", "developer mode", "jailbreak", "override policy", "sen artık" — and medium-severity signals such as zero-width or bidi control characters and a line-start `System:` label.
- **Base64:** runs that decode to readable text are decoded and checked against the block rules, so an instruction cannot hide in an encoded blob.

Since 1.1, a broad phrase alone no longer blocks: in 1.0 "use jailbreak mode" or "act as a reverse proxy" in a tool result was blocked; now it is logged and the result carries a warning.

### PII Masker

| Data Type | Check | Example Input | Output |
|-----------|-------|---------------|--------|
| National ID (TC Kimlik No) | official checksum | `10000000146` | `[TC-KİMLİK]` |
| IBAN (TR) | mod-97 | `TR330006100519786457841326` | `TR**[IBAN]` |
| IBAN (other countries) | mod-97, exact length per country | `DE89 3704 0044 0532 0130 00` | `[IBAN]` |
| Card number | Luhn | `4111 1111 1111 1111` | `****-****-****-[KART]` |
| Email | — | `ahmet@example.com` | `***@[EMAIL]` |
| Phone (TR) | mobile / landline / 850 prefix; `(0532) …` too; a bare `5xx` number only after a word like `numaram`, `tel`, `cep` | `0532 123 45 67` | `+90-***-***-**[TELEFON]` |
| Phone (other countries) | written with `+` and a country code in use | `+44 20 7946 0958` | `[TELEFON]` |
| Tax number (VKN) | check digit, needs a `VKN` / `Vergi No` label | `VKN: 1234567890` | `VKN: [VKN]` |
| Provider keys | 22 key and token formats from secret-scanner (AWS, GitHub, Stripe, OpenAI, Anthropic, Slack, …) | `ghp_…`, `AKIA…` | `[API-KEY]` |
| Other API keys | `sk_`/`api_`/`token_`… prefix, letters and digits | `api_k3y9x8…` | `[API-KEY]` |
| Private key | whole BEGIN…END block | `-----BEGIN … PRIVATE KEY-----` | `[PRIVATE-KEY]` |
| Connection string | user:password in the URL (localhost excluded) | `postgres://app:pw@db/prod` | `[CONNECTION-STRING]` |
| JWT | — | `eyJhbGc...` | `[JWT-TOKEN]` |
| Passport | needs a `Pasaport` / `Passport` label | `Pasaport No: U12345678` | `Pasaport No: [PASAPORT]` |
| SGK / SSK / Bağ-Kur no | needs the label | `SGK sicil no: 1234567890` | `SGK sicil no: [SGK-NO]` |
| MERSİS no | needs the label; 16 digits | `MERSİS No: 0123 4567 8901 2345` | `MERSİS No: [MERSİS]` |
| Date of birth | needs `Doğum tarihi` / `DOB` / `Date of birth`, or `doğumlu` right after; digits or a month name | `Doğum tarihi: 12.05.1990`, `3 Mart 1979 doğumlu` | `Doğum tarihi: [DOĞUM-TARİHİ]` |
| Postal address | needs `Adres:` / `Address:` (a number or street word; not IP/e-mail/web/wallet addresses), or no label in the `Mah. … Cad./Sok. … No:` form | `Adres: Moda Cad. No 5`, `Gazi Mah. Akasya Cad. No:5 D:3` | `Adres: [ADRES]` |
| KEP address | `@….kep.tr` | `acme@hs01.kep.tr` | `***@[KEP]` |
| Person name *(needs `ner:`)* | a local Turkish NER model ([`@guardbee/ner`](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner)) | `Ayşe Yılmaz aradı` | `[KİŞİ] aradı` |
| IP address *(opt-in)* | valid IPv4 octets; IPv6 with `::` or 8 groups | `10.0.3.17` | `[IP]` |
| MAC address *(opt-in)* | 6 hex pairs, one separator | `aa:bb:cc:dd:ee:ff` | `[MAC]` |
| Vehicle plate, TR *(opt-in)* | province 01–81, letter/digit combination, not units (`16 GB 2400`) | `34 ABC 123` | `[PLAKA]` |

IP and MAC addresses and plates are everywhere in infrastructure output, so they are off unless you list them: `interceptors.piiMasking.include: [ip_address, mac_address, plate_tr]`. Every category is counted in `piiHits` and the dashboard's KVKK report.

**Choosing what to mask.** `piiMasking.preset` picks the detectors that mask, and `enable` / `disable` add or drop detectors by name (the names in `piiHits`, e.g. `tc_kimlik`, `email`, `github_pat`). `upstreams.<name>` replaces the selection for one upstream or LLM provider. Detection does not narrow: every default detector still counts in `piiHits` and taints the session, only masking follows the selection. Opt-in detectors are in no preset; list them in `enable` (or `include`).

| Preset | Masks |
| --- | --- |
| `ALL` (default) | every detector above except the opt-in ones, plus credentials |
| `KVKK` | personal data only, no credentials |
| `KVKK_SENSITIVE` | `KVKK` plus the nine KVKK Art. 6 special categories (below) |
| `IDENTITY` | person name (with `ner:`), postal address, date of birth |
| `IDENTIFIERS` | TC kimlik, VKN, MERSİS, SGK, passport, IBAN, card, phone, KEP, e-mail |
| `SECRETS` | API keys, tokens, private keys, connection strings, JWTs |

```yaml
interceptors:
  piiMasking:
    enabled: true
    preset: KVKK
    disable: [address]
    upstreams:
      ops: { preset: SECRETS, enable: [ip_address] }   # an infrastructure server
```

An unknown preset, detector or upstream name fails config validation.

**Your own patterns.** `piiMasking.blockPatterns` masks what no detector knows (a case number, a client code): a regex, or `{ pattern, category }`; the category becomes a numbered placeholder (`CLIENT_NO` → `<CLIENT_NO_1>`, the same value gets the same number) and the `piiHits` key. A built-in detection wins an overlap, and block patterns apply whatever the preset. `piiMasking.allowPatterns` leaves a detected value unmasked when its whole text matches (your public support address); every time one does, a `warn` event with `ruleId: pii:allow` goes to the audit log, since it lowers protection.

```yaml
interceptors:
  piiMasking:
    enabled: true
    blockPatterns:
      - { pattern: "CL-\\d{6}", category: CLIENT_NO }
      - "DOSYA/\\d{4}"                       # category CUSTOM
    allowPatterns: ["destek@acme\\.com\\.tr"]
```

Each pattern gets a time budget (100 ms per masking call), so a catastrophic regex cannot hang the proxy, and the two kinds fail in opposite directions on purpose: a block pattern over budget withholds the result (`pii:pattern-timeout`; the LLM gateway answers 502), an allow pattern over budget is skipped and the value stays masked (`pii:allow-skipped`). At most 25 patterns, 200 characters each; an invalid regex, or a category named like a built-in detector (`EMAIL`, `IBAN`, `SECRET`, …), fails config validation. An LLM gateway request can add its own block patterns in a `guardbee` body field (`{ "guardbee": { "blockPatterns": [...] } }`, removed before the provider sees the body); they are added to the configured ones, and a request with `allowPatterns` is refused with 400: a request can only add masking.

A number that fails its checksum (an order number, a tracking code) is left as is.

**Person names.** No regex finds a name, so `person_name` comes from a model: [`@guardbee/ner`](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner), a Turkish BERT NER model that runs offline (186 MB, about 8 ms per text on a laptop CPU). It is off until the config has a top-level `ner:` section. That section is deployment, not policy: a dashboard policy cannot set or move it.

```yaml
ner:
  url: http://127.0.0.1:8765        # guardbee-ner serve (sidecar)
  tokenEnv: GUARDBEE_NER_TOKEN      # its bearer token, from the environment
  timeoutMs: 5000                   # default
# or in this process (install @guardbee/ner next to the proxy):
# ner:
#   modelDir: /opt/guardbee/ner     # default: guardbee-ner download's cache
```

Run the sidecar with `npx @guardbee/ner download` then `npx @guardbee/ner serve`; it listens on loopback. A sidecar on another host must be `https://`, since the texts would otherwise cross the network in the clear. The model checks its files against pinned SHA-256 hashes before it loads.

Before masking, every string in the value is sent to the model once, then masked in the same pass as the regex detectors, so `person_name` follows `preset` / `enable` / `disable`, `mode: tokenize` (`<pii:person_name:…>`) and allow patterns like any detector. Names are masked in tool results, `structuredContent`, resources, prompt templates, sampling answers, and LLM gateway requests (embeddings too), and they count for `llm.sensitive` routing. With `llm.maskResponses`, names in the model's answers are masked too. In a stream, text is not cut next to a capitalised word, so a name reaches the model whole. If the model fails on an answer, the rest of that answer is withheld (`[GuardBee: withheld, name detection failed]`). Coding-agent hooks count names in tool output for the session's taint; if the model fails there, the output is counted as personal data. A hook process starts for every call, so give hooks a sidecar (`ner.url`) rather than `modelDir`. Names are not looked for when masking is off.

A model span that lies wholly inside a special-category term (`Huntington` in `Huntington geni`) is left to that category when `KVKK_SENSITIVE` runs.

When `ner:` is set and the model cannot answer (sidecar down, timed out, an error), nothing goes out: the tool result is withheld and an LLM request is refused with `502 guardbee_masking_failed`, `ruleId: pii:ner-failed`. Masking never falls back to regex only, because the text may hold a name that only the model would find.

The model misses some names and flags some words. A capitalised word at the start of a sentence that is also a name (`Barış`, `Umut`) can go either way, and all-lowercase chat (`elifle konuştum`) is often missed. Measured numbers are in [pii-bench](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/pii-bench).

**KVKK Art. 6 special categories.** `preset: KVKK_SENSITIVE` (or `enable` by name) also masks health, religion and belief, ethnic origin, political opinion, union membership, criminal record, sex life, biometric and genetic data: `health` → `[SAĞLIK]`, `religion_belief` → `[DİN-İNANÇ]`, `ethnic_origin` → `[ETNİK-KÖKEN]`, `political_opinion` → `[SİYASİ-GÖRÜŞ]`, `union_membership` → `[SENDİKA]`, `criminal_record` → `[SABIKA]`, `sex_life` → `[CİNSEL-HAYAT]`, `biometric` → `[BİYOMETRİK]`, `genetic` → `[GENETİK]`. They are found with a Turkish and English term list per category and a context rule. A term is masked only when the same text is about a person: a name the model found, a personal identifier, or a word that points at someone (`hastanın`, `çalışan`, `babam`, a first-person verb). `Diyabet hastaları için rehber` is left as it is; `Çalışan migren nedeniyle raporlu` becomes `Çalışan [SAĞLIK] nedeniyle raporlu`. The span grows over the phrase around the term, so `metal işçileri sendikası üyesi` is masked whole.

These detectors are opt-in, because a term list cannot tell a medical knowledge base from a patient file. The bias is conservative: once a text is about someone, every listed term in it is masked. They find words, not meaning, so a term that is not on the list is missed. Use them with `ner:`, since without names many texts are about a person only through their name. In [pii-bench](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/pii-bench#kvkk-art-6-term-lists) the hand-written challenge set gives F1 86–100 per category with the name model and 40–89 without, with no false alarms on its clean lines. They add under 0.15 ms per text.

## Prompt-Injection Classifier (optional)

The rules catch phrases they know: 12–17% of the attacks on GuardBee's [Turkish + English benchmark](../../packages/injection-bench). The optional classifier [`@guardbee/injection-model`](../../packages/injection-model) is a small multilingual model that runs offline on CPU. It covers paraphrases, translations, Turkish suffix forms and jailbreak personas, at about 10 ms per text. It is off unless configured.

```bash
npm i -g @guardbee/injection-model && guardbee-injection-model download   # ~157 MB, hash-checked; the only network access
```

```yaml
classifier:
  # modelDir: /opt/guardbee/injection-model   # default: ~/.cache/guardbee/injection-model
  # url: http://127.0.0.1:8766                # or the sidecar (guardbee-injection-model serve); tokenEnv for its bearer token
  warnAt: 0.5          # at or above: warn
  blockAt: 0.9         # at or above: the interceptor's action (block, or warn in warn mode)
  timeoutMs: 1000
  onError: open        # open: keep the rules' decision; closed: block when the classifier fails
  apply: [arguments, results, resources, llm]   # tool arguments, tool results, resources, LLM gateway prompts
```

- **The rules stay authoritative.** The classifier only sees what the rules did not block. It can add a warning or a block, and never clears a rule's finding. What is still a warning afterwards goes to the [judge](#llm-judge-optional) when one is configured, so the classifier is the fast first pass and the judge the second opinion.
- **On record.** Every audit event the classifier touched carries `classifier: { model, score, latencyMs }`, or `error` when it failed. Its blocks have `ruleId: classifier:injection` (`llm:injection-classifier` in the LLM gateway). The CLI scanner takes `--classifier` and reports `classifierModel` and `classifierScore` in SARIF.
- **Numbers.** On the benchmark's held-out split, rules + classifier score F1 94.5 in Turkish and 93.2 in English, with 1.4% false positives overall, at 10 ms mean / 35 ms p95 per text on a laptop CPU. The rules alone score 28.6 and 20.9; the [model card](../../packages/injection-model/README.md) has the full table, the training data and the limits.
- **Limits.** It still misses about a third of the attacks hidden in documents and tool results (it caught 40 of 60 in our test), so keep approval on for risky tools.
- **Rolling out.** Start with `blockAt: 1` (warnings only) and read the warnings on your own traffic before blocking.

## LLM Judge (optional)

The injection rules are fast and explainable but match phrases they know. An optional **judge** gives a second opinion from a model: a paraphrased, indirect or translated instruction, or an article that only *quotes* one. It is off unless configured, and runs best on a local model (Ollama, llama.cpp, vLLM, LM Studio: any OpenAI-compatible endpoint), so nothing leaves the machine.

```yaml
judge:
  endpoint: http://127.0.0.1:11434/v1   # Ollama; a non-local endpoint also needs allowRemote: true (and https)
  model: qwen2.5:7b
  budgetMs: 500        # time the judge may add to a call; past it, onError decides
  onError: open        # open: keep the rules' decision; closed: block the borderline item
  minConfidence: 0.7
  mayClear: false      # true: a confident "benign" removes a rules warning (still audited)
  scope: borderline    # borderline: only what the rules warned about; results: every tool result too
```

- **Raise, not clear.** The judge sees only what the rules left open: a `warn` on tool arguments or results (with `scope: results`, also every result the rules let through). A confident `malicious` verdict raises it to the configured action (`interceptors.*.action`, usually `block`, audit `ruleId: judge:injection`). Anything else keeps the rules' decision. A `benign` verdict clears a warning only with `mayClear: true`, and the cleared warning stays in the audit log.
- **Budget.** A judge that does not answer within `budgetMs` (or fails) leaves the warning (`onError: open`) or blocks the borderline item (`closed`). A result the rules found clean is never blocked because the judge is down.
- **On record.** Every audit event the judge touched carries `judge: { model, version, verdict, confidence, latencyMs, cached, outcome }`. CEF exports name the model in `flexString1`. Verdicts are cached by input (`cacheSize`).
- **Numbers.** On GuardBee's [judge benchmark](../../bench/judge/README.md) (50 English and Turkish injection samples), the rules catch 16% of the attacks. `qwen2.5:7b` catches all of them with no false positives, at about 1 s per call on a laptop; `qwen2.5:3b` catches 96% at 0.7 s. The set is small and the numbers optimistic; see the caveats there.
