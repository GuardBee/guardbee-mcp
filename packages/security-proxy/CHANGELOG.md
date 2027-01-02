# @guardbee/mcp-security-proxy

## 1.60.0

### Minor Changes

- [#474](https://github.com/GuardBee/guardbee-mcp/pull/474) [`7343aa4`](https://github.com/GuardBee/guardbee-mcp/commit/7343aa48dfe16849d3aecd3f61490545e411caa3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Security: an approval request now shows every argument. Before, the arguments were cut at 600 characters (2,000 in the dashboard), so a long value could push a later field, such as `bcc`, out of view. Now each long text or list is shortened on its own, keeps its end and says how much is missing. Characters that cannot be seen are shown as `\u` codes. If a call has too many fields to show, the request says so first.

## 1.59.0

### Minor Changes

- [#468](https://github.com/GuardBee/guardbee-mcp/pull/468) [`a81d364`](https://github.com/GuardBee/guardbee-mcp/commit/a81d364b275a72b3f2182cba07d4d9ce310dc24b) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Security: `args` in a policy rule could be passed by with a line break, another letter case or a list (`drop table`, `["a@evil.example"]`). `deny`, `approve`, `mask` and `warn` now ignore letter case, match across line breaks and look at every item of a list. `allow` still needs the exact value, and such a wider match never weakens a later, stricter rule. The same applies to the agent hooks. Rules on `args` may now catch calls they missed before.

- [#468](https://github.com/GuardBee/guardbee-mcp/pull/468) [`c6d2d38`](https://github.com/GuardBee/guardbee-mcp/commit/c6d2d383ddbe7d070c1b3e65c6d031be74b19f35) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Security: an upstream's error (its message and data) now gets the same injection scan and topic rules as a tool result, for tool calls, resources and prompts, and counts for the toxic-flow check. Before, an upstream could put instructions for the model in an error. Personal data and credentials are now also masked in an error's `data`, and in resource and prompt errors. A blocked tool error reaches the agent as a tool result with `isError: true`.

## 1.58.0

### Minor Changes

- [#466](https://github.com/GuardBee/guardbee-mcp/pull/466) [`cab6695`](https://github.com/GuardBee/guardbee-mcp/commit/cab6695c12f2f19b691acf317aa73a112417500f) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Security: the toxic-flow check now counts tools that contact an address the caller chooses (`fetch`, `open_url`, any tool with a URL parameter) and tools that write where others read (`create_issue`, `add_issue_comment`, `create_event`) as `egress`. With `taint.mode: strict`, such a call is now blocked once the session has read both untrusted content and sensitive data. To block only calls that carry data the session saw, set `taint.basis: data`; to exempt one tool, relabel it, e.g. `labels: { web__fetch: [untrusted] }`.

- [#466](https://github.com/GuardBee/guardbee-mcp/pull/466) [`13efe6b`](https://github.com/GuardBee/guardbee-mcp/commit/13efe6b977eb5b33d8cd6bb2a9d710a6bb068923) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Security: an HTTP listener on loopback without `listen.apiKeys` or `listen.oidc` now refuses requests whose `Host` or `Origin` is not this machine, so a web page open in the browser cannot drive the gateway. If you reach such a gateway under another name (a reverse proxy, `host.docker.internal`), list it in the new `listen.allowedHosts`, or set a key. Listeners with a key and stdio are unchanged.

### Patch Changes

- [#465](https://github.com/GuardBee/guardbee-mcp/pull/465) [`64b342c`](https://github.com/GuardBee/guardbee-mcp/commit/64b342c31975d0726a47e5944ea496fb8d35f6ad) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - The classifier no longer scores the `type` label of MCP content blocks together with a tool's text. The label shifted the score and caused a few false alarms.

- [#462](https://github.com/GuardBee/guardbee-mcp/pull/462) [`3c53cf7`](https://github.com/GuardBee/guardbee-mcp/commit/3c53cf7d853261314a9a99816479c673f549b63c) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - README: links to the browser demo of the injection model and to our post on what it catches and misses.

## 1.57.0

### Minor Changes

- [#460](https://github.com/GuardBee/guardbee-mcp/pull/460) [`c4f3039`](https://github.com/GuardBee/guardbee-mcp/commit/c4f3039d11f44c866100ed035e364d45d62c61cc) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Phone numbers of other countries are now masked whole when written with `+` and the country code. Until now a US number became `+1 +90-***-***-**[TELEFON]` and most others were not masked. They become `[TELEFON]`, under the same `phone_tr` detector.

### Patch Changes

- Updated dependencies [[`c4f3039`](https://github.com/GuardBee/guardbee-mcp/commit/c4f3039d11f44c866100ed035e364d45d62c61cc)]:
  - @guardbee/guard-core@1.18.0

## 1.56.0

### Minor Changes

- [#458](https://github.com/GuardBee/guardbee-mcp/pull/458) [`02c5d62`](https://github.com/GuardBee/guardbee-mcp/commit/02c5d62b6ccd2141b7d87fcce9ff7fbedf4d09c0) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - IBANs of every country are now masked. Until now only Turkish ones were: a German or British IBAN passed through unchanged. Turkish IBANs still become `TR**[IBAN]`, the others become `[IBAN]`.

### Patch Changes

- Updated dependencies [[`02c5d62`](https://github.com/GuardBee/guardbee-mcp/commit/02c5d62b6ccd2141b7d87fcce9ff7fbedf4d09c0)]:
  - @guardbee/guard-core@1.17.0

## 1.55.5

### Patch Changes

- [#452](https://github.com/GuardBee/guardbee-mcp/pull/452) [`d56ab6f`](https://github.com/GuardBee/guardbee-mcp/commit/d56ab6fde28f41798dea13c8c921ff14ead6b789) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - README: the optional `classifier:` is recommended again with `@guardbee/injection-model` 0.3.0, with its new numbers and its limits.

## 1.55.4

### Patch Changes

- [#450](https://github.com/GuardBee/guardbee-mcp/pull/450) [`578b020`](https://github.com/GuardBee/guardbee-mcp/commit/578b020e84b506aa097684d0319e439bae43a006) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - README: `@guardbee/injection-model` is not recommended at the moment, because version 0.2.0 blocks many short, ordinary texts.

## 1.55.3

### Patch Changes

- [#448](https://github.com/GuardBee/guardbee-mcp/pull/448) [`b1d10fb`](https://github.com/GuardBee/guardbee-mcp/commit/b1d10fbd90cc9079a97ce12bafc48aed770571c8) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - README: the detection rates of the optional `classifier:` are those of the model that can be downloaded, `@guardbee/injection-model` 0.2.0.

## 1.55.2

### Patch Changes

- [#444](https://github.com/GuardBee/guardbee-mcp/pull/444) [`9e64f6c`](https://github.com/GuardBee/guardbee-mcp/commit/9e64f6c8cba7ec880ef00c32db78dcfa7d334044) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Link each package page to its guide on guardbee.ai, and point `homepage` at the current address.
- Updated dependencies [[`9e64f6c`](https://github.com/GuardBee/guardbee-mcp/commit/9e64f6c8cba7ec880ef00c32db78dcfa7d334044)]:
  - @guardbee/mcp-document-scanner@0.5.2

## 1.55.1

### Patch Changes

- [#424](https://github.com/GuardBee/guardbee-mcp/pull/424) [`4906389`](https://github.com/GuardBee/guardbee-mcp/commit/4906389e1391a26b78cef216f469a93293a003ec) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Installing no longer prints "Unsupported engine" warnings. The Sigstore TUF client, which fetches the trust root for signature checks, now ships inside `@guardbee/guard-core` instead of being a separate dependency. `guardbee lock` needs one package less for signature checks.

- [#424](https://github.com/GuardBee/guardbee-mcp/pull/424) [`03ac820`](https://github.com/GuardBee/guardbee-mcp/commit/03ac820c330752204cb270dee132acb4c479bcdc) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Shorter package descriptions.
- Updated dependencies [[`4906389`](https://github.com/GuardBee/guardbee-mcp/commit/4906389e1391a26b78cef216f469a93293a003ec)]:
  - @guardbee/guard-core@1.15.0

## 1.55.0

### Minor Changes

- [#421](https://github.com/GuardBee/guardbee-mcp/pull/421) [`bf970c1`](https://github.com/GuardBee/guardbee-mcp/commit/bf970c1234ad11c9610928414e368a2b333b299f) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `init --undo` moves the servers back into the app's config and keeps what changed since. `init` now also handles VS Code, Windsurf, Gemini CLI, Copilot CLI, Kiro, Amazon Q, LM Studio, Cline and Roo Code; tools turned off for a server stay off, and a server that only the editor can start stays where it is. New `interceptors.resultSize` cuts or withholds tool results over a length you set (off by default).

### Patch Changes

- Updated dependencies [[`bf970c1`](https://github.com/GuardBee/guardbee-mcp/commit/bf970c1234ad11c9610928414e368a2b333b299f)]:
  - @guardbee/guard-core@1.14.0

## 1.54.1

### Patch Changes

- [#419](https://github.com/GuardBee/guardbee-mcp/pull/419) [`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Rewritten README (English and Turkish): what the package does in plain words, how to install it, an example with real output, what it connects to, reads and changes, and its limits.

- [#419](https://github.com/GuardBee/guardbee-mcp/pull/419) [`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Update the Sigstore client (`@sigstore/tuf` 5). It installs fewer packages and no longer brings in versions of `glob` and `minimatch` with known vulnerabilities.
- Updated dependencies [[`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3), [`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3)]:
  - @guardbee/mcp-document-scanner@0.5.1
  - @guardbee/guard-core@1.13.2

## 1.54.0

### Minor Changes

- [#413](https://github.com/GuardBee/guardbee-mcp/pull/413) [`987c56d`](https://github.com/GuardBee/guardbee-mcp/commit/987c56d35179690a746abebbcac55cdc646838fe) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Removed the usage-telemetry client. It was opt-in and off by default; now no GuardBee MCP server can send usage data to GuardBee, `GUARDBEE_TELEMETRY` has no effect, and `@guardbee/mcp-telemetry` is no longer installed.

### Patch Changes

- Updated dependencies [[`987c56d`](https://github.com/GuardBee/guardbee-mcp/commit/987c56d35179690a746abebbcac55cdc646838fe)]:
  - @guardbee/mcp-document-scanner@0.5.0

## 1.53.1

### Patch Changes

- [#400](https://github.com/GuardBee/guardbee-mcp/pull/400) [`6e53c04`](https://github.com/GuardBee/guardbee-mcp/commit/6e53c0468c296fd9788bd4d7e4ca1561a78e922f) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Faster tool results with personal data: the session's data fingerprints now take the values the masker already found instead of running every PII detector over the result a second time, and each text shingle is hashed once instead of twice. On the gateway benchmark's 4 KB masked result, gateway CPU per call drops from 3.0 to 2.2 ms and one process serves about 490 calls/s instead of 340. What is detected, masked and fingerprinted is unchanged.

## 1.53.0

### Minor Changes

- [#397](https://github.com/GuardBee/guardbee-mcp/pull/397) [`d5d575d`](https://github.com/GuardBee/guardbee-mcp/commit/d5d575dd238ddb8ca92e34a2166d8d9f91fe71d4) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `guardbee-proxy report --lang tr` now renders the compliance section in Turkish: control names (`nameTr`), the gateway's capabilities (`CAPABILITY_TITLES_TR`), threat category titles (`titleTr`) and the disclaimer. KVKK controls use the wording of Law No. 6698 and the Board's Personal Data Security Guide; citations stay as written. The signed report is unchanged, so reports verify as before. The English KVKK control names drop their Turkish parentheticals.

### Patch Changes

- Updated dependencies [[`d5d575d`](https://github.com/GuardBee/guardbee-mcp/commit/d5d575dd238ddb8ca92e34a2166d8d9f91fe71d4)]:
  - @guardbee/guard-core@1.13.0

## 1.52.0

### Minor Changes

- [#395](https://github.com/GuardBee/guardbee-mcp/pull/395) [`a57e6df`](https://github.com/GuardBee/guardbee-mcp/commit/a57e6dfd287a762eb95a8356ca2ca4bca89cded0) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `tenant` for one gateway per tenant: `tenant.id` is written into every audit event (inside its hash) and keeps the tenant's Redis keys (`{<keyPrefix>:tenant:<id>}`), tool pins and upstream tokens apart from other tenants' gateways sharing the same Redis or disk; with `listen.oidc`, `tenant.claim` (and `value`) refuses tokens the same identity provider issued for another tenant, with an `auth:tenant_mismatch` audit event. Without `tenant`, nothing changes.

## 1.51.0

### Minor Changes

- [#386](https://github.com/GuardBee/guardbee-mcp/pull/386) [`b87dd31`](https://github.com/GuardBee/guardbee-mcp/commit/b87dd31a798b6c1b926b163e5785056b0580ed80) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - With `policy.source: dashboard`, the gateway sends its name (`audit.dashboard.source`, the host name by default) as `x-guardbee-gateway-id`, so the dashboard's staged rollout gives a new policy version to the same share of gateways every time, and a rollback reaches every gateway on its next refresh.

## 1.50.0

### Minor Changes

- [#384](https://github.com/GuardBee/guardbee-mcp/pull/384) [`b788560`](https://github.com/GuardBee/guardbee-mcp/commit/b7885607302de9a84d49f226894b3727443d3f0c) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Audit log rotation and retention for the file sink: `audit.rotation: { maxBytes, daily, retainDays }` starts a new file at a size or a new UTC day and deletes rotated files after `retainDays`, never the live file. The hash chain runs across files: `guardbee-proxy verify-audit audit.*.jsonl audit.jsonl` checks them together and names the file and line of a break; `--continued` accepts a chain whose earlier files were deleted and prints where it starts. On start the gateway now reads only the end of the log instead of the whole file.

## 1.49.0

### Minor Changes

- [#382](https://github.com/GuardBee/guardbee-mcp/pull/382) [`6239947`](https://github.com/GuardBee/guardbee-mcp/commit/6239947153da05c909bd20bd19d32b88240716e6) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - New `audit.sink: stdout` (HTTP mode): each audit event is one bare JSON line on standard output, so Cloud Logging, Kubernetes log pipelines and other collectors store it as a structured entry; `console` keeps its `[guardbee-proxy]` prefix on stderr. A `file` sink pointed at `/dev/stdout` (which hung the gateway at start, reading its own output) is now refused with a pointer to `stdout`.

## 1.48.1

### Patch Changes

- [#379](https://github.com/GuardBee/guardbee-mcp/pull/379) [`d22a325`](https://github.com/GuardBee/guardbee-mcp/commit/d22a3252af0dd429ab8d23246a183e813ebd2d2d) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - The gateway now stops at start, with what to do, when it cannot save tool pins (`~/.guardbee/pins.json`), for example in a container with a read-only root filesystem and no volume for the home directory. Before, it started and every `tools/list` failed with `ENOENT`.

## 1.48.0

### Minor Changes

- [#377](https://github.com/GuardBee/guardbee-mcp/pull/377) [`2eb97e1`](https://github.com/GuardBee/guardbee-mcp/commit/2eb97e157641595a17fb56febb55f96e3f73b183) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Signed reports can now map the gateway's evidence to the GDPR and Türkiye's KVKK (Law No. 6698): `guardbee-proxy report --framework gdpr | kvkk`. GDPR cites Articles 5, 25, 28, 32 and 33; KVKK cites Articles 4(2)(ç) and 12 and the KVKK Board's Personal Data Security Guide. The mapping version is now `2026-12`.

### Patch Changes

- Updated dependencies [[`2eb97e1`](https://github.com/GuardBee/guardbee-mcp/commit/2eb97e157641595a17fb56febb55f96e3f73b183)]:
  - @guardbee/guard-core@1.12.0

## 1.47.0

### Minor Changes

- [#373](https://github.com/GuardBee/guardbee-mcp/pull/373) [`98b99f4`](https://github.com/GuardBee/guardbee-mcp/commit/98b99f4a187cb87adf8739057561f9dbfb5d3706) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Audit events can now go to Google Security Operations (Chronicle): `audit.exporters` takes `type: google-secops` with the instance's `customerId`, a `logType`, and a `region` or `url`. The token comes from a service account key file (`credentialsFile`) or the metadata server on Cloud Run, GKE and Compute Engine; a `401` refreshes it and resends the batch.

- [#375](https://github.com/GuardBee/guardbee-mcp/pull/375) [`9be264b`](https://github.com/GuardBee/guardbee-mcp/commit/9be264b001ccd9b5e0ab0e48d185b75059f34598) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Audit events can now go to Microsoft Sentinel: `audit.exporters` takes `type: sentinel` with a data collection endpoint, the DCR's immutable ID and its `Custom-…` stream. Rows carry `TimeGenerated`, the fields analysts filter on as columns and the whole event as `Event`. The token comes from an Entra ID app registration (`tenantId`, `clientId`, `clientSecretEnv`) or the managed identity; a `401` refreshes it and resends the batch.

## 1.46.0

### Minor Changes

- [#355](https://github.com/GuardBee/guardbee-mcp/pull/355) [`b8b2d44`](https://github.com/GuardBee/guardbee-mcp/commit/b8b2d441422084d64f9f1af2077112fafdfd155e) Thanks [@ayanburak](https://github.com/ayanburak)! - Audit events can carry optional fields that let a later policy simulation decide a logged call again. They are off by default, and the log keeps its format byte for byte until you turn them on with `audit.simulationFields: true`. Turn the setting on before you collect a log you want to simulate: a log written without it has none of these fields, so most of its decisions cannot be replayed exactly.
  
  The fields are `policyHash` and `policyVersion`, `callId`, `processId` and `seq` to tell gateway processes and their events apart, `stage` and `action` for the check that wrote an event and what it did, `pin` on a pin stage event, and the caller's `groups` and matched `topics` as keyed hashes, never in clear, with `saltId` naming the salt. `pin` records the kind of definition change and, when a `guardbee lock` baseline under `enforce` set the action, that action, so a replay can tell a block the lock imposed from one `definitionDrift.onChange` chose. `guardbee-hook` writes `policyHash`, `saltId`, `stage`, `action` and the hashed `topics`, and before a call the taint its decision saw and, on a `tool_call` event, the rule that matched. It writes no `callId`, `processId` or `seq`, since each hook event runs in its own process, and no `policyVersion`, `pin` or `groups`. They cost about 350 bytes per audit line, 788 bytes with them and 436 without, and about 6 µs per call.
  
  The salt is `GUARDBEE_AUDIT_GROUP_SALT`, or a random one the gateway creates in its state directory, `$XDG_STATE_HOME/guardbee/audit-salts/` or `~/.local/state/guardbee/audit-salts/`, in a file named by the SHA-256 of the audit file's absolute path. It is never kept next to the log, where a shipper's glob such as `audit.jsonl*` would send it along. The variable only supplies the salt: it does not turn the fields on. The salt file is trusted only as a regular file owned by the gateway's user with mode 0600, in directories of mode 0700 that no one else can write; otherwise groups and topics are not logged. The directories are hidden from upstreams under `sandbox.runtime` bwrap or sandbox-exec, and with the fields on the gateway creates them before it starts such an upstream, so they are hidden on the first run too. With the fields or the audit log off, no salt file or directory is created. A relative `XDG_STATE_HOME` is now ignored, as the XDG specification asks, for the salt and for the hook state alike.
  
  `policyHash` covers every setting that decides a call, the policy fields and the judge's and classifier's thresholds, listed in `DECISION_SETTINGS`; it is computed after the defaults are filled in, so a config built in code and one read from YAML give the same hash when they decide the same. The salt id and the group and topic hashes are computed once per salt, identity and call instead of once per event. The hash chain is now checked one line at a time. It breaks at the same lines as before, a line that is JSON but not an object is reported as not an audit event, and the chain covers the new fields. Older logs are read as before. `hashGroup`, `hashGroups`, `groupSaltFor`, `policyHash` and `GROUP_SALT_ENV` are exported.

## 1.45.0

### Minor Changes

- [#349](https://github.com/GuardBee/guardbee-mcp/pull/349) [`aa12c78`](https://github.com/GuardBee/guardbee-mcp/commit/aa12c783489010ab054478768d870857fca35d59) Thanks [@ayanburak](https://github.com/ayanburak)! - A new `lock` section holds the upstreams to `guardbee-lock.json`, the lock `guardbee lock` writes and a team reviews: `lock.file`, relative to the config file, and `lock.mode: enforce | warn | off`. `upstreams.<name>.lockEntry` picks an entry when the name alone is not enough; an upstream whose name matches several entries stops the start.
  
  At start a locked package runs at the locked version, and its integrity and provenance identity are held to the lock even with `provenance.mode: off`. While it runs, the locked tool and prompt definitions are the baseline instead of trust on first use. Under `enforce` an upstream that is not in the lock does not start, nor one whose configuration digest differs from its entry: the command, arguments, env names and the value of every env variable, secrets redacted, header names and URL as the config file writes them, before `${VAR}` is resolved, so an http URL or a local command is held to the lock as well. Nor does one whose gateway settings, `sandbox`, `network`, `auth`, `protocol`, `transport` and `provenance`, differ from the entry's `gatewayDigest`, `lock:gateway-config-changed`, so a pull request cannot loosen them unseen; an entry without a `gatewayDigest` leaves them unchecked. Nor does one whose configuration hides a value from the digest that could change what runs, such as a redacted value in `sh -c` code, an `envFile` or `docker run --env-file`, or a package launch the lock cannot pin, `lock:live-refused`. Under `enforce` a locked npm or PyPI package starts with its registry fixed to the one the gateway checked and no user or global npm config file, `pip.conf` or `uv.toml`; the working directory is not changed. An entry that was not listed when it was locked does not start either, `lock:not-listed`, since the lock holds none of its tools; under `warn` it keeps trust on first use with a warning. Another signing workflow or issuer is `lock:signer-changed`, and a check that could not run is `lock:unchecked`. Under `enforce` a changed or new tool is refused without asking, even with `definitionDrift.onChange: approve`, and a changed or new prompt is hidden, as is a tool or prompt the upstream lists twice, `lock:duplicate-name`. Under `warn` the same differences are logged and the usual approval writes a local override to `pins.json`; the lock is never written. A lock file that is missing or does not parse stops the gateway in `enforce` and `warn`. Audit events carry `ruleId: lock:<rule>`. The lock needs `interceptors.definitionDrift` enabled. Without a `lock` section nothing changes.
  
  The proxy commands know the lock. `guardbee-proxy pins list` shows a locked upstream's tools marked `from lock`, with any local override from `pins.json` under `warn`. `guardbee-proxy validate` fails when `lock.file` cannot be read or an upstream matches several lock entries, and lists the upstreams that are not in the lock. `guardbee-proxy aibom` takes a locked upstream's tools, version, integrity and provenance from the lock.
  
  The provenance cache keeps the identity fields of a check, `repositoryId`, `ownerId`, `signer` and `issuer`, next to the integrity and source repository, so an offline start can hold a package to the identity in the lock. An entry written before the cache kept them is not held to the lock offline: the upstream is `lock:unchecked`, which blocks under `enforce`, and the message says to start once online. Online every start checks again and rewrites the entry with the identity. The Sigstore verifier, the launch pinning and the definition change message now come from `@guardbee/guard-core`; the proxy's behaviour and messages do not change otherwise.

### Patch Changes

- [#353](https://github.com/GuardBee/guardbee-mcp/pull/353) [`84ed5c7`](https://github.com/GuardBee/guardbee-mcp/commit/84ed5c72179c38ad3fa980fe61f53b7beda40160) Thanks [@ayanburak](https://github.com/ayanburak)! - The checks a tool call goes through before it reaches its server now live in one side-effect-free decision core, `gateway/decide.ts`, which the gateway drives. It writes no log, asks nobody and calls no model: the classifier score, the judge verdict, the anomaly and quota counters, approvals and the session's taint come in as readings, and the decision says what happens, at which stage, under which rule, why and how the result is masked. The classifier and judge calls are split from their verdict logic. Behavior does not change: the gateway's audit events, approvals and blocks are the same as before, and characterization tests recorded before the refactor lock them.
- Updated dependencies [[`e8e6b75`](https://github.com/GuardBee/guardbee-mcp/commit/e8e6b75e63efb216ae39447ee8f4e91b62fc3e8e)]:
  - @guardbee/guard-core@1.11.0

## 1.44.0

### Minor Changes

- [#347](https://github.com/GuardBee/guardbee-mcp/pull/347) [`105bc3e`](https://github.com/GuardBee/guardbee-mcp/commit/105bc3e43f85ae22228af093809ccc224f926201) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Content safety for MCP tool results. Add `results` to `contentSafety.apply` and the safety model judges each tool result. An unsafe result is replaced by `Tool result blocked: …`; a result in a `warn` category gets a warning line in front. The check is off by default, since it adds one model call per tool call. CEF exports now carry the safety verdict in `flexString2`.

## 1.43.0

### Minor Changes

- [#345](https://github.com/GuardBee/guardbee-mcp/pull/345) [`68ea202`](https://github.com/GuardBee/guardbee-mcp/commit/68ea2025cf29e42081b9724e91c1f3f85233719d) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Content safety for the LLM gateway ([#232](https://github.com/GuardBee/guardbee-mcp/issues/232)). A new optional `contentSafety` config has a safety model you run judge prompts and answers for hate, harassment, sexual content, violence, self-harm, crime and weapons instructions. Llama Guard 3/4 works through its own answer format; any instruction model works with `format: json`. A prompt in a `block` category is refused with `403 guardbee_unsafe_content` before the provider is called. A streamed answer is checked one window at a time before the client sees it; from the first unsafe window on, the client gets a notice and none of the rest. Each category has its own action (`block`, `warn` or `off`), and a failed check goes open or closed. Audit events carry `ruleId: safety:<category>` and a `safety` field, never the text. In guard-core, `Judge.classifySafety()` and `SAFETY_CATEGORIES` are new.

### Patch Changes

- Updated dependencies [[`68ea202`](https://github.com/GuardBee/guardbee-mcp/commit/68ea2025cf29e42081b9724e91c1f3f85233719d)]:
  - @guardbee/guard-core@1.10.0

## 1.42.2

### Patch Changes

- [#343](https://github.com/GuardBee/guardbee-mcp/pull/343) [`334774b`](https://github.com/GuardBee/guardbee-mcp/commit/334774b85ef0b2c01845b8c70cb2a8cafc5c868e) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - PII masking now also masks a random-looking value assigned to a secret-sounding name — `AWS_SECRET_ACCESS_KEY=…`, `"webhookSecret": "…"`, `API_SECRET: …` — the keys in no provider format that the regexes never saw. Before, the proxy passed an AWS secret access key in a `.env` file it read through to the model, while the secret scanner reported it. The check is the secret scanner's entropy rule, now in guard-core (`findHighEntropy`, `looksRandom`, `shannonEntropy`), as the detector `assigned_secret` (on by default, in the `ALL` and `SECRETS` presets). Provider formats such as JWTs keep their own label, and base64/hex that decodes to text keeps its encoding. pii-bench: same F1 and false-alarm rate.
- Updated dependencies [[`334774b`](https://github.com/GuardBee/guardbee-mcp/commit/334774b85ef0b2c01845b8c70cb2a8cafc5c868e)]:
  - @guardbee/guard-core@1.9.0

## 1.42.1

### Patch Changes

- [#339](https://github.com/GuardBee/guardbee-mcp/pull/339) [`471bc4a`](https://github.com/GuardBee/guardbee-mcp/commit/471bc4a4635f9207515f04e749f501300e4643c9) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `npx -y @guardbee/mcp-security-proxy` works again. Since `guardbee-hook` was added in 1.18.0 the package had two bins and npx stopped with "could not determine executable to run", which broke the README quick start, `npx … init`, and the client configs `guardbee-proxy init` writes. The package now has a `mcp-security-proxy` bin (the same as `guardbee-proxy`) that npx runs by default.
- Updated dependencies [[`58117dd`](https://github.com/GuardBee/guardbee-mcp/commit/58117dd489290abced83fc31edeafd2ebeba4afa), [`58117dd`](https://github.com/GuardBee/guardbee-mcp/commit/58117dd489290abced83fc31edeafd2ebeba4afa)]:
  - @guardbee/mcp-document-scanner@0.4.2
  - @guardbee/guard-core@1.8.0

## 1.42.0

### Minor Changes

- [#328](https://github.com/GuardBee/guardbee-mcp/pull/328) [`a228db6`](https://github.com/GuardBee/guardbee-mcp/commit/a228db6e9e723f5fb88d4c70a41110ba5d43846c) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Legacy SSE upstreams: `upstreams.<name>.transport: sse` puts a server that only serves the older HTTP+SSE transport behind the gateway, with the same policy, headers, `auth` and `network` egress rules as a Streamable HTTP upstream. `guardbee-proxy init` now moves SSE servers (`type: "sse"`, or a URL ending in `/sse`) behind the proxy instead of leaving them outside it.

### Patch Changes

- Updated dependencies [[`2c3904d`](https://github.com/GuardBee/guardbee-mcp/commit/2c3904de62c20e536a07663c891500bec7ab4dd0)]:
  - @guardbee/guard-core@1.7.0

## 1.41.0

### Minor Changes

- [#315](https://github.com/GuardBee/guardbee-mcp/pull/315) [`8ae54fc`](https://github.com/GuardBee/guardbee-mcp/commit/8ae54fc721676a1e94fffb2028251d06ddec9bb6) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - security-proxy ([#309](https://github.com/GuardBee/guardbee-mcp/issues/309), bypass and resilience):
  - Approvals over MCP 2026-07-28 are single-use: a signed `requestState` and its answer sent again no longer run the approved call a second time. Each state carries a nonce and is accepted once, in the process and across replicas through the shared `state` counters.
  - `guardbee-proxy init` records what it leaves outside the proxy (SSE, disabled, below `--min-grade`) in the audit log; `guardbee-proxy report` lists the latest run's servers under "MCP servers outside the proxy".
  - With `audit.includePayloads: true`, credentials in logged arguments and results are masked (personal data is kept as before).
  - Upstream error messages are masked like results before they reach the agent or a trace span.
  - The client config backup `init` writes is mode 0600.
  - A SIEM or dashboard queue that overflows during an outage warns once, and reports how many events were dropped when the destination is back.
  - README: Bypass and Resilience section.
  
  mcp-config-auditor: new `proxy_bypass` finding (high, MCP09:2025) for a server that runs next to the GuardBee gateway in the same client config instead of behind it.

## 1.40.0

### Minor Changes

- [#313](https://github.com/GuardBee/guardbee-mcp/pull/313) [`d07c5b7`](https://github.com/GuardBee/guardbee-mcp/commit/d07c5b779ff47e923a392f9adbe4ac2135c98b87) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - security-proxy: `profile: strict` in `guardbee-proxy.yaml` hardens the availability-first defaults: provenance is required, and Redis (`state`), the classifier and the judge refuse calls when they cannot answer (`onError` closed). Values written in the file still win. The README documents the default security profile (what rules-only, classifier and judge catch, every security-critical default and how to harden it, durable audit storage) and links a new capability matrix; `init`'s handling of Streamable HTTP servers is described consistently.
  
  unbounded-consumption-auditor: Unbounded Consumption is referenced as OWASP LLM10:2025, the official id, instead of "LLM Top 10 2026 [#6](https://github.com/GuardBee/guardbee-mcp/issues/6)".

## 1.39.0

### Minor Changes

- [#298](https://github.com/GuardBee/guardbee-mcp/pull/298) [`21d5acd`](https://github.com/GuardBee/guardbee-mcp/commit/21d5acdf9a3088cca9dbe87348f14139d0d99c27) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - LLM gateway: OpenAI-compatible `file_id` PDFs are downloaded from the routed provider Files API when `llm.documents.pdf` is on; Responses `input_audio` is transcribed like Chat Completions when `llm.documents.audio` is set. Realtime WebSocket audio stays out of scope.

## 1.38.0

### Minor Changes

- [#296](https://github.com/GuardBee/guardbee-mcp/pull/296) [`a94c0b3`](https://github.com/GuardBee/guardbee-mcp/commit/a94c0b3ec8e83542137b69fc8cc0c4a139ea2159) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - LLM gateway `llm.documents` now fetches http(s) PDF and image URLs under the same size/time caps (private, loopback and cloud-metadata addresses refused) before reading them like inline data. With `ner:` configured, person names inside extracted PDF, OCR and transcript text are included in the name scan. Provider `file_id` values stay unmaskable.

### Patch Changes

- Updated dependencies [[`a94c0b3`](https://github.com/GuardBee/guardbee-mcp/commit/a94c0b3ec8e83542137b69fc8cc0c4a139ea2159)]:
  - @guardbee/guard-core@1.6.0

## 1.37.1

### Patch Changes

- [#281](https://github.com/GuardBee/guardbee-mcp/pull/281) [`3ae9d75`](https://github.com/GuardBee/guardbee-mcp/commit/3ae9d750fd8db6b55e74f5f8f22653daea5954a2) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - The in-session tool pin now hashes tool definitions with guard-core's `hashToolDefinition`, the same hash the persistent pin store and rug-pull-detector baselines use. A server that changes only a tool's `outputSchema` during a session is now reported (and blocked in `block` mode) like any other definition change.

## 1.37.0

### Minor Changes

- [#273](https://github.com/GuardBee/guardbee-mcp/pull/273) [`296c988`](https://github.com/GuardBee/guardbee-mcp/commit/296c988ae110929b40fb81f5606fbe93fd32be8b) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - A2A gateway: an `a2a:` section serves Agent2Agent agents at `<path>/<name>`. Callers must authenticate (API key or OIDC, with `allowGroups` per agent). Injection in messages and in returned tasks and artifacts is blocked or warned, including streamed responses event by event. Personal data is masked. Push-notification webhooks to private or metadata addresses are refused. Agent cards are rewritten to point at the gateway, and every call is audited. Covers A2A 1.0 and 0.3 JSON-RPC.

- [#269](https://github.com/GuardBee/guardbee-mcp/pull/269) [`8de1cd1`](https://github.com/GuardBee/guardbee-mcp/commit/8de1cd1497915a4686a41ff4b841e9cd37a25f14) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - More ways to run the gateway:
  
  - `guardbee-hook install --codex | --gemini-cli | --windsurf` puts the GuardBee policy, taint and secret checks on those agents' own tools:
    - Codex PreToolUse/PostToolUse;
    - Gemini CLI BeforeTool/AfterTool, with the hook switches turned on;
    - Windsurf Cascade pre_*/post_* hooks, which block with exit code 2.
  - A multi-arch container image, `ghcr.io/guardbee/mcp-security-proxy`, is published after each release with an SBOM, SLSA provenance and a cosign signature. Its base image is pinned by digest.
  - A Helm chart in `charts/guardbee-gateway` runs the gateway non-root with a read-only root filesystem, with a config ConfigMap, a secret for `${VAR}`s, `/healthz` probes, and an optional HPA, PDB and Ingress.
  - INSTALL.md lists every channel.

- [#277](https://github.com/GuardBee/guardbee-mcp/pull/277) [`2b600e1`](https://github.com/GuardBee/guardbee-mcp/commit/2b600e19a04dd645100937dd713685b01bd8ecba) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Optional local prompt-injection classifier for Turkish and English. `@guardbee/injection-model` is a fine-tuned multilingual-e5-small, shipped as int8 ONNX and pinned by SHA-256; it runs offline on CPU, in-process or as a sidecar. guard-core adds the `InjectionClassifier` interface and `combineWithClassifier`, so the rules stay authoritative. The proxy gets a `classifier:` section (tool arguments, results, resources, LLM gateway prompts; warnAt/blockAt, timeoutMs, onError), and audit events carry `classifier: { model, score, latencyMs }`. The prompt-injection scanner gets `--classifier`, with the score in SARIF. On injection-bench's held-out split, rules + classifier score F1 93.7 in Turkish and 91.6 in English (rules alone: 28.6 / 20.4), at about 8 ms per text.

- [#266](https://github.com/GuardBee/guardbee-mcp/pull/266) [`ca17dea`](https://github.com/GuardBee/guardbee-mcp/commit/ca17dea9e1167efcbe36ac0c8b73b3fe3ca941ae) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Optional LLM judge (any OpenAI-compatible endpoint, local by default: Ollama, llama.cpp, vLLM).
  
  - guard-core: `Judge` with `classifyInjection` and `checkAlignment`. It returns schema-checked JSON at temperature 0, with a latency budget and a cache, and reports the model and version. It is off unless configured, and a non-local endpoint needs `allowRemote` and https. Alignment behaviors must quote handler code that really exists, and behaviors the description states are dropped. `judgeFromEnv` reads `GUARDBEE_JUDGE_URL` / `GUARDBEE_JUDGE_MODEL`.
  - tool-poisoning-scanner: `--judge` checks each tool's handler against its description (`judge_description_behavior_mismatch`), with the model in findings and SARIF.
  - prompt-injection-scanner: `--judge` finds paraphrased or translated injections (`judge_semantic_injection`).
  - security-proxy: a `judge` config block. A borderline (warn) injection finding on tool arguments or results is raised to a block when the judge is confident it is malicious; with `mayClear` a confident "benign" clears it. `budgetMs` and `onError` (open/closed) apply. `scope: results` also judges every tool result the rules let through. Audit events carry `judge` (model, version, verdict, confidence, latency, outcome); CEF puts the model in `flexString1`.
  - Benchmark in bench/judge: rules alone vs. judge (qwen2.5:3b, qwen2.5:7b) on 50 English and Turkish injection samples and 16 tool alignment cases.

- [#264](https://github.com/GuardBee/guardbee-mcp/pull/264) [`fb81d57`](https://github.com/GuardBee/guardbee-mcp/commit/fb81d57371b9e06a3ff6c05a8877717276e51a89) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - GuardBee MCP Index: A–F trust grades for the servers in the official MCP Registry, rebuilt weekly from their published packages (static scan with the GuardBee scanners, OSV vulnerabilities and malware, Sigstore build provenance, maintenance; rubric in packages/mcp-index/RUBRIC.md).
  
  - guard-core: `loadMcpIndex` (downloads the whole index, cached for a day, so lookups send no names), `lookupMcpGrade` (by what a command launches: npm, PyPI, image), `gradeBelow`, `isMcpGrade`, index types.
  - mcp-config-auditor: `--grades` on `scan <file>` and `discover` shows each server's grade; `--min-grade=<A-F>` reports servers below it (`mcp_index_grade_below_minimum`, MCP04); `--index-url`, `--offline`.
  - security-proxy: `guardbee-proxy init --grades` shows the grades; `--min-grade <A-F>` leaves servers below it out of both the gateway and the client config (they stay in the backup).

- [#267](https://github.com/GuardBee/guardbee-mcp/pull/267) [`04efcf5`](https://github.com/GuardBee/guardbee-mcp/commit/04efcf501876fdf437aa04f924dc1e288fa265cb) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Upstream identity: each caller acts as themselves at HTTP upstreams, and their own token is never forwarded.
  
  - `upstreams.<name>.auth.mode: token-exchange` exchanges the caller's OIDC access token (RFC 8693) for one with the upstream as audience. Tested against Keycloak.
  - `oauth-per-user` lets each user connect their own account at a third-party OAuth server through a consent page the gateway serves (PKCE S256, signed single-use links, CSRF token, exact redirect URI, RFC 9207 `iss`, no framing). Tokens are stored encrypted (AES-256-GCM) and refreshed.
  - Scope minimization: a call asks for `scopes` plus the called tool's `toolScopes`, and steps up on `insufficient_scope`. Elevations and consents are audit events (`auth:step-up`, `auth:consent`).
  - Tool responses record `upstreamIdentity` next to `user`.
  - New top-level `upstreamAuth` (`publicUrl`, `encryptionKeyEnv`, `tokenFile`).

### Patch Changes

- Updated dependencies [[`2b600e1`](https://github.com/GuardBee/guardbee-mcp/commit/2b600e19a04dd645100937dd713685b01bd8ecba), [`ca17dea`](https://github.com/GuardBee/guardbee-mcp/commit/ca17dea9e1167efcbe36ac0c8b73b3fe3ca941ae), [`fb81d57`](https://github.com/GuardBee/guardbee-mcp/commit/fb81d57371b9e06a3ff6c05a8877717276e51a89)]:
  - @guardbee/guard-core@1.5.0

## 1.36.0

### Minor Changes

- [#260](https://github.com/GuardBee/guardbee-mcp/pull/260) [`292bf77`](https://github.com/GuardBee/guardbee-mcp/commit/292bf77de4d02e7c47dfd6c2189f882013ab49a7) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Sandboxed stdio upstreams can reach a host allowlist: `sandbox.network: allowlist` with `allowHosts` (and `blockPrivate`, default true). The gateway runs an egress proxy per upstream (CONNECT and plain HTTP) that connects only to those hosts, checks the resolved address on the connection (metadata, link-local and private refused, DNS rebinding included) and audits every refusal. The sandbox can reach that proxy and nothing else: Seatbelt allows only its localhost port, bwrap gets its own network namespace with a forwarder to the proxy's unix socket, docker / podman put the server on an `--internal` network with a forwarder sidecar (removed on exit). `HTTP_PROXY` / `HTTPS_PROXY`, `NODE_USE_ENV_PROXY` and `npm_config_*proxy` are set in the sandbox and cannot be overridden by the upstream's env.

## 1.35.0

### Minor Changes

- [#258](https://github.com/GuardBee/guardbee-mcp/pull/258) [`d3e8a52`](https://github.com/GuardBee/guardbee-mcp/commit/d3e8a520fb3b98141a397f8cac2d655c92606fc3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - LLM gateway: transcribe audio in requests ([#239](https://github.com/GuardBee/guardbee-mcp/issues/239)).
  
  With `llm.documents.audio: { url, model, language?, apiKeyEnv? }`, Chat Completions `input_audio` parts (`wav`, `mp3`) are transcribed by your own OpenAI-compatible speech-to-text service (whisper.cpp server, faster-whisper-server, vLLM). The transcript goes through every prompt check, just like PDFs and images.
  
  - Clean audio is forwarded unchanged.
  - Audio in which personal data the proxy would mask is spoken is refused with `403` (`pii:document`).
  - Audio that cannot be transcribed is `415 guardbee_unmaskable_content` while masking applies. This covers another format, wrong data, the service down or erroring, and the time limit.
  - The audit log records the audio's size and hash, never the bytes or the transcript.
  - Off by default: without `audio`, `input_audio` stays `415` as before.

## 1.34.0

### Minor Changes

- [#253](https://github.com/GuardBee/guardbee-mcp/pull/253) [`26f3130`](https://github.com/GuardBee/guardbee-mcp/commit/26f3130b65e42e4bef3ccde5f874d8b858bee1c6) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - LLM gateway: read images in requests with OCR ([#239](https://github.com/GuardBee/guardbee-mcp/issues/239)).
  
  With `llm.documents.images: true`, inline images are read with Tesseract OCR (`tesseract.js`, installed next to the proxy) and their text goes through every prompt check, just like PDFs: injection, credentials, topic rules, sensitive routing and PII. This covers OpenAI `image_url` parts, Responses `input_image` parts and Anthropic base64 `image` blocks.
  
  - A clean image is forwarded unchanged.
  - An image holding personal data the proxy would mask is refused with `403` (`pii:document`).
  - An image that cannot be read (OCR not installed, not an image, size, timeout) is `415 guardbee_unmaskable_content` while masking applies.
  - New options: `llm.documents.languages` (default `[tur, eng]`) and `llm.documents.langPath` for offline language data.
  - Images given by URL are not fetched and pass as before. Off by default: without `images: true`, images are forwarded unchecked as before.

## 1.33.0

### Minor Changes

- [#251](https://github.com/GuardBee/guardbee-mcp/pull/251) [`9381839`](https://github.com/GuardBee/guardbee-mcp/commit/93818390e88597ea4c12e11575390e4d23dde1ac) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - LLM gateway: read PDFs in requests instead of refusing them ([#239](https://github.com/GuardBee/guardbee-mcp/issues/239)).
  
  With `llm.documents.pdf: true`, inline PDFs are read with `@guardbee/mcp-document-scanner` and their text goes through every prompt check: injection, credentials, topic rules, sensitive routing and PII. This covers OpenAI `file` parts, Responses `input_file` parts and Anthropic base64 `document` blocks.
  
  - A clean PDF is forwarded unchanged.
  - A PDF holding personal data the proxy would mask is refused with `403` (`pii:document`), unless the route has masking off or `llm.sensitive` keeps it in-house.
  - A PDF that cannot be read in full (size, pages, encryption, timeout, scanned pages with OCR off) stays `415 guardbee_unmaskable_content`.
  - The audit log records each PDF's name, size, hash, pages and the checks that ran (`documents`), never its bytes.
  - Off by default: without `llm.documents`, PDFs are refused with `415` as before.

## 1.32.1

### Patch Changes

- Updated dependencies [[`29bac2f`](https://github.com/GuardBee/guardbee-mcp/commit/29bac2f679cf97fd48d3d09eef80f328d77f5655)]:
  - @guardbee/mcp-document-scanner@0.4.0
  - @guardbee/mcp-telemetry@0.3.1

## 1.32.0

### Minor Changes

- [#243](https://github.com/GuardBee/guardbee-mcp/pull/243) [`d7233af`](https://github.com/GuardBee/guardbee-mcp/commit/d7233af6e4ac04288c6138a50034d3b07465b965) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Speak MCP 2026-07-28 next to 2025-11-25, on the MCP TypeScript SDK v2. Agents and upstreams can be on either revision and are mixed freely. Upstreams negotiate by default (`server/discover`, falling back to `initialize`); pin one with `upstreams.<name>.protocol` (`auto`, `2025-11-25`, `2026-07-28`). Over HTTP, 2026-07-28 requests are served without a session: taint, PII tokens, pins and anomaly counters are kept per user and optional `X-GuardBee-Context` header (`listen.contextIdleSeconds`), and discovery and `subscriptions/listen` requests are routed by their `Mcp-Method` header without taking a context. Approvals for 2026-07-28 clients use `input_required` with a signed `requestState` bound to the user, tool and arguments (`listen.stateKeyEnv` for replicas); approvals after a server answered and sampling go to the dashboard channel or are refused. Upstream lists are always fetched fresh, so a server's cache hint cannot hide a changed definition. `guardbee-proxy init` points SSE entries at `/mcp`.

## 1.31.0

### Minor Changes

- [#221](https://github.com/GuardBee/guardbee-mcp/pull/221) [`f223d34`](https://github.com/GuardBee/guardbee-mcp/commit/f223d34a00dc142167b21bfe2d34ec28c3d8ef2a) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - AIBOM and compliance mappings. `guardbee-proxy aibom` writes a CycloneDX 1.6 AI bill of materials of the gateway: MCP servers with package URLs, pinned versions, build-provenance status and sandbox settings; their pinned tools (definition SHA-256, hints); remote servers as services with endpoints; LLM routes as models. It validates against the official schema and holds no environment values, headers or keys. `guardbee-proxy report --framework eu-ai-act|iso42001|soc2|nist-ai-rmf` adds a signed section mapping the period's findings and the gateway's controls to the framework's requirements, each with its citation. guard-core exports the versioned tables (`COMPLIANCE_FRAMEWORKS`, `COMPLIANCE_MAPPING_VERSION`); they are evidence for an assessment, not a certification.

- [#219](https://github.com/GuardBee/guardbee-mcp/pull/219) [`69b9796`](https://github.com/GuardBee/guardbee-mcp/commit/69b9796faea2f324c65d59b49d2a924da064ba93) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Provenance for PyPI packages and container images. `uvx` / `uv tool run` upstreams are checked against PEP 740 attestations (every file of the release, signed by its Trusted Publisher's workflow) and pinned to `pkg==<version>`; `docker run` / `podman run` upstreams resolve the tag to a digest, verify the image's cosign keyless signature (expected signer: the image owner's GitHub account on ghcr.io, or `provenance.signers`) and run pinned to `image@sha256:…`. `guardbee-proxy provenance --format sarif` writes the findings for code scanning. guard-core adds `checkPypiProvenance`, `checkOciProvenance`, `parseImageReference` and `pypiAttestationToBundle`, and `parseLaunch` skips uvx options that take a value. mcp-config-auditor flags `docker run` servers started by tag (`unpinned_container_image`).

- [#220](https://github.com/GuardBee/guardbee-mcp/pull/220) [`a75f23b`](https://github.com/GuardBee/guardbee-mcp/commit/a75f23b12a1d205bafc82fd414840d0de0b12c66) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Shared counters for several replicas: `state.backend: redis` keeps quotas and LLM budgets (requests, tokens, cost) in Redis, so every replica behind a load balancer enforces one combined limit. Check and count run as one Lua script per call (no race between replicas), keys expire with their window, and Redis Cluster works (one hash tag). The proxy has its own small RESP client (redis:// and rediss://, AUTH, database), so nothing new is installed. `state.onError` decides what happens while Redis is down: `local` (default, count per process), `fail-open` or `fail-closed`; outages and recoveries are audit events (`state:unavailable`, `state:recovered`). The memory backend stays the default.

### Patch Changes

- Updated dependencies [[`f223d34`](https://github.com/GuardBee/guardbee-mcp/commit/f223d34a00dc142167b21bfe2d34ec28c3d8ef2a), [`69b9796`](https://github.com/GuardBee/guardbee-mcp/commit/69b9796faea2f324c65d59b49d2a924da064ba93), [`8c801c8`](https://github.com/GuardBee/guardbee-mcp/commit/8c801c8d64b42d4d0608668a4e8f6920f848246a)]:
  - @guardbee/guard-core@1.4.0

## 1.30.0

### Minor Changes

- [#218](https://github.com/GuardBee/guardbee-mcp/pull/218) [`d754b3e`](https://github.com/GuardBee/guardbee-mcp/commit/d754b3e41660eeadfdc3f817ac30e9e7333e466b) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Sandbox for stdio upstreams: `upstreams.<name>.sandbox` runs a server in docker, podman, bubblewrap (Linux) or sandbox-exec (macOS) with a read-only disk (writes only to `fs.readWrite` and a private home that holds its package cache), credential stores and `.env` files hidden, no host environment unless listed in `env`, optional `network: none`, and CPU / memory / pid limits in containers. A sandbox that cannot work on the host stops the gateway instead of falling back; `guardbee-proxy validate` reports why, and start failures are audit events (`ruleId: sandbox:*`). `guardbee-proxy init --sandbox [runtime]` sandboxes imported servers. Configs without `sandbox` are unchanged.

### Patch Changes

- [#216](https://github.com/GuardBee/guardbee-mcp/pull/216) [`08c7391`](https://github.com/GuardBee/guardbee-mcp/commit/08c73915cd47eec7c5c0168bae88b77332ac6b6a) Thanks [@dependabot](https://github.com/apps/dependabot)! - Align the optional OpenTelemetry peers on the 3.x line (`@opentelemetry/resources` ^3.0.0, alongside `@opentelemetry/exporter-trace-otlp-http` ^0.300.0), and resolve `@modelcontextprotocol/sdk` from the workspace catalog in db-gateway so the monorepo installs a single SDK copy.

## 1.29.0

### Minor Changes

- [#213](https://github.com/GuardBee/guardbee-mcp/pull/213) [`03ae1d2`](https://github.com/GuardBee/guardbee-mcp/commit/03ae1d212f0b8413c28fa5b994076aeaf0abd5b8) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Build provenance check before a stdio upstream starts. The proxy resolves the npm package `npx` / `pnpm dlx` / `bunx` would run, verifies its Sigstore-signed SLSA provenance (signature against the Sigstore trust root, exact tarball hash, signing workflow of the named repository, matching `repository` field) and runs the command pinned to the checked version. `provenance.mode: warn` (default) logs unverified packages (`ruleId: provenance:*`), `require` refuses them, also per upstream. Results are cached per version (`~/.guardbee/provenance.json`; a changed tarball under a known version counts as tampering), `provenance.offline` works from the cache, and `guardbee-proxy provenance` checks a config without starting anything. PyPI and container images are reported (unpinned images by digest) but not yet verified. The proxy now needs Node.js 22.9 or later (Sigstore libraries). guard-core exports the dependency-free part: `parseLaunch`, `resolveNpmVersion`, `checkNpmProvenance` (signature check passed in), `normalizeRepositoryUrl`.

### Patch Changes

- Updated dependencies [[`03ae1d2`](https://github.com/GuardBee/guardbee-mcp/commit/03ae1d212f0b8413c28fa5b994076aeaf0abd5b8)]:
  - @guardbee/guard-core@1.3.0

## 1.28.0

### Minor Changes

- [#211](https://github.com/GuardBee/guardbee-mcp/pull/211) [`ca38e72`](https://github.com/GuardBee/guardbee-mcp/commit/ca38e720987c386bb3088bb194b83ea23474ef0d) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Network egress control for HTTP upstreams (SSRF guard). Every connection the proxy makes to a Streamable HTTP upstream, including each redirect hop, is checked at connect time with the address pinned (no DNS rebinding window). Link-local (cloud metadata), unspecified and reserved addresses are always refused, in any encoding; `upstreams.<name>.network` adds `blockPrivate` (by default: a server configured on a public address may not reach private ones) and `mode: allowlist` with `allowHosts`. Refused connections are audit events (`ruleId: network:*`) with the destination. guard-core exports the shared guard: `classifyAddress`, `checkHost`, `checkAddress`, `guardedLookup`, `guardedFetch`.

### Patch Changes

- Updated dependencies [[`ca38e72`](https://github.com/GuardBee/guardbee-mcp/commit/ca38e720987c386bb3088bb194b83ea23474ef0d)]:
  - @guardbee/guard-core@1.2.0

## 1.27.0

### Minor Changes

- [#207](https://github.com/GuardBee/guardbee-mcp/pull/207) [`1aac3f9`](https://github.com/GuardBee/guardbee-mcp/commit/1aac3f92917ec078542a73a8a05b57033a6b13d9) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Persistent tool pins ([#201](https://github.com/GuardBee/guardbee-mcp/issues/201)): in gateway mode the proxy pins each server's tool definitions (SHA-256 of name, description, input/output schema, annotations) in `~/.guardbee/pins.json` and checks them on every start, so a tool rewritten between two runs is caught, not just one rewritten within a session. `interceptors.definitionDrift.onChange` decides what happens: `approve` (default) keeps showing the approved definition and asks the person before the first call, with the old and new description; `block` refuses; `warn` logs. New CLI: `guardbee-proxy pins list | approve | reset | import` (imports an mcp-rug-pull-detector baseline). guard-core exports the shared `hashToolDefinition`; rug-pull-detector now uses it, with the same hashes as before.

### Patch Changes

- Updated dependencies [[`1aac3f9`](https://github.com/GuardBee/guardbee-mcp/commit/1aac3f92917ec078542a73a8a05b57033a6b13d9)]:
  - @guardbee/guard-core@1.1.0

## 1.26.0

### Minor Changes

- [#189](https://github.com/GuardBee/guardbee-mcp/pull/189) [`d6b75fe`](https://github.com/GuardBee/guardbee-mcp/commit/d6b75fe26af9f074d87d92d063b6f355fdcc61d3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - - **Node 22 for the proxy, document-scanner and security-suite** (`engines.node: ">=22"`): ldapts 9 and unpdf, which they depend on, require it. Node 18 and 20 are past end of life; the other packages still run on Node 18.
  - **`require()` works for every ESM package**: each `exports` entry gains a `default` condition next to `import` (Node 20.19+ / 22.12+ can `require()` ESM), so `require("@guardbee/mcp-secret-scanner")` no longer fails with ERR_PACKAGE_PATH_NOT_EXPORTED.
  - **`guardbee-proxy --help` / `--version`** print usage and the version instead of failing with "No proxy target configured"; **`guardbee-gateway --help` / `--version`** no longer start the stdio server, and an unknown argument is an error.
  - The proxy's npm description starts with "MCP security gateway" again.

### Patch Changes

- Updated dependencies [[`d6b75fe`](https://github.com/GuardBee/guardbee-mcp/commit/d6b75fe26af9f074d87d92d063b6f355fdcc61d3)]:
  - @guardbee/mcp-document-scanner@0.3.0

## 1.25.3

### Patch Changes

- [#176](https://github.com/GuardBee/guardbee-mcp/pull/176) [`7224520`](https://github.com/GuardBee/guardbee-mcp/commit/7224520c3ee5c5cf14d6c0f4c20bf06b87f759eb) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - The repository now has an `examples/` folder (proxy policies for a minimal setup, KVKK, a coding agent and the LLM gateway; Claude Desktop, Claude Code, Cursor and VS Code configs; GitHub Actions and GitLab CI templates). The proxy tests check that every example policy parses.

- [#185](https://github.com/GuardBee/guardbee-mcp/pull/185) [`12487ab`](https://github.com/GuardBee/guardbee-mcp/commit/12487abec2f0a8bc00b04fee1f8b62e64329c98b) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `mcp-security-proxy` and `mcp-db-gateway` get an `exports` map (the package root, `./dist/*` for existing deep imports, `package.json`); db-gateway also exports `./adapters/*`, so the documented `import { createPrismaAdapter } from "@guardbee/mcp-db-gateway/adapters/prisma"` now resolves. The proxy moves to ldapts 9 (its older uuid had an advisory). The telemetry package description now says opt-in, the suite's starts with "MCP security suite", and document-scanner's homepage is its README.

- [#178](https://github.com/GuardBee/guardbee-mcp/pull/178) [`c89dc93`](https://github.com/GuardBee/guardbee-mcp/commit/c89dc93bd04e53bc8b72806f279531676b8defcc) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - MCP tools are registered with `server.registerTool(name, { description, inputSchema, annotations }, handler)` instead of the deprecated `server.tool(...)` (132 registrations, no change to tool names, descriptions or parameters). `@modelcontextprotocol/sdk` is now required at `^1.30.0` instead of `^1.0.0` / `>=1.0.0`, so an install cannot resolve an old SDK the code was never tested with. `@guardbee/mcp-telemetry`'s `instrumentServer` wraps `registerTool` as well as `tool`.

- [#175](https://github.com/GuardBee/guardbee-mcp/pull/175) [`341a283`](https://github.com/GuardBee/guardbee-mcp/commit/341a2839d56a312f1cb1998a523eb7ea985345db) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Smaller npm packages (55% less unpacked in total; the proxy 944 → 513 kB): source maps and compiled tests are no longer published (the sources they point at never were), and the translated READMEs stay on GitHub, linked from the English one. Package descriptions now start with what people search for ("MCP gateway and LLM firewall", "Secret scanner for code, git history and AI agent transcripts") and carry more search keywords.
- Updated dependencies [[`12487ab`](https://github.com/GuardBee/guardbee-mcp/commit/12487abec2f0a8bc00b04fee1f8b62e64329c98b), [`c89dc93`](https://github.com/GuardBee/guardbee-mcp/commit/c89dc93bd04e53bc8b72806f279531676b8defcc), [`341a283`](https://github.com/GuardBee/guardbee-mcp/commit/341a2839d56a312f1cb1998a523eb7ea985345db)]:
  - @guardbee/mcp-telemetry@0.3.0
  - @guardbee/mcp-document-scanner@0.2.1
  - @guardbee/guard-core@1.0.1

## 1.25.2

### Patch Changes

- [#170](https://github.com/GuardBee/guardbee-mcp/pull/170) [`c71f728`](https://github.com/GuardBee/guardbee-mcp/commit/c71f7284c88f36435d0b2f951d5f167781f89395) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Package hygiene: every package now ships its LICENSE and CHANGELOG.md, and has a homepage (its guardbee.ai page), a bugs link, `engines.node` and the `guardbee`, `mcp` and `security` keywords. READMEs gain npm badges and a feedback section pointing to GitHub Discussions; the owasp-scan README documents every mode, option, MCP tool and the OWASP coverage.
  
  **Telemetry is now opt-in.** Nothing is sent unless `GUARDBEE_TELEMETRY=1` (or `true`/`on`/`yes`) is set; `GUARDBEE_TELEMETRY=0` is no longer needed. When it is on, the one-time stderr notice says what is sent and to which endpoint.
- Updated dependencies [[`c71f728`](https://github.com/GuardBee/guardbee-mcp/commit/c71f7284c88f36435d0b2f951d5f167781f89395), [`c3b71f8`](https://github.com/GuardBee/guardbee-mcp/commit/c3b71f8e1305cbabe0fa733b13f6eb9a95d08513), [`9ae575f`](https://github.com/GuardBee/guardbee-mcp/commit/9ae575f89aa40b13463460504f12b70011c14947)]:
  - @guardbee/mcp-document-scanner@0.2.0
  - @guardbee/guard-core@1.0.0
  - @guardbee/mcp-telemetry@0.2.0

## 1.25.1

### Patch Changes

- [#167](https://github.com/GuardBee/guardbee-mcp/pull/167) [`9599fb6`](https://github.com/GuardBee/guardbee-mcp/commit/9599fb64249dc38baba3fd4b2d1d7fb82dfd6de3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - PII masking now sees through encodings and disguises ([#166](https://github.com/GuardBee/guardbee-mcp/issues/166)): base64, base64url and hex runs that decode to readable text are masked and encoded again in the same form; HTML entities, JS/JSON `\u` escapes and URL escapes, and Arabic-Indic, Devanagari and other scripts' digits are decoded before detection, with masking mapped back onto the original characters. TC Kimlik numbers written with separators after a TC label, phones grouped with dots and spelled-out e-mail addresses (`[at]`, `(at)`, `at … dot`) are found too. pii-bench's new bypass suite masks 80 of 80 cases (23 before) with no change to 16 encoded-looking clean strings.
- Updated dependencies [[`9599fb6`](https://github.com/GuardBee/guardbee-mcp/commit/9599fb64249dc38baba3fd4b2d1d7fb82dfd6de3)]:
  - @guardbee/guard-core@0.22.0
  - @guardbee/mcp-document-scanner@0.1.10

## 1.25.0

### Minor Changes

- [#164](https://github.com/GuardBee/guardbee-mcp/pull/164) [`00de2c8`](https://github.com/GuardBee/guardbee-mcp/commit/00de2c86bc8a53cfa175fee152b8b2011f930d5d) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Find person names (`ner:`) in model answers and in coding-agent hooks too.
  
  - LLM gateway: with `llm.maskResponses`, names in answers are masked, streamed or not.
    - In a stream, text is not cut next to a capitalised word, so a name reaches the model whole.
    - If the model fails on an answer, the rest of that answer is withheld and the failure is logged once (`pii:ner-failed`).
  - Hooks: `guardbee-hook` counts names in tool output toward the session's taint. If the model fails there, the output counts as personal data.
  - guard-core: a model span that lies wholly inside a KVKK Art. 6 term (`Huntington` in `Huntington geni`) is left to that category when it runs, instead of being masked as `[KİŞİ]`.

### Patch Changes

- Updated dependencies [[`00de2c8`](https://github.com/GuardBee/guardbee-mcp/commit/00de2c86bc8a53cfa175fee152b8b2011f930d5d)]:
  - @guardbee/guard-core@0.21.1

## 1.24.1

### Patch Changes

- Updated dependencies [[`c1a16b9`](https://github.com/GuardBee/guardbee-mcp/commit/c1a16b9c9f588c4d3735fb45a1339b33119a8de0)]:
  - @guardbee/guard-core@0.21.0
  - @guardbee/mcp-document-scanner@0.1.9

## 1.24.0

### Minor Changes

- [#160](https://github.com/GuardBee/guardbee-mcp/pull/160) [`e3355b2`](https://github.com/GuardBee/guardbee-mcp/commit/e3355b23654afcb2eb144da18e54fbfdb2817b16) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - KVKK Art. 6 special categories and the `KVKK_SENSITIVE` preset ([#126](https://github.com/GuardBee/guardbee-mcp/issues/126)).
  
  - guard-core: nine new detectors. `health`, `religion_belief`, `ethnic_origin`, `political_opinion`, `union_membership`, `criminal_record`, `sex_life`, `biometric` and `genetic` mask as `[SAĞLIK]`, `[DİN-İNANÇ]`, `[ETNİK-KÖKEN]`, `[SİYASİ-GÖRÜŞ]`, `[SENDİKA]`, `[SABIKA]`, `[CİNSEL-HAYAT]`, `[BİYOMETRİK]` and `[GENETİK]`.
  - How they work: a Turkish and English term list per category, plus a context rule. A term is masked only when the text is about a person: a name from the NER lookup, a personal identifier, or a word that points at someone. The mask grows over the phrase around the term.
  - They are opt-in. They are in no preset except the new `KVKK_SENSITIVE` (`KVKK` plus these), and can also be turned on by name. New exports: `SPECIAL_CATEGORIES` and `SPECIAL_CATEGORY_REPLACEMENT`.
  - security-proxy: `preset: KVKK_SENSITIVE` and the category names are accepted in config. Findings count as personal data in `piiHits`, taint and hooks.
  - document-scanner: the same categories count as personal data.
  - pii-bench has a new hand-written `tr-special-challenge` set. With the name model, per-category F1 there is 86–100, and its clean lines get no false alarms.

### Patch Changes

- Updated dependencies [[`e3355b2`](https://github.com/GuardBee/guardbee-mcp/commit/e3355b23654afcb2eb144da18e54fbfdb2817b16)]:
  - @guardbee/guard-core@0.20.0
  - @guardbee/mcp-document-scanner@0.1.8

## 1.23.0

### Minor Changes

- [#158](https://github.com/GuardBee/guardbee-mcp/pull/158) [`d8bdffe`](https://github.com/GuardBee/guardbee-mcp/commit/d8bdffedeb2e3401ebc8ce6fc5616a17508f24e7) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Mask Turkish person names with the optional NER model ([#126](https://github.com/GuardBee/guardbee-mcp/issues/126)).
  
  - New top-level `ner:` section in the gateway config: a `guardbee-ner serve` sidecar (`url`, `tokenEnv`, `timeoutMs`) or `@guardbee/ner` loaded in-process (`modelDir`). A sidecar on another host must use `https://`. This is deployment config: a dashboard policy cannot set it.
  - With `ner:` set, every string is run through the model once before masking, and names are masked as `[KİŞİ]` (or tokenized as `<pii:person_name:…>`) in the same pass as the regex detectors. This covers tool results, `structuredContent`, resources, prompt templates, sampling answers and LLM gateway requests, including embeddings and `llm.sensitive` routing. `person_name` counts as personal data in `piiHits` and taint.
  - Fails closed: if the model cannot answer, the tool result is withheld and an LLM request is refused with `502 guardbee_masking_failed`, `ruleId: pii:ner-failed`. Masking never falls back to regex alone.
  - Not covered yet: model answers (`maskResponses`) and coding-agent hooks.
  - Fix: `interceptors.documents` failed in the published (CommonJS) proxy because it could not load `@guardbee/mcp-document-scanner`. Fixed by that package's new `default` export condition, which needs Node 20.19+ or 22.12+.

### Patch Changes

- Updated dependencies [[`d8bdffe`](https://github.com/GuardBee/guardbee-mcp/commit/d8bdffedeb2e3401ebc8ce6fc5616a17508f24e7)]:
  - @guardbee/mcp-document-scanner@0.1.7

## 1.22.1

### Patch Changes

- Updated dependencies [[`5e6d872`](https://github.com/GuardBee/guardbee-mcp/commit/5e6d872cd6b9014da63743bc2198a0eb159c3b49)]:
  - @guardbee/guard-core@0.19.0
  - @guardbee/mcp-document-scanner@0.1.6

## 1.22.0

### Minor Changes

- [#153](https://github.com/GuardBee/guardbee-mcp/pull/153) [`9f64d9f`](https://github.com/GuardBee/guardbee-mcp/commit/9f64d9fe92ff56abf01e788fa1a924daf5e671ad) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - LLM gateway: `POST /v1/responses` (OpenAI Responses API, streaming included) and `POST /v1/embeddings`. Responses get the same checks and masking as chat (instructions, message items, function call arguments and outputs, stored-prompt variables), tokens are put back and answers masked in streams too, and input files/audio are refused with 415. Embeddings mask every input text deterministically (fixed placeholders, no tokenize, org numbers per text) so the same text always gets the same vector; token-id input is refused with 415, one element over `llm.maxTextChars` refuses the batch with 413, and injection scanning and `llm.sensitive` routing are skipped.

## 1.21.0

### Minor Changes

- [#150](https://github.com/GuardBee/guardbee-mcp/pull/150) [`e49fbc2`](https://github.com/GuardBee/guardbee-mcp/commit/e49fbc2bc1a67a4a32e40c7d221a81fb7bbbd211) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Fail-closed contract for the LLM and MCP gateways: any masking or scanning failure refuses the request with 502 `guardbee_masking_failed` (never the original text in the response or audit log), content the proxy cannot read (audio, files, PDF documents, unknown blocks) gets 415 `guardbee_unmaskable_content`, and a single text over `llm.maxTextChars` gets 413 `guardbee_text_too_large`. Codes come back in `error.code` and the `x-guardbee-error` header. Anthropic text documents are now masked. A route can opt out with `masking: off`, which is written to the audit log on every request.

## 1.20.0

### Minor Changes

- [#148](https://github.com/GuardBee/guardbee-mcp/pull/148) [`d4b24f4`](https://github.com/GuardBee/guardbee-mcp/commit/d4b24f4234e565f4660b3a356140516119ad4548) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Org-level PII patterns. `blockPatterns` mask an organization's own identifiers as numbered placeholders (`<CLIENT_NO_1>`); `allowPatterns` leave a detected value unmasked and are flagged in the audit log. Each pattern runs with a time budget: a block pattern over budget fails closed (result withheld, LLM gateway 502), an allow pattern over budget is skipped. Max 25 patterns of 200 characters; invalid regexes and categories named like built-in detectors fail validation. An LLM gateway request can add block patterns (`guardbee.blockPatterns`) but never allow patterns.

### Patch Changes

- Updated dependencies [[`d4b24f4`](https://github.com/GuardBee/guardbee-mcp/commit/d4b24f4234e565f4660b3a356140516119ad4548)]:
  - @guardbee/guard-core@0.18.0
  - @guardbee/mcp-document-scanner@0.1.5

## 1.19.0

### Minor Changes

- [#146](https://github.com/GuardBee/guardbee-mcp/pull/146) [`0e96d18`](https://github.com/GuardBee/guardbee-mcp/commit/0e96d18c6d96a505a5cf5774af2a29d323d066e1) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - PII category presets. guard-core exports `PII_PRESETS` (`ALL`, `KVKK`, `IDENTITY`, `IDENTIFIERS`, `SECRETS`), `piiScope({ preset, enable, disable })` and a config schema that rejects unknown preset or detector names. security-proxy takes `interceptors.piiMasking.preset` / `enable` / `disable`, with `piiMasking.upstreams.<name>` per upstream or LLM provider; detection stays complete (taint, `piiHits`), only masking narrows. db-gateway gets `piiScan`: value-based masking of PII inside text columns no field rule covers, off by default, also set with `GATEWAY_PII_SCAN`.

### Patch Changes

- Updated dependencies [[`0e96d18`](https://github.com/GuardBee/guardbee-mcp/commit/0e96d18c6d96a505a5cf5774af2a29d323d066e1)]:
  - @guardbee/guard-core@0.17.0
  - @guardbee/mcp-document-scanner@0.1.4

## 1.18.1

### Patch Changes

- [#144](https://github.com/GuardBee/guardbee-mcp/pull/144) [`a489a7e`](https://github.com/GuardBee/guardbee-mcp/commit/a489a7e06e4dc8dfd208572efbb46e81e0bc3c69) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - PII and secret masking now sees through Unicode look-alikes: fullwidth digits, mathematical bold letters and zero-width characters inside a TC kimlik, IBAN, e-mail or API key no longer bypass the detectors. Detection runs on an NFKC copy with invisible characters removed and maps back to the original text, so unmasked text keeps its original spelling and every spelling of a value gets the same token.
- Updated dependencies [[`a489a7e`](https://github.com/GuardBee/guardbee-mcp/commit/a489a7e06e4dc8dfd208572efbb46e81e0bc3c69)]:
  - @guardbee/guard-core@0.16.0
  - @guardbee/mcp-document-scanner@0.1.3

## 1.18.0

### Minor Changes

- [#132](https://github.com/GuardBee/guardbee-mcp/pull/132) [`1084c93`](https://github.com/GuardBee/guardbee-mcp/commit/1084c930bd7218c04adf981e4f34139015beec21) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `guardbee-hook`: the proxy's policy for coding agents' own tools. `guardbee-hook install --claude-code|--cursor` adds PreToolUse/PostToolUse (Claude Code) or shell/MCP/file-read hooks (Cursor). Built-in tools are labelled (secret files and env dumps `sensitive`, curl/git push/publish `egress`, rm -rf/force push `destructive`, web tools `untrusted` + `egress`); credentials on their way out, policy rules (`upstream: claude-code|cursor`) and the lethal-trifecta check run before each call, with the session's taint kept on disk; PII, injected instructions and topic rules are checked on the output. `uninstall` removes only GuardBee's entries.

- [#123](https://github.com/GuardBee/guardbee-mcp/pull/123) [`945ed3c`](https://github.com/GuardBee/guardbee-mcp/commit/945ed3c817660b0cf479c2ce1777c1a4cc4ea5c1) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `interceptors.documents` (off by default): images, embedded PDFs and resource blobs in tool results and resource reads are scanned for PII and credentials with the new `@guardbee/mcp-document-scanner` (PDF text layer, optional OCR) and withheld (`block`) or logged (`warn`). The shared policy schema accepts the new interceptor.

- [#135](https://github.com/GuardBee/guardbee-mcp/pull/135) [`30d63ce`](https://github.com/GuardBee/guardbee-mcp/commit/30d63ceb2e5e6ef28a42ccc3d85c1c8d25bb9e36) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `listen.ldap`: add LDAP / Active Directory groups to a known caller (OIDC user or LLM gateway key user) for rules, quotas, `llm.access` and budgets — `memberOf` or a group search, CN or DN names, cached, filter values escaped (RFC 4515), bind password from the environment; an unreachable directory answers 503 unless `onError: token-groups`.

- [#122](https://github.com/GuardBee/guardbee-mcp/pull/122) [`30b68a8`](https://github.com/GuardBee/guardbee-mcp/commit/30b68a81311a982b6d6269946a5efe14f58d710a) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - LLM gateway: model access control (`llm.access`, `llm.accessDefault`) per user glob or group, with `/models` listing only the caller's models; and sensitive-data routing (`llm.sensitive`) that sends prompts holding personal data or listed topics to a model you run instead, unmasked by default, failing closed when that model has no route for the request's API. Routed requests are audited with `ruleId: llm:route:sensitive` and `llm.routedFrom`.

- [#133](https://github.com/GuardBee/guardbee-mcp/pull/133) [`0a102ab`](https://github.com/GuardBee/guardbee-mcp/commit/0a102ab28827c4fbdc014d947f6887e0a1078c84) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - SIEM export: `audit.exporters` sends every audit event, batched and off the request path, to Splunk HEC, Elasticsearch/OpenSearch (`_bulk` create, event hash as `_id`) or syslog (RFC 5424 over UDP, TCP or TLS; CEF or JSON). Credentials come from environment variables; each destination has its own bounded retry queue. The dashboard sink now shares the same queue.

- [#136](https://github.com/GuardBee/guardbee-mcp/pull/136) [`b3ea8b8`](https://github.com/GuardBee/guardbee-mcp/commit/b3ea8b8cac409b80d9d8fdab5527871509c45232) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Security reports: `guardbee-proxy report` builds a periodic report from the audit log (Markdown, HTML or JSON; English or Turkish) with findings mapped to OWASP Top 10 for LLM Applications (2025) and MITRE ATLAS, tied to the audit hash chain and optionally Ed25519-signed; `guardbee-proxy verify-report` checks it. The mapping (`classifyEvent`, `THREAT_CATEGORIES`) lives in guard-core and is shown by threat-rules' new `framework_map` tool.

### Patch Changes

- Updated dependencies [[`945ed3c`](https://github.com/GuardBee/guardbee-mcp/commit/945ed3c817660b0cf479c2ce1777c1a4cc4ea5c1), [`b3ea8b8`](https://github.com/GuardBee/guardbee-mcp/commit/b3ea8b8cac409b80d9d8fdab5527871509c45232)]:
  - @guardbee/guard-core@0.15.0
  - @guardbee/mcp-document-scanner@0.1.1

## 1.17.0

### Minor Changes

- [#120](https://github.com/GuardBee/guardbee-mcp/pull/120) [`32cc61a`](https://github.com/GuardBee/guardbee-mcp/commit/32cc61ac0ba6c5d76c5225849b1cc725253f2c69) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - LLM gateway: a streamed answer that must be rewritten (PII tokens put back, `maskResponses`) now streams incrementally instead of being fetched whole and replayed. Text is held only until a safe cut and rewritten with the text already sent as context, so values split across events are still masked or restored.

## 1.16.0

### Minor Changes

- [#118](https://github.com/GuardBee/guardbee-mcp/pull/118) [`08cc29e`](https://github.com/GuardBee/guardbee-mcp/commit/08cc29e4ca69af9aaf2bcbbde9f31824c9ada5c7) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - More PII detectors: passport, SGK/SSK/Bağ-Kur number, MERSİS number, date of birth and postal address (all label-gated), KEP address, and opt-in IP address, MAC address and Turkish vehicle plate (`piiMasking.include`). guard-core exports `PERSONAL_DATA_CATEGORIES` and `OPT_IN_PII`; every new category is counted in `piiHits`.

### Patch Changes

- Updated dependencies [[`08cc29e`](https://github.com/GuardBee/guardbee-mcp/commit/08cc29e4ca69af9aaf2bcbbde9f31824c9ada5c7)]:
  - @guardbee/guard-core@0.14.0

## 1.15.0

### Minor Changes

- [#116](https://github.com/GuardBee/guardbee-mcp/pull/116) [`13c4c8f`](https://github.com/GuardBee/guardbee-mcp/commit/13c4c8f7afb29c7c373f83b1f64ae518edc08a46) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Topic-based policy rules: a `topics` list (terms in Turkish or English, case- and Turkish-letter-insensitive, suffix-tolerant) and a `match.topic` rule field. The proxy checks topic rules on tool arguments and again on tool results, resources and prompts (`deny` withholds, `mask` forces PII masking, `warn` logs, `approve` asks), and on LLM gateway prompts with `tool: llm:<model>`. guard-core exports `detectTopics`, `topicSchema` and `checkTopicReferences`; dashboard policies validate topics too.

### Patch Changes

- Updated dependencies [[`13c4c8f`](https://github.com/GuardBee/guardbee-mcp/commit/13c4c8f7afb29c7c373f83b1f64ae518edc08a46)]:
  - @guardbee/guard-core@0.13.0

## 1.14.0

### Minor Changes

- [#110](https://github.com/GuardBee/guardbee-mcp/pull/110) [`630c6ed`](https://github.com/GuardBee/guardbee-mcp/commit/630c6eda8ef1c0c5ce3995ed95228cfb59315a50) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - LLM API gateway: OpenAI- and Anthropic-compatible endpoints (`/v1/chat/completions`, `/v1/messages`, `/v1/models`) in HTTP mode. Apps use gateway keys instead of provider keys; prompts get injection, credential and PII checks (masking or tokenize, with tokens put back in the answer); request, token and USD budgets per user or gateway; token usage and cost in the audit log. Streaming is supported for both APIs.

## 1.13.2

### Patch Changes

- [#75](https://github.com/GuardBee/guardbee-mcp/pull/75) [`f3b785f`](https://github.com/GuardBee/guardbee-mcp/commit/f3b785fe9454f80720ec36468fee9f5b2e9a70ed) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - docs: add Chinese (ZH) README translation and short summaries in Japanese, Korean, Brazilian Portuguese, Spanish and German (JA.md, KO.md, PT-BR.md, ES.md, DE.md), with an eight-language switcher
- Updated dependencies [[`f3b785f`](https://github.com/GuardBee/guardbee-mcp/commit/f3b785fe9454f80720ec36468fee9f5b2e9a70ed)]:
  - @guardbee/guard-core@0.12.1
  - @guardbee/mcp-telemetry@0.1.4

## 1.13.1

### Patch Changes

- [#68](https://github.com/GuardBee/guardbee-mcp/pull/68) [`a1435e0`](https://github.com/GuardBee/guardbee-mcp/commit/a1435e0710466ba1d2c978dca7bfaca3923ee1a7) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - 38 more secret rules (76 in all): cloud and hosting (Azure AD client secret and storage key, DigitalOcean, Heroku, Fly.io, Cloudflare Origin CA, Supabase, PlanetScale), AI providers (OpenRouter, Groq, Perplexity, Replicate, Hugging Face org), developer tools (GitHub fine-grained, GitLab runner, PyPI, Vault, Terraform Cloud, Pulumi, Doppler, 1Password, age) and SaaS (Stripe webhook, Square, Shopify, Twilio API key, Linear, Notion, Atlassian, Sentry, Grafana, Postman, Discord webhook, Telegram bot). The fixed-format ones are also masked by security-proxy (66 formats, up from 32). Turkish providers iyzico, PayTR, Netgsm and İleti Merkezi are matched on their variable names and marked broad, so the scanner reports them and the proxy does not mask on them.
- Updated dependencies [[`a1435e0`](https://github.com/GuardBee/guardbee-mcp/commit/a1435e0710466ba1d2c978dca7bfaca3923ee1a7)]:
  - @guardbee/guard-core@0.12.0

## 1.13.0

### Minor Changes

- [#57](https://github.com/GuardBee/guardbee-mcp/pull/57) [`16551ca`](https://github.com/GuardBee/guardbee-mcp/commit/16551ca31c9c591792c4a84713cee2622c79ca62) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - OpenTelemetry: each tool call is a `tools/call <tool>` span with MCP semantic-convention attributes, the upstream call is a child span, and every audit event of the call (blocks, toxic flows, approvals, sampling) is a span event. The proxy depends only on `@opentelemetry/api`; with the SDK installed (optional peers, included in the Docker image) and `OTEL_EXPORTER_OTLP_ENDPOINT` set, spans go out over OTLP/HTTP. An SDK the process registered first is left in place.

- [#59](https://github.com/GuardBee/guardbee-mcp/pull/59) [`64aeffa`](https://github.com/GuardBee/guardbee-mcp/commit/64aeffa43ce641738a9858818aa59d88154bf25a) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Quotas (`quotas`): caps on tool calls over a fixed window, counted across sessions per user (OIDC; the session without one), per session or for the whole gateway, matched on tool, upstream, label, user and group. Only calls about to reach the upstream count, a call counts against all matching quotas or none, and a full quota refuses with the time to retry. guard-core's policy schema gains `quotas`.

### Patch Changes

- Updated dependencies [[`64aeffa`](https://github.com/GuardBee/guardbee-mcp/commit/64aeffa43ce641738a9858818aa59d88154bf25a)]:
  - @guardbee/guard-core@0.11.0

## 1.12.0

### Minor Changes

- [#55](https://github.com/GuardBee/guardbee-mcp/pull/55) [`20bbdc4`](https://github.com/GuardBee/guardbee-mcp/commit/20bbdc49affdebbbfce869d85176ab3b38aa23ce) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Sampling (`interceptors.sampling`, off by default): servers can ask the agent's model for a completion through the gateway, with guards. A request is answered only during one of that server's tool calls, by the calling session; `includeContext` is forced to `none`; `maxTokens` and requests per call are capped; what the server sends gets the injection scan; `approval` can ask the person first; and the model's answer is checked like egress (credentials and session data block it, personal data is masked). guard-core's policy schema gains `interceptors.sampling`.

### Patch Changes

- Updated dependencies [[`20bbdc4`](https://github.com/GuardBee/guardbee-mcp/commit/20bbdc49affdebbbfce869d85176ab3b38aa23ce)]:
  - @guardbee/guard-core@0.10.0

## 1.11.0

### Minor Changes

- [#52](https://github.com/GuardBee/guardbee-mcp/pull/52) [`659b893`](https://github.com/GuardBee/guardbee-mcp/commit/659b893a82c92f6c579ea50de50b942448c23bea) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Users over HTTP (`listen.oidc`): the proxy accepts JWTs from an OpenID Connect provider next to or instead of API keys, checking signature (JWKS via discovery), issuer, audience and lifetime. Rules can match `user` (glob) and `group`; audit events carry `user`; a session belongs to the user who opened it. A `401` points MCP clients at `/.well-known/oauth-protected-resource` (RFC 9728). guard-core's rule schema gains `match.user` and `match.group`.

### Patch Changes

- Updated dependencies [[`659b893`](https://github.com/GuardBee/guardbee-mcp/commit/659b893a82c92f6c579ea50de50b942448c23bea)]:
  - @guardbee/guard-core@0.9.0

## 1.10.0

### Minor Changes

- [#49](https://github.com/GuardBee/guardbee-mcp/pull/49) [`34ead6f`](https://github.com/GuardBee/guardbee-mcp/commit/34ead6fb45d6b093c441b28c83d73107ff20d0a3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Credentials leaving (`interceptors.egressSecrets`, on by default): before an `egress` tool runs, the arguments it would actually receive are checked for provider keys, private keys and connection strings with a password (the fixed-format rules PII masking uses). `block` refuses the call, `warn` logs it, and the audit event has the credential masked either way. `allowTools` exempts tools by glob. guard-core's policy schema gains `interceptors.egressSecrets`.

### Patch Changes

- Updated dependencies [[`34ead6f`](https://github.com/GuardBee/guardbee-mcp/commit/34ead6fb45d6b093c441b28c83d73107ff20d0a3)]:
  - @guardbee/guard-core@0.8.0

## 1.9.0

### Minor Changes

- [#47](https://github.com/GuardBee/guardbee-mcp/pull/47) [`aa299d3`](https://github.com/GuardBee/guardbee-mcp/commit/aa299d3d3343bfbf48bc36b78036d7d7cb1565ed) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Tool poisoning at `tools/list` (`interceptors.toolPoisoning`, on by default): the gateway scans each tool definition before the agent sees it and, in `block` mode, hides a tool with a critical or high finding and refuses its calls; medium findings warn. The catalog rules move from tool-poisoning-scanner into guard-core (`scanToolCatalog`, `DESCRIPTION_INJECTION_PATTERNS`, …), which tool-poisoning-scanner re-exports unchanged. `mixed_script_in_description` now flags only a word that mixes Latin with Cyrillic or Greek letters, not a description written in another script next to Latin words.

### Patch Changes

- Updated dependencies [[`aa299d3`](https://github.com/GuardBee/guardbee-mcp/commit/aa299d3d3343bfbf48bc36b78036d7d7cb1565ed)]:
  - @guardbee/guard-core@0.7.0

## 1.8.0

### Minor Changes

- [#45](https://github.com/GuardBee/guardbee-mcp/pull/45) [`b8dee60`](https://github.com/GuardBee/guardbee-mcp/commit/b8dee60a6092f16ba1442cafafa60fa842cffd42) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Tool exposure (`tools`): `expose` (allowlist of globs) and `hide` take tools out of `tools/list`, and calls to a hidden tool are refused and count toward `anomaly.repeatedBlocks`. `descriptions` replaces a tool's description with one you wrote. guard-core's policy schema gains `tools`, so the dashboard can set it too. Also: `interceptors.anomaly` now follows dashboard policy updates in running sessions instead of only at session start.

### Patch Changes

- Updated dependencies [[`b8dee60`](https://github.com/GuardBee/guardbee-mcp/commit/b8dee60a6092f16ba1442cafafa60fa842cffd42)]:
  - @guardbee/guard-core@0.6.0

## 1.7.1

### Patch Changes

- [#42](https://github.com/GuardBee/guardbee-mcp/pull/42) [`033dbda`](https://github.com/GuardBee/guardbee-mcp/commit/033dbda55671b1589fcd2afb0344314fa420ff00) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - MCP Registry name moves to `io.github.GuardBee/<server>` (`mcpName`), so the Release workflow can publish it to the registry with GitHub OIDC on every release. Earlier versions stay listed under `io.github.4hmetuyar/<server>`.

## 1.7.0

### Minor Changes

- [#40](https://github.com/GuardBee/guardbee-mcp/pull/40) [`b1de97f`](https://github.com/GuardBee/guardbee-mcp/commit/b1de97f5cbeaf1951798970a56917b8378b45848) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Anomaly checks for the gateway (`interceptors.anomaly`): per-session sliding-window limits on call bursts, sweeps of distinct sensitive reads, bulk destructive calls, and repeated blocked or declined calls. `warn` logs the first trip of each check; `block` refuses calls over the limit, and after repeated blocks locks the session. Events reuse the `warn`/`blocked` types with `ruleId: anomaly:<check>`, so the dashboard ingest accepts them unchanged. guard-core's policy schema gains `interceptors.anomaly`. Off unless configured.

### Patch Changes

- Updated dependencies [[`b1de97f`](https://github.com/GuardBee/guardbee-mcp/commit/b1de97f5cbeaf1951798970a56917b8378b45848)]:
  - @guardbee/guard-core@0.5.0

## 1.6.0

### Minor Changes

- [#24](https://github.com/GuardBee/guardbee-mcp/pull/24) [`75f4bad`](https://github.com/GuardBee/guardbee-mcp/commit/75f4baddd164e252be4f8004e2ec8e0054cbd218) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Data-based taint: `taint.basis: data` treats an egress call as a toxic flow only when its arguments carry sensitive data the session saw (hashed fingerprints of PII, credentials, id-like tokens and 12+ word passages; PII tokens count as their values), not merely because the session touched untrusted and sensitive content. The block message names the tool the data came from. The default `capability` basis keeps today's behaviour and adds the same evidence to its reason when found. guard-core's policy schema gains `taint.basis`.

### Patch Changes

- Updated dependencies [[`75f4bad`](https://github.com/GuardBee/guardbee-mcp/commit/75f4baddd164e252be4f8004e2ec8e0054cbd218)]:
  - @guardbee/guard-core@0.4.0

## 1.5.0

### Minor Changes

- [#21](https://github.com/GuardBee/guardbee-mcp/pull/21) [`9015a52`](https://github.com/GuardBee/guardbee-mcp/commit/9015a52368228a357519a977d3ef7809b082633a) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Audit events for tool responses and resource reads that contained personal data now carry `piiHits`: a count per category (`tc_kimlik`, `vkn`, `iban`, `credit_card`, `email`, `phone_tr`, and `secret` for credentials). Counts only, never values; counted even with masking off. The GuardBee dashboard's KVKK report is built from them.

## 1.4.0

### Minor Changes

- [#19](https://github.com/GuardBee/guardbee-mcp/pull/19) [`0b02da8`](https://github.com/GuardBee/guardbee-mcp/commit/0b02da8ed7338c4f7dd1939d4e5be4ecd5f63a35) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Central policy from the GuardBee dashboard.
  
  guard-core: `gatewayPolicySchema`, `policyShape` and `validatePolicy` describe the gateway policy document (labels, rules, taint, approval, defaults, interceptors). security-proxy builds its YAML schema from them, and the dashboard validates an edit with the same schema before saving it. guard-core now depends on zod.
  
  security-proxy: `policy: { source: dashboard, refreshSeconds }` (needs `audit.dashboard`) takes the policy from the workspace policy in the dashboard. Upstreams, listen and audit stay local. The proxy fetches it at start and re-checks it with an ETag; an update applies to the next call in every session. With no dashboard policy, an unreachable dashboard or an invalid document it keeps the local or last good policy. Approval settings are now read per request, so a policy update changes them mid-session too.

### Patch Changes

- Updated dependencies [[`0b02da8`](https://github.com/GuardBee/guardbee-mcp/commit/0b02da8ed7338c4f7dd1939d4e5be4ecd5f63a35)]:
  - @guardbee/guard-core@0.3.0

## 1.3.0

### Minor Changes

- [#17](https://github.com/GuardBee/guardbee-mcp/pull/17) [`dac242d`](https://github.com/GuardBee/guardbee-mcp/commit/dac242dbcf7258039ca4bd7c6d44059e420b6a36) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Approvals in the GuardBee dashboard.
  
  `approval.channels: [elicitation, dashboard]` (with `audit.dashboard` configured) sends an approval request to the dashboard when the client cannot show a prompt. The arguments go PII-masked, the dashboard notifies workspace owners and admins, and the proxy polls until the request is approved, denied or expired, or `timeoutSeconds` passes. Channels are tried in order; a channel that cannot ask (no elicitation support, dashboard unreachable) falls through to the next one. Requires app.guardbee.ai with the gateway approvals endpoint.

## 1.2.0

### Minor Changes

- [#15](https://github.com/GuardBee/guardbee-mcp/pull/15) [`7891f8d`](https://github.com/GuardBee/guardbee-mcp/commit/7891f8d095937d6cb6329b948fbc957772e788b7) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Remote mode: the gateway over Streamable HTTP.
  
  - `listen: { transport: http, host, port, path, apiKeys, maxSessions }` serves the proxy over Streamable HTTP. Each MCP session gets its own taint state, PII tokens and tool pins; all sessions share the upstream connections. Listening beyond loopback without `apiKeys` is a config error; keys are checked in constant time. `GET /healthz` reports the session count.
  - Upstreams can be remote Streamable HTTP servers: `url` plus optional `headers` (with `${VAR}` references).
  - `audit.dashboard` sends audit events in batches to the GuardBee dashboard with a workspace API key read from `apiKeyEnv`. Events wait in memory while the dashboard is unreachable; tool calls never wait for it. Events now carry `sessionId` in HTTP mode.
  - `init` also moves Streamable HTTP servers behind the proxy; SSE servers stay and are reported.
  - A shared upstream now fans its `tools/list_changed` notification out to every session; before, only the most recent listener received it.
  - Dockerfile for running the proxy as a service.

## 1.1.1

### Patch Changes

- Docs: add a Simplified Chinese README (`ZH.md`) and link it from the English and Turkish ones. Correct stale counts (secret-scanner: 38 patterns and 39 tests; prompt-injection-scanner: 45 tests) and add a Turkish README for guard-core. No code changes.
- Updated dependencies [`243991e`]:
  - @guardbee/guard-core@0.2.1

## 1.1.0

### Minor Changes

- Shared detectors: one injection rule set, provider secrets, Turkish identifiers.
  
  guard-core
  - `INJECTION_RULES`: the prompt-injection-scanner rules and the security-proxy 0.x phrases in one list (27 rules). New: Turkish instruction override and prompt extraction, `DAN mode`, "bypass safety/guardrails", `<system>` tags, Unicode tag-character smuggling (flag emoji excluded), bidi control characters. `findInjections` also decodes base64 runs that turn into readable text and checks them.
  - Each rule is precise or `broad`. `scanForPromptInjection` blocks only on a precise high/critical rule and warns on the rest.
  - `SECRET_RULES`: the secret-scanner provider formats, moved here.
  - PII masking now covers private key blocks (whole BEGIN…END), connection strings with passwords, 22 provider key and token formats, and VKN (check digit plus a `VKN` / `Vergi No` label). Phone numbers must have a Turkish mobile, landline or 850 code and a +90 / 0 prefix or space/dash grouping, and must not sit inside a URL or id; the generic API-key rule needs a separator and both letters and digits (`tokenization1234567890ab` is no longer masked).
  - New validators: `isValidVkn`, `isValidTrPhone`.
  
  security-proxy
  - Uses the shared rules. A generic phrase alone ("act as", "you are now", "developer mode", "jailbreak", "override policy") now warns instead of blocking; in 1.0 a tool result saying "act as a reverse proxy" was blocked.
  - Masks provider keys, private keys, connection strings and VKN. A 10-digit number that cannot be a Turkish phone number is no longer masked as one, and no longer marks the session as holding sensitive data.
  
  prompt-injection-scanner: 17 rules instead of 10 (the precise ones from guard-core). The HTML-comment and CSS-hidden rules no longer fire on `<!-- prettier-ignore -->`, on a comment that merely mentions "instructions", or on `background-color: white`: they now need instruction-like language ("ignore all/the/previous …", "system prompt", "AI:"). Measured on 1,610 package READMEs, blocking findings went from 20 files to 0.
  
  secret-scanner: rules now come from guard-core; no change in what it reports.

### Patch Changes

- Updated dependencies [`15fb399`]:
  - @guardbee/guard-core@0.2.0

## 1.0.0

### Major Changes

- security-proxy 1.0: gateway mode.
  
  - `guardbee-proxy.yaml` puts several MCP servers behind one proxy. Tools and prompts are exposed as `<upstream>__<tool>`; one failing server no longer hides the others' tools.
  - Policy rules (`allow` / `deny` / `mask` / `warn`) match on tool glob, upstream, label and session taint; the first match wins.
  - Toxic-flow (lethal trifecta) tracking across servers: once a session has read untrusted content and sensitive data, an egress call is blocked (`taint.mode: strict`, the YAML default) or logged (`warn`).
  - `resources/read` is now scanned for injection, PII-masked, and counted as untrusted content.
  - The audit log is hash-chained (`guardbee-proxy verify-audit <file>`). With the YAML config it stores a SHA-256 of the arguments instead of the arguments, and no results, unless `audit.includePayloads: true`.
  - New `guardbee-proxy validate` command.
  
  The single-server `guardbee-proxy -- <command>` form and `guardbee-proxy.json` keep their 0.x behavior: unprefixed tool names, payloads logged, toxic flows only warned.
  
  toxic-flow-auditor: tool names in snake_case are now classified word by word (`read_vault_secret` is sensitive, `drop_table` destructive), and pull requests count as exfiltration. Catalogs may report more findings than before.

### Minor Changes

- Move shared detectors into the new `@guardbee/guard-core` library.
  
  security-proxy now validates PII matches before masking them: a TC Kimlik No must pass the official checksum, an IBAN must pass mod-97, and a card number must pass Luhn. Order numbers and other 11- or 16-digit values are no longer masked by mistake.
  
  toxic-flow-auditor and prompt-leak-scanner now import tool classification and checksum validators from guard-core. prompt-leak-scanner behaves as before; for toxic-flow-auditor see the snake_case classification fix.

- Gateway: approvals, tokenized PII, `init`.
  
  - `approve` action and `taint.mode: approve`: the person answers a yes/no form through MCP elicitation; decline, cancel, a timeout (`approval.timeoutSeconds`, default 120) or a client without elicitation all block the call.
  - `interceptors.piiMasking.mode: tokenize`: the model sees session tokens such as `<pii:tc_kimlik:7f3a9b21>`, and the proxy puts the real value back when the token is passed to another tool — never to an `egress` tool unless `detokenizeForEgress: true`.
  - Rules can match on `args` (dotted path → value, strings are globs), and `mask.fields` blanks named JSON keys in text and `structuredContent`.
  - PII in `structuredContent` is now masked; before, only text content was.
  - `prompts/get` results get the injection scan and PII masking.
  - `definitionDrift.recheck: on-change` re-lists a server's tools only after it sends `tools/list_changed`; the proxy relays that notification to the agent.
  - `guardbee-proxy init --client claude-desktop|cursor|claude-code` (or `--file`) moves stdio servers into `guardbee-proxy.yaml`, backs up the client config and points it at the proxy.

### Patch Changes

- `guardbee-proxy` now starts with a `#!/usr/bin/env node` line. Without it, `npx @guardbee/mcp-security-proxy` (and the installed bin) ran the file as a shell script and failed to start (seen on 0.3.1).

## 0.3.0

### Minor Changes

- [#6](https://github.com/GuardBee/guardbee-mcp/pull/6) [`7f0e01f`](https://github.com/GuardBee/guardbee-mcp/commit/7f0e01f9b15e033928c395ccffbb0118842a604c) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Add an MCP client-config auditor, live tool-catalog poisoning checks, cross-server tool shadowing, and proxy guards for tool-result injection and mid-session definition drift. Findings that these checks emit carry OWASP MCP Top 10 tags.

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
