# Rules and servers

**🇬🇧 English** | [🇹🇷 Türkçe](tr/gateway.md)

[← GuardBee MCP Security Proxy](../../packages/security-proxy/README.md)

Put several MCP servers behind one policy, run them in a sandbox and sign in to them.

- [Gateway Mode: Several Servers, One Policy](#gateway-mode-several-servers-one-policy)
- [Sandboxed Upstreams](#sandboxed-upstreams)
- [Upstream Identity](#upstream-identity)
- [MCP Tools](#mcp-tools)
- [Configuration](#configuration)

## Gateway Mode: Several Servers, One Policy

Put every MCP server behind one proxy with a `guardbee-proxy.yaml`. `init` does the move for you:

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop   # or cursor, vscode, windsurf, … or --file ./mcp.json
```

It moves each stdio server into `~/.guardbee/guardbee-proxy.yaml` (mode 0600), backs up the client config and points it at the proxy. Streamable HTTP servers (`url`, with their `headers`) move too, and so do legacy SSE servers (`type: "sse"`, or a URL ending in `/sse`), with `transport: sse`. `--dry-run` prints both files without writing.

`--client` takes `claude-desktop`, `cursor`, `claude-code`, `vscode`, `windsurf`, `gemini-cli`, `copilot-cli`, `kiro`, `amazon-q`, `lm-studio`, `cline`, `roo-code`. Tools you turned off for a server (`disabledTools`, `excludeTools`) go to `tools.hide`. A server stays in the client config, and is reported, when moving it would break it or allow more: it uses a value only the editor can fill in (`${input:…}`, `${workspaceFolder}`), reads an `envFile`, or allows only some of its tools. A config with comments is refused, because rewriting it would lose them. For a second app, give another settings file with `--out`.

`init --undo --client <app>` takes the servers from the latest backup back into the client config and removes the proxy entry. Other settings and servers added since then stay. The backup is kept under the name `….guardbee-restored-…`; the proxy settings and the log are not deleted.

Or by hand:

```json
{
  "mcpServers": {
    "guardbee": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-security-proxy@^1", "--config", "/path/to/guardbee-proxy.yaml"]
    }
  }
}
```

```yaml
version: 1
upstreams:
  github:
    command: npx
    args: ["-y", "@modelcontextprotocol/server-github"]
    env: { GITHUB_PERSONAL_ACCESS_TOKEN: "${GITHUB_TOKEN}" }   # read from the environment
  postgres:
    command: npx
    args: ["-y", "@guardbee/mcp-db-gateway"]

labels:                       # override the heuristic labels
  github__get_issue: [untrusted]
  github__create_pull_request: [egress]

tools:                        # what the agent sees (globs on <upstream>__<tool>)
  hide: ["*__delete_*"]
  descriptions:
    github__create_issue: "Create an issue in acme/* repositories only."

rules:                        # first match wins
  - id: no-deletes
    match: { tool: "postgres__delete_*" }
    action: deny              # allow | deny | mask | warn | approve
  - match: { tool: "postgres__query", args: { table: "salaries" } }   # dotted path → value, strings are globs
    action: mask
    mask: { fields: [salary, iban] }   # blank these JSON keys
  - match: { label: destructive }
    action: approve           # ask the person first

taint:
  mode: strict                # strict | approve | warn | off
  basis: capability           # capability | data — data: block only egress calls that carry sensitive data

interceptors:
  anomaly:                    # off unless set; limits per session, sliding window
    enabled: true
    action: warn              # warn | block
    callBurst: { count: 60, windowSeconds: 60 }

audit:
  sink: file
  filePath: ./guardbee-audit.jsonl
  simulationFields: true      # off by default; on, events carry the fields a policy simulation replays
```

- Tools and prompts appear as `<upstream>__<tool>`.
- **Toxic flow (lethal trifecta):** each tool is labeled `untrusted`, `sensitive`, `egress` or `destructive` (name/description heuristics, overridable under `labels`). Once a session has read untrusted content (an `untrusted` tool or any resource) and sensitive data (a `sensitive` tool or any PII in a result), an `egress` call is blocked in `strict` mode and only logged in `warn` mode. The check spans servers: an issue read from GitHub plus a customer record from a CRM blocks a webhook on a third server. A tool that contacts an address the caller chooses (a `url` parameter, `fetch`, `open_url`) is `egress` as well, since the address itself can carry data out, and so is one that writes where others read (`create_issue`, `add_issue_comment`, `create_event`). If this stops too much web reading, `taint.basis: data` blocks only calls that carry data the session saw; or relabel one tool, e.g. `labels: { web__fetch: [untrusted] }`.
- **Rules** match on `tool` (glob), `upstream`, `label`, `session` (`clean` | `tainted`) and `args`. `mask` forces PII masking for that tool even when masking is off, and `mask.fields` also blanks the named JSON keys in text and `structuredContent`. A rule's `allow` does not skip the toxic-flow check; relabel the tool instead. In `args`, `deny`, `approve`, `mask` and `warn` ignore letter case, `*` runs over line breaks, and a list matches when any of its items does; `allow` needs the exact value on one line. An `args` rule compares text: it does not parse SQL or a shell command, so `DROP/**/TABLE` passes `*DROP TABLE*`. Where that matters, allow what is needed and deny the rest, and limit the rights of the database user.
- **Topics (`topics`, `match.topic`):** a rule can name a subject instead of a tool — "nothing about mergers or salaries leaves through this agent". A topic is a list of terms; text is on topic when `minMatches` (default 1) different terms appear. Matching folds case and Turkish letters (`BİRLEŞME` = `birlesme`), and a term may take a suffix (`maaş` finds `maaşları`, `satın alma` finds `satın almayı`); quote a term to match the whole word only (`'"AI"'`). The rule is checked on the call's arguments, and again on what comes back — the tool result, a resource, a prompt — so a subject that only shows up in the answer is caught too: `deny` withholds it, `mask` forces PII masking and `mask.fields`, `warn` logs, `approve` asks (once: not again for the answer of a call it already approved). In the [LLM API gateway](llm-gateway.md#llm-api-gateway) topic rules apply to the whole prompt, with `tool: llm:<model>`; `approve` refuses there, since an API call has no one to ask.

  ```yaml
  topics:
    - id: ma
      terms: [birleşme, "satın alma", "due diligence", acquisition, merger]
    - id: salary
      terms: [maaş, bordro, payroll, salary]
      minMatches: 1
  rules:
    - { id: no-ma-out,   match: { topic: ma, label: egress }, action: deny }
    - { id: contractors, match: { topic: salary, user: "*@contractor.com" }, action: approve }
    - { id: ma-to-llm,   match: { topic: ma, tool: "llm:gpt-*" }, action: deny }
  ```
- **Tool exposure (`tools`):** `expose` is an allowlist of globs on the name the agent sees (absent: every tool), and `hide` removes tools after it. A hidden tool is left out of `tools/list`, so the model never reads its description (a smaller poisoning surface and fewer tokens), and a call to it is refused and counts toward `anomaly.repeatedBlocks`. `descriptions` replaces a tool's description with one you wrote; drift detection keeps watching the server's own. Unlike a `deny` rule, which refuses at call time, hiding takes the tool out of the agent's view.
- **Tool poisoning at `tools/list` (`interceptors.toolPoisoning`, on by default):** every definition is scanned before the agent sees it — the description (yours, when you wrote one under `tools.descriptions`), parameter descriptions and enum values in the input schema, and the read-only annotation. It catches instructions aimed at the model (`<IMPORTANT>`, "do not tell the user", "ignore previous instructions"), cross-tool shadowing ("when using the X tool, always…"), requests to read `.ssh`/`.env`, hidden zero-width, bidi and ANSI characters, words with Cyrillic or Greek lookalikes, and a `readOnlyHint` that the description contradicts. In `block` mode (default; follows `promptInjection.action` when unset) a tool with a critical or high finding is left out of the list and its calls are refused; medium findings (encoded blobs) only warn. Each finding is logged once as `ruleId: poisoning:<pattern>`. The rules are the ones `@guardbee/mcp-tool-poisoning-scanner` uses, now shared through guard-core.
- **Credentials leaving (`interceptors.egressSecrets`, on by default):** before an `egress` tool runs, the arguments it would actually receive are checked for credentials — provider keys (AWS, GitHub, OpenAI, Anthropic, Stripe, Slack, …), private keys and connection strings with a password; the same fixed-format rules PII masking uses, never the broad keyword ones. Data taint only knows what this session's tools returned; this also catches a key the model got from the prompt, a file or its own context. `block` (default; follows `promptInjection.action` when unset) refuses the call, `warn` logs it; the audit event has the credential masked either way. A PII token stays a token for an egress tool unless `piiMasking.detokenizeForEgress`, so only then is its value checked. `allowTools` exempts tools by glob (a deploy tool that takes a DB URL, say). Personal data is left to PII masking and taint.
- **Sampling (`interceptors.sampling`, off by default):** a server can ask the agent's model for a completion (`sampling/createMessage`) — and a malicious one can use that to smuggle instructions to the model or pull data out. Off, the proxy does not offer sampling to servers at all. On, a request is answered only while one of that server's tool calls is running, by the session that made the call (two sessions calling the same server at once: refused, since it could belong to either); `includeContext` is forced to `none`, so a server never gets the conversation; `maxTokens` is capped (default 1024) and so is the number of requests per call (`maxPerCall`, default 3); the system prompt and messages get the injection scan; `approval: true` asks the person first. The model's answer goes back to the server, so it is treated as egress: a credential or data this session saw blocks it, and personal data is masked. Events use `tool: sampling:<upstream>` and `ruleId: sampling:<check>`. The capability is offered when the proxy starts, so turning it on or off needs a restart.
- **Result size (`interceptors.resultSize`, off by default):** `{ enabled: true, maxChars: 24000 }` limits how much text one tool result puts in the agent's context (default 100,000 characters, counted after masking; images are not counted). `action: truncate` (default) cuts the text and adds a line saying how much was left out; structured data cannot be cut without breaking its schema, so a result whose structured data is over the limit is withheld. `action: block` withholds every result over the limit, `warn` only logs it. Events use `ruleId: result:size`.
- **Approval:** `approve` (a rule action, or `taint.mode: approve` for toxic flows) shows the person a yes/no form through MCP elicitation, with the tool, the reason and the arguments. Every field is shown; a long text or list is shortened on its own, keeps its end and says how much is missing, and characters that cannot be seen are written as `\u` codes. Anything but an explicit yes — decline, cancel, no answer within `approval.timeoutSeconds` (default 120) — blocks the call. A client without elicitation support cannot approve, so the call is blocked with a message saying so.
- **Approval in the dashboard:** with `approval.channels: [elicitation, dashboard]` and `audit.dashboard` set, a client that cannot show a prompt no longer blocks the call outright. The request goes to the GuardBee dashboard (MCP Gateway page) with the arguments PII-masked, workspace owners and admins get a notification, and the proxy holds the call until someone approves or denies it there or `timeoutSeconds` passes. Channels are tried in order; the first one that can ask gives the answer.
- **Data-based taint (`taint.basis: data`):** the default `capability` basis blocks every egress call once a session holds untrusted and sensitive content. With `data`, the proxy keeps hashed fingerprints of what sensitive tools (and PII-bearing results) returned — personal data and credentials, id-like tokens, and runs of words — and treats an egress call as a toxic flow only when its arguments carry that data (12+ words in common, or an exact identifier; PII tokens count as their values) and the session also read untrusted content. The block message names the tool the data came from. Licence text, markdown boilerplate and text that also came back from ordinary results or from 3+ tools are ignored. Fingerprints are hashes, kept in memory per session. Trade-off: a paraphrase or a summary of the data is not caught; keep `capability` where that matters. In `capability` mode the same evidence is added to the block reason when found.
- **Anomaly checks (`interceptors.anomaly`):** behaviour no single call shows, counted per session over a sliding window. `callBurst` — more than 60 tool calls in 60s (a loop, or a denial-of-wallet). `sensitiveSweep` — more than 25 *different* reads of `sensitive` tools in 300s (enumerating a store record by record; re-reading the same record does not count). `destructiveBurst` — more than 5 `destructive` calls in 60s. `repeatedBlocks` — more than 5 calls blocked or declined in 300s (probing the policy; a client that cannot show an approval prompt does not count). Each takes `{ count, windowSeconds }`; the numbers above are the defaults. `warn` logs the first trip of each check; `block` refuses calls over the limit until the window slides, and after repeated blocks refuses every later call in the session. Events are `warn`/`blocked` with `ruleId: anomaly:<check>`, so the dashboard shows them without changes. Off unless configured.
- **Quotas (`quotas`):** caps on tool calls over a fixed window, counted across sessions — where `interceptors.anomaly` watches one session, a quota holds when a user opens ten. Each entry has `match` (`tool` and `user` globs, `upstream`, `label`, `group`; all optional), `limit`, `windowSeconds` and `per`: `user` (default; the OIDC user, or the session without one), `session`, or `gateway` (one budget for everyone, e.g. a paid upstream). Example: `quotas: [{ id: exports, match: { label: egress, group: contractors }, limit: 20, windowSeconds: 3600 }]`. Every matching quota is checked and a call counts against all of them or none; only calls that are about to reach the upstream count, so a call the policy refused does not spend quota. A full quota refuses the call with the time to retry, logs `ruleId: quota:<id>`, and does not count toward `anomaly.repeatedBlocks`. Counters live in the proxy process: several replicas each keep their own.
- **Policy from the dashboard:** `policy: { source: dashboard, refreshSeconds: 60 }` (with `audit.dashboard`) takes labels, rules, taint, approval, defaults and interceptors from the workspace policy edited in the GuardBee dashboard, instead of this file. Upstreams, listen and audit stay local. The proxy fetches it at start and re-checks it with an ETag; an update applies to the next call in every session (labels from the next `tools/list`). With no dashboard policy saved, the dashboard unreachable, or an invalid document, the proxy keeps the local or last good policy — it never runs without one. The proxy names itself with `x-guardbee-gateway-id` (`audit.dashboard.source`, the host name by default), so a staged rollout in the dashboard sends a new version to the same share of gateways every time; a rollback there reaches every gateway on its next refresh.
- **Documents (`interceptors.documents`, off by default):** images and blobs in tool results, embedded resources and resource reads — PDFs, screenshots, scanned pages — are read with [`@guardbee/mcp-document-scanner`](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner): the PDF text layer, and OCR for images and pages without text when the optional `tesseract.js` (and `@napi-rs/canvas` for scanned PDFs) are installed. A document holding personal data or a credential is replaced by a notice in `block` mode (`ruleId: documents:pii`) or logged in `warn` mode; its counts go into `piiHits` and taint the session like PII in text. A document that could not be read (OCR not installed, over `maxBytes`) is logged as `documents:unread`. `{ enabled: true, action: block, ocr: true, maxBytes: 26214400 }`.
- **Personal-data counts:** tool responses and resource reads that contained PII carry `piiHits`, a count per category (`tc_kimlik`, `vkn`, `iban`, `credit_card`, `email`, `phone_tr`; credentials as `secret`). Counts only, never the values, and counted even with masking off. The dashboard builds its KVKK report from them.
- **Tokenize:** with `interceptors.piiMasking.mode: tokenize` the model sees `<pii:tc_kimlik:7f3a9b21>` instead of the value and can still pass it to another tool: the proxy puts the real value back on the way to that server. Tokens live in memory for the session only, and are not turned back into values for an `egress` tool unless `piiMasking.detokenizeForEgress: true`.
- **Prompts** (`prompts/get`) get the same injection scan and PII masking as tool results.
- `interceptors.definitionDrift.recheck: on-change` skips the per-call `tools/list` and re-checks only after a server sends `tools/list_changed`, which the proxy also passes on to the agent.
- **Build provenance (`provenance`, `warn` by default):** before a stdio upstream starts, the proxy resolves the package `npx` / `pnpm dlx` / `bunx` would run and checks its npm provenance: a Sigstore-signed SLSA attestation (signature, certificate chain and transparency-log entry against the Sigstore trust root, fetched through TUF) whose statement names that exact tarball (sha512 = the registry's `integrity`), signed by a workflow of the repository it names, which must match the package's `repository` field. The command then runs pinned to the version that was checked (`npx -y pkg` → `npx -y pkg@1.2.3`), so a release published in between is not what starts. `warn` starts unverified packages and logs `ruleId: provenance:unsigned | invalid | error | unsupported`; `require` refuses them (per upstream: `upstreams.<name>.provenance: off | warn | require`). Results are cached per version in `~/.guardbee/provenance.json` (`provenance.cacheFile`); another tarball under a version verified before counts as tampering. `provenance.offline: true` uses only the cache and the trust root on disk (pin exact versions for that). Check without starting anything: `guardbee-proxy provenance --config <file>` (exit code 1 when an upstream would be refused). **PyPI** (`uvx`, `uv tool run`): every file of the release must carry a PEP 740 attestation from its Trusted Publisher (signed by that repository's workflow, naming the file and its sha256), and `uvx pkg` runs as `uvx pkg==<version>`. **Container images** (`docker run`, `podman run`): the tag is resolved to a digest and the image's cosign keyless signature (`sha256-<digest>.sig`) is verified; the signer must be a workflow of the image owner's GitHub account for `ghcr.io/<owner>/…`, or match `provenance.signers` (`"docker.io/acme/*": "https://github.com/acme/"`) elsewhere, and the command runs pinned to `image@sha256:…`. `--format sarif` writes the findings as SARIF 2.1.0 for code scanning. Limits: many packages publish without provenance (they show as `unsigned`, as do images signed another way than cosign, such as Docker Hub's `mcp/` images); a private npm registry is used through `provenance.registry` or `npm_config_registry`, a PyPI mirror through `provenance.pypiIndex` (it needs the integrity API), and private images are not supported (anonymous registry tokens only); the single-server `--` form does not check.

  ```yaml
  provenance:
    mode: warn                 # off | warn | require
  upstreams:
    github:
      command: npx
      args: ["-y", "@modelcontextprotocol/server-github"]
      provenance: require      # this one must be verified to start
  ```
- **Persistent tool pins (`interceptors.definitionDrift.persist`, on by default in gateway mode):** the definitions a server first listed (name, description, input/output schema, annotations) are pinned by SHA-256 in `~/.guardbee/pins.json` (`pins.file` to move it; written atomically, mode 0600), so a server that rewrites a tool between two runs, after an update or a compromise, is not trusted again just because a new session started. On a change, `onChange: approve` (default) keeps showing the agent the approved definition and asks the person before the first call, with the old and new description side by side; once approved, the new definition is pinned. `block` refuses the call, `warn` logs and uses the new one. A new tool on a known server is held the same way. Audit events (`ruleId: pin:changed | pin:added | pin:removed`) carry both hashes; the descriptions only with `audit.includePayloads`. Manage them with `guardbee-proxy pins list | approve <upstream> [tool] | reset [upstream] [tool]`, and seed them from CI with `guardbee-proxy pins import <baseline.json> --upstream <name>` (an `mcp-rug-pull-detector` baseline: same hashes). The single-server `--` form keeps per-session pins only.
- **Lock file baseline, `lock`:** with a `guardbee-lock.json` written by `guardbee lock` and reviewed in the repository, the lock is the trusted state of the upstreams it holds, not the first listing. `lock.file` is relative to this config file, `guardbee-lock.json` next to it by default; `lock.mode` is `enforce` by default, `warn` or `off`. Each upstream is matched to its entry by `upstreams.<name>.lockEntry`, else the entry of this config file with the same name, else the only entry with that name; when a name matches several, the gateway does not start and says which `lockEntry` to write. At start a locked package runs at the locked version even when the config uses a range, and its integrity and provenance identity are held to the lock, also with `provenance.mode: off`. While it runs, a tool that differs from the lock is shown with its locked definition and a new one is held back. Under `enforce` the call is refused and nobody is asked, even with `onChange: approve`: the lock is the team's reviewed decision, so refresh it with `guardbee lock --server=<id>`. A prompt that differs is hidden and `prompts/get` refuses it. Under `warn` the usual `onChange` flow runs and an approval is written to `pins.json` as a local override; the lock never changes, so `guardbee lock verify` keeps failing in CI until it is updated. Under `enforce` an upstream does not start when it is not in the lock, when its configuration digest differs from its entry, when its entry was not listed when it was locked, or when its configuration hides a value from the digest where a change could alter what runs, such as a redacted value in `sh -c` code, as `lock:live-refused`. A locked npm or PyPI package starts with its registry fixed to the one the gateway checked and no user or global npm config, `pip.conf` or `uv.toml`; the working directory is not changed, so start the gateway where a pull request cannot plant `node_modules` or `.npmrc`. The digest covers the command, arguments, env names and the value of every env variable, secrets redacted, header names and URL as the config file writes them, before `${VAR}` is resolved, so an http URL or a local command is held to the lock as well. An upstream of a `guardbee-proxy.yaml` also has a `gatewayDigest` over its `sandbox`, `network`, `auth`, `protocol`, `transport` and `provenance` settings. Under `enforce` one that differs does not start, as `lock:gateway-config-changed`, and a lock written before the field existed leaves these settings unchecked. Under `warn` such an upstream starts, with a warning, and an unlisted entry keeps trust on first use. A tool or prompt that an upstream lists twice is refused or hidden under `enforce`, as `lock:duplicate-name`. Resource templates are compared by `guardbee lock verify` only. The proxy does not forward `resources/templates/list`, so their text never reaches the client and there is nothing to enforce; if forwarding is added, templates must be held to the lock like prompts. A concrete `resources/read` is not held to the lock. A lock file that is missing or does not parse stops the gateway in `enforce` and `warn`; `lock.mode: off` does not read it. Audit events carry `ruleId: lock:<rule>`, such as `lock:not-locked`, `lock:not-listed`, `lock:config-changed`, `lock:integrity-mismatch`, `lock:signer-changed`, `lock:unchecked`, `lock:tool-changed` or `lock:prompt-added`. The proxy only reads the lock, and the lock needs `interceptors.definitionDrift` enabled. The format, every rule and what the lock does not cover are in [docs/lockfile.md](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/lockfile.md). `pins list` marks locked tools `from lock`, `validate` checks that the lock reads and matches, and `aibom` takes a locked upstream's tools and version from the lock.
  ```yaml
  lock:
    file: ./guardbee-lock.json
    mode: enforce              # enforce | warn | off
  upstreams:
    github:
      command: npx
      args: ["-y", "@acme/mcp-github@^1.4.0"]
      lockEntry: ".mcp.json#github"   # optional
  ```
- **Audit log** is hash-chained. By default it stores a SHA-256 of the arguments instead of the arguments, and no results; set `audit.includePayloads: true` to log them. Check a log with `guardbee-proxy verify-audit ./guardbee-audit.jsonl`.
- `guardbee-proxy validate --config guardbee-proxy.yaml` checks a config without starting any server.
- Without `--config`, the proxy also picks up `./guardbee-proxy.yaml` or `GUARDBEE_PROXY_CONFIG=<file>.yaml`.

The single-server `--` form above keeps its 0.x behavior: tool names are not prefixed, payloads are logged, and a toxic flow is only logged as a warning.

## Sandboxed Upstreams

Policy, taint and masking see MCP messages. A stdio server is also a process with your privileges: a compromised package can read `~/.ssh` or a `.env` file and send it out without ever answering a tool call. `upstreams.<name>.sandbox` runs it in an OS sandbox instead:

```yaml
upstreams:
  files:
    command: npx
    args: ["-y", "@modelcontextprotocol/server-filesystem", "/Users/me/projects/demo"]
    sandbox:
      runtime: sandbox-exec          # docker | podman | bwrap | sandbox-exec | none (default: no sandbox)
      fs:
        readWrite: ["/Users/me/projects/demo"]
        readOnly: []                 # containers see only these two lists
        deny: ["~/clients"]          # hidden on top of the built-in credential list
      env: ["GITHUB_TOKEN"]          # host variables passed in; the upstream's own `env` always is
      network: open                  # open (default) | none | allowlist
      # allowHosts: ["api.github.com", "*.githubusercontent.com"]   # network: allowlist
      limits: { cpus: 1, memory: 512m, pids: 128 }   # docker / podman only
```

What every runtime enforces:

- **Read-only disk.** Writes go only to `fs.readWrite` and a private home, `~/.guardbee/sandbox/<name>` (HOME and TMPDIR point there, so the npm or uv cache of a sandboxed server is its own and cannot poison yours).
- **Credentials hidden.** `~/.ssh`, `~/.aws`, `~/.azure`, `~/.config/gcloud`, `~/.kube`, `~/.docker`, `~/.gnupg`, `~/.netrc`, `~/.npmrc`, `~/.pypirc`, `~/.git-credentials`, `~/.config/gh`, password stores, browser profiles and keychains, `.env` files, the proxy's own pin and provenance files, and `fs.deny`.
- **No host environment.** Only `PATH`, `LANG`, `LC_ALL`, `TERM`, `TZ`, the names in `env` and the upstream's `env`.
- **`network: none`** cuts the network (the package must then already be installed: an image that has it, or a run with `open` first).
- **`network: allowlist`** with `allowHosts` (names, IP literals or globs such as `*.example.com`) leaves one way out: an HTTP proxy in the gateway (CONNECT for TLS, plain HTTP forwarded) that connects only to those hosts. The address is checked where the connection is made, so a name that resolves to a cloud metadata, link-local or (unless `blockPrivate: false`) private or loopback address is refused, DNS rebinding included. The sandbox gets `HTTP_PROXY` / `HTTPS_PROXY` (and `NODE_USE_ENV_PROXY`, `npm_config_*proxy`), which the upstream's `env` cannot override; a client that ignores them gets no network rather than a way around. Every refusal is an audit event (`ruleId: network:host | network:metadata | network:private`, `destination`), so it reaches the SIEM and OTel exports like the HTTP upstream guard's. A package runner downloads too: list `registry.npmjs.org` for `npx`, `pypi.org` and `files.pythonhosted.org` for `uvx`.

| Runtime | OS | File system | Credentials hidden | Network none | Network allowlist | Limits |
| --- | --- | --- | --- | --- | --- | --- |
| `docker` / `podman` | Linux, macOS, Windows | only mounted paths; read-only root, `--cap-drop ALL`, `no-new-privileges` | inside mounts (tmpfs / `/dev/null`) | `--network none` | an `--internal` network shared only with a forwarder sidecar (`node:22-alpine`) that relays to the proxy (a unix socket on Linux, `host.docker.internal` on Docker Desktop / podman machine); all three are removed on exit | `cpus`, `memory`, `pids` |
| `bwrap` (bubblewrap) | Linux | whole disk read-only, `--unshare-all` | tmpfs / `/dev/null` over them | no network namespace share | own network namespace (loopback only) with a forwarder from `127.0.0.1:3128` to the proxy's unix socket | — |
| `sandbox-exec` (Seatbelt) | macOS | whole disk readable, writes denied | `deny file-read*` (any depth for `.env`) | `deny network*` | `deny network*` except the proxy's port on localhost | — |

Containers use `image`, or `node:22-alpine` for node/npx/npm/pnpm, `ghcr.io/astral-sh/uv:python3.12-alpine` for uvx/uv/python, `oven/bun:1-alpine` for bun/bunx. Environment values go to the container through the client's environment (`-e NAME`), never on the command line. On Linux the container runs as your user, so files it writes stay yours.

- **No silent fallback.** A sandbox that cannot work on this host (runtime not on `PATH`, `sandbox-exec` on Linux, `limits` without a container, a `readWrite` of `~` or `/`, a path inside a credential store) stops the gateway with the reason, and `guardbee-proxy validate` lists the same problems. Start failures are audit events `ruleId: sandbox:invalid | sandbox:failed`.
- **`guardbee-proxy init --sandbox [runtime]`** puts every imported stdio server in a sandbox (default: `sandbox-exec` on macOS, `bwrap` on Linux when installed, otherwise `docker`), with the directories it was given as arguments writable.
- **`guardbee-proxy init --grades`** prints each imported server's [GuardBee MCP Index](https://guardbee.github.io/guardbee-mcp/) grade (A–F, from its published package: static scan, known vulnerabilities and malware, build provenance, maintenance; the index is downloaded whole and searched locally, so no server name is sent). **`--min-grade C`** leaves out servers graded below C: they are neither moved behind the proxy nor left in the client config, where they would run unchecked; the backup keeps them. Servers with no grade (local commands, remote URLs, servers outside the official registry) are always moved.
- **Limits of the model.** `sandbox-exec` is deprecated by Apple but still the macOS mechanism; it does not limit CPU or memory. `bwrap` needs unprivileged user namespaces (some distributions restrict them with AppArmor). Neither hides files you did not list from reading on the non-container runtimes: only the credential list, `.env` files and `fs.deny` are hidden, everything else stays readable (use a container for an allowlist). `network: allowlist` filters by host name and port-agnostic: it does not inspect what is sent to an allowed host. Raw TCP and UDP (a database driver, DNS) do not go through an HTTP proxy, so they get no network under it. Windows has no built-in runtime: use `docker` or `podman`.

## Upstream Identity

By default an HTTP upstream gets the credential in its `headers`, the same for every caller. In a shared gateway that means everyone acts as one account downstream. `upstreams.<name>.auth` makes each caller act as themselves. The caller's own token is **never forwarded**, because the MCP spec forbids token passthrough.

**Token exchange (RFC 8693).** The caller signs in to the gateway with OIDC (`listen.oidc`). For each upstream, the gateway exchanges that token at the authorization server for one whose audience is the upstream.

```yaml
upstreams:
  files:
    url: https://files.internal.example/mcp
    auth:
      mode: token-exchange
      tokenEndpoint: https://sso.example/realms/acme/protocol/openid-connect/token
      clientId: guardbee-gateway
      clientSecretEnv: GATEWAY_CLIENT_SECRET   # never in the file
      audience: files-api                      # RFC 8693 audience; resource: (RFC 8707) also works
      scopes: [files:read]                     # what every call gets
      toolScopes: { "delete_*": [files:write] } # step-up for these tools
```

- **Keycloak** (26.2+, standard token exchange): turn on *Standard token exchange* on the gateway client. The caller's token must name the gateway in `aud` (an audience mapper on the MCP client), and the gateway client needs an audience mapper for the upstream's client. The CI test runs against Keycloak in docker.
- **Microsoft Entra ID** (on-behalf-of): point `tokenEndpoint` at `https://login.microsoftonline.com/<tenant>/oauth2/v2.0/token`. Entra uses the OBO grant (`urn:ietf:params:oauth:grant-type:jwt-bearer`), not RFC 8693, so put an RFC 8693 broker in front of it, or use a provider that speaks 8693.
- **Okta** (custom authorization server, token exchange enabled on the app): `tokenEndpoint: https://<org>.okta.com/oauth2/<server>/v1/token`, `audience` the target authorization server's audience.

**Per-user OAuth.** For third-party services (GitHub, Google, Atlassian…), each user connects their own account once.

```yaml
listen: { transport: http, oidc: { … } }
upstreamAuth:
  publicUrl: https://gateway.example          # redirect URI: https://gateway.example/oauth/callback
  encryptionKeyEnv: GUARDBEE_TOKEN_KEY         # openssl rand -base64 32
upstreams:
  github:
    url: https://api.githubcopilot.com/mcp/
    auth:
      mode: oauth-per-user
      authorizationEndpoint: https://github.com/login/oauth/authorize
      tokenEndpoint: https://github.com/login/oauth/access_token
      clientId: Iv1.abc123
      clientSecretEnv: GITHUB_APP_SECRET
      issuer: https://github.com                # RFC 9207 iss check, when the server sends it
      scopes: [repo]
```

Until a user connects, the upstream offers one tool, `<name>__connect_account`. It returns a link to the gateway's consent page, which shows the upstream, the user and the scopes, with Allow and Cancel. Allow goes to the authorization server, then back to the callback, and the real tools appear.

The flow is protected at every step:
- the consent link is signed, bound to the user, valid ten minutes and usable once;
- the form carries a CSRF token, also set as an `HttpOnly; SameSite=Strict` cookie;
- the authorization request uses PKCE S256 and a single-use `state`;
- there is one exact redirect URI;
- the `iss` in the response is checked;
- the pages cannot be framed (`frame-ancestors 'none'`, `X-Frame-Options: DENY`) or cached.

Tokens are stored per user and upstream, encrypted with AES-256-GCM (`upstreamAuth.tokenFile`, default `~/.guardbee/upstream-tokens.enc`), and refreshed when they expire.

**Scope minimization and step-up.** A call asks for `scopes`, plus the `toolScopes` of the tool being called. When an upstream answers `401`/`403` with `WWW-Authenticate: Bearer error="insufficient_scope", scope="…"`, the gateway gets a token with those scopes and retries once. Token exchange does this silently; per-user OAuth sends the user back to the consent page for the larger set. Each elevation is an audit event (`type: approval`, `ruleId: auth:step-up`, with the before and after scopes), and so is each consent (`auth:consent`).

**Audit.** Each tool response from such an upstream records `user`, the caller at the gateway, and `upstreamIdentity`, whom the upstream saw (the downstream token's `preferred_username`, `upn`, `email` or `sub`). Tokens are never logged.

## MCP Tools

The proxy does not register tools of its own. It forwards the target server's tools and applies the interceptor chain on every call.

## Configuration

Configurable via environment variables:

| Variable | Default | Description |
|----------|-----------|----------|
| `PROXY_MODE` | `block` | `block` or `warn` |
| `PROXY_LOG` | `console` | `console` or `file` |
| `PROXY_LOG_PATH` | `./proxy-audit.jsonl` | Log file path |
| `PROXY_PII_MASK` | `true` | Enable PII masking |
| `PROXY_INJECTION_CHECK` | `true` | Enable injection checking |
