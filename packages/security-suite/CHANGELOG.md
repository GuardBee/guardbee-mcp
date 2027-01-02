# @guardbee/security-suite

## 0.10.10

### Patch Changes

- Updated dependencies [[`f1d7466`](https://github.com/GuardBee/guardbee-mcp/commit/f1d7466b9500adc194cf7beaff1c74255efd5b14)]:
  - @guardbee/mcp-dependency-auditor@0.10.0
  - @guardbee/mcp-owasp-scan@0.8.9

## 0.10.9

### Patch Changes

- Updated dependencies [[`f51df5e`](https://github.com/GuardBee/guardbee-mcp/commit/f51df5eff4cbb74a50ddfdd8c8606e722fe4e2c2)]:
  - @guardbee/mcp-compliance-checker@0.6.0

## 0.10.8

### Patch Changes

- [#444](https://github.com/GuardBee/guardbee-mcp/pull/444) [`9e64f6c`](https://github.com/GuardBee/guardbee-mcp/commit/9e64f6c8cba7ec880ef00c32db78dcfa7d334044) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Link each package page to its guide on guardbee.ai, and point `homepage` at the current address.
- Updated dependencies [[`9e64f6c`](https://github.com/GuardBee/guardbee-mcp/commit/9e64f6c8cba7ec880ef00c32db78dcfa7d334044)]:
  - @guardbee/mcp-a2a-auditor@0.4.2
  - @guardbee/mcp-agent-graph-auditor@0.4.2
  - @guardbee/mcp-ai-code-scanner@0.6.2
  - @guardbee/mcp-audit-gap-auditor@0.5.2
  - @guardbee/mcp-compliance-checker@0.5.2
  - @guardbee/mcp-context-oversharing-auditor@0.5.2
  - @guardbee/mcp-dependency-auditor@0.9.2
  - @guardbee/mcp-dns-intelligence@0.11.2
  - @guardbee/mcp-document-scanner@0.5.2
  - @guardbee/mcp-elicitation-auditor@0.4.2
  - @guardbee/mcp-llm-redteam@0.4.3
  - @guardbee/mcp-config-auditor@0.17.3
  - @guardbee/mcp-server-auditor@0.7.1
  - @guardbee/mcp-memory-poisoning-scanner@0.4.2
  - @guardbee/mcp-model-scanner@0.5.2
  - @guardbee/mcp-oauth-auditor@0.7.1
  - @guardbee/mcp-owasp-scan@0.8.8
  - @guardbee/mcp-prompt-injection-scanner@1.3.2
  - @guardbee/mcp-prompt-leak-scanner@1.2.2
  - @guardbee/mcp-reverse-shield@0.9.2
  - @guardbee/mcp-rug-pull-detector@0.8.2
  - @guardbee/mcp-secret-scanner@1.5.1
  - @guardbee/mcp-security-engineer@0.3.2
  - @guardbee/mcp-slopsquat-scanner@0.4.2
  - @guardbee/mcp-ssl-inspector@0.7.2
  - @guardbee/mcp-threat-rules@0.6.2
  - @guardbee/mcp-tool-poisoning-scanner@0.9.1
  - @guardbee/mcp-toxic-flow-auditor@1.2.2
  - @guardbee/mcp-unbounded-consumption-auditor@0.4.2
  - @guardbee/mcp-vector-store-scanner@0.4.2
  - @guardbee/mcp-vulnerability-scanner@0.5.2

## 0.10.7

### Patch Changes

- Updated dependencies [[`b26cddf`](https://github.com/GuardBee/guardbee-mcp/commit/b26cddfa526ec61303deb21c855625d2d43b941e)]:
  - @guardbee/mcp-server-auditor@0.7.0
  - @guardbee/mcp-tool-poisoning-scanner@0.9.0
  - @guardbee/mcp-oauth-auditor@0.7.0
  - @guardbee/mcp-secret-scanner@1.5.0
  - @guardbee/mcp-owasp-scan@0.8.7
  - @guardbee/mcp-rug-pull-detector@0.8.1

## 0.10.6

### Patch Changes

- Updated dependencies [[`1b936f1`](https://github.com/GuardBee/guardbee-mcp/commit/1b936f1209a776bcd9aa8936690bae773d3db5b9)]:
  - @guardbee/mcp-server-auditor@0.6.0
  - @guardbee/mcp-secret-scanner@1.4.0
  - @guardbee/mcp-owasp-scan@0.8.6

## 0.10.5

### Patch Changes

- [#436](https://github.com/GuardBee/guardbee-mcp/pull/436) [`3b3081f`](https://github.com/GuardBee/guardbee-mcp/commit/3b3081ff1f7de3911b53dba66e4b7af8daf16f95) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `check_server` and `baseline_server` no longer connect to loopback, private or link-local addresses sent by the caller. To check a server on your own machine or a private network, put its URL in the MCP config file named in `GUARDBEE_RUG_PULL_CONFIG`. Cloud metadata addresses are always refused. The command line is not affected.
- Updated dependencies [[`3b3081f`](https://github.com/GuardBee/guardbee-mcp/commit/3b3081ff1f7de3911b53dba66e4b7af8daf16f95)]:
  - @guardbee/mcp-rug-pull-detector@0.8.0
  - @guardbee/mcp-config-auditor@0.17.2
  - @guardbee/mcp-owasp-scan@0.8.5

## 0.10.4

### Patch Changes

- [#434](https://github.com/GuardBee/guardbee-mcp/pull/434) [`86a06a1`](https://github.com/GuardBee/guardbee-mcp/commit/86a06a1c9e1694b9c3b664da9c0e7cd06c7f6271) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Security fix: the MCP tools `check_server` and `baseline_server` started any command the caller sent. They now start only a local server that is in the MCP config file you name in `GUARDBEE_RUG_PULL_CONFIG`, with the `env` and `cwd` from that file. Without the setting, they check remote servers only.
  
  If your assistant checks local servers with these tools, add the setting. The command line works as before.
- Updated dependencies [[`86a06a1`](https://github.com/GuardBee/guardbee-mcp/commit/86a06a1c9e1694b9c3b664da9c0e7cd06c7f6271)]:
  - @guardbee/mcp-rug-pull-detector@0.7.0
  - @guardbee/mcp-config-auditor@0.17.1
  - @guardbee/mcp-owasp-scan@0.8.4

## 0.10.3

### Patch Changes

- [#424](https://github.com/GuardBee/guardbee-mcp/pull/424) [`4906389`](https://github.com/GuardBee/guardbee-mcp/commit/4906389e1391a26b78cef216f469a93293a003ec) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Installing no longer prints "Unsupported engine" warnings. The Sigstore TUF client, which fetches the trust root for signature checks, now ships inside `@guardbee/guard-core` instead of being a separate dependency. `guardbee lock` needs one package less for signature checks.
- Updated dependencies [[`4906389`](https://github.com/GuardBee/guardbee-mcp/commit/4906389e1391a26b78cef216f469a93293a003ec), [`426d752`](https://github.com/GuardBee/guardbee-mcp/commit/426d752c3fe613265276d60d06d4873fec067874), [`11c8649`](https://github.com/GuardBee/guardbee-mcp/commit/11c8649054b19febdf207b20c5e9eb7f7f8ac8b5), [`03ac820`](https://github.com/GuardBee/guardbee-mcp/commit/03ac820c330752204cb270dee132acb4c479bcdc)]:
  - @guardbee/mcp-config-auditor@0.17.0
  - @guardbee/mcp-secret-scanner@1.3.1
  - @guardbee/mcp-owasp-scan@0.8.3

## 0.10.2

### Patch Changes

- Updated dependencies [[`bf970c1`](https://github.com/GuardBee/guardbee-mcp/commit/bf970c1234ad11c9610928414e368a2b333b299f), [`bf970c1`](https://github.com/GuardBee/guardbee-mcp/commit/bf970c1234ad11c9610928414e368a2b333b299f)]:
  - @guardbee/mcp-config-auditor@0.16.0
  - @guardbee/mcp-secret-scanner@1.3.0
  - @guardbee/mcp-owasp-scan@0.8.2

## 0.10.1

### Patch Changes

- [#419](https://github.com/GuardBee/guardbee-mcp/pull/419) [`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Rewritten README (English and Turkish): what the package does in plain words, how to install it, an example with real output, what it connects to, reads and changes, and its limits.

- [#419](https://github.com/GuardBee/guardbee-mcp/pull/419) [`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Update the Sigstore client (`@sigstore/tuf` 5). It installs fewer packages and no longer brings in versions of `glob` and `minimatch` with known vulnerabilities.
- Updated dependencies [[`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3), [`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3), [`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3)]:
  - @guardbee/mcp-a2a-auditor@0.4.1
  - @guardbee/mcp-agent-graph-auditor@0.4.1
  - @guardbee/mcp-ai-code-scanner@0.6.1
  - @guardbee/mcp-audit-gap-auditor@0.5.1
  - @guardbee/mcp-compliance-checker@0.5.1
  - @guardbee/mcp-context-oversharing-auditor@0.5.1
  - @guardbee/mcp-dependency-auditor@0.9.1
  - @guardbee/mcp-dns-intelligence@0.11.1
  - @guardbee/mcp-document-scanner@0.5.1
  - @guardbee/mcp-elicitation-auditor@0.4.1
  - @guardbee/mcp-llm-redteam@0.4.1
  - @guardbee/mcp-config-auditor@0.15.1
  - @guardbee/mcp-server-auditor@0.5.1
  - @guardbee/mcp-memory-poisoning-scanner@0.4.1
  - @guardbee/mcp-model-scanner@0.5.1
  - @guardbee/mcp-oauth-auditor@0.6.1
  - @guardbee/mcp-owasp-scan@0.8.1
  - @guardbee/mcp-prompt-injection-scanner@1.3.1
  - @guardbee/mcp-prompt-leak-scanner@1.2.1
  - @guardbee/mcp-reverse-shield@0.9.1
  - @guardbee/mcp-rug-pull-detector@0.6.1
  - @guardbee/mcp-secret-scanner@1.2.1
  - @guardbee/mcp-security-engineer@0.3.1
  - @guardbee/mcp-slopsquat-scanner@0.4.1
  - @guardbee/mcp-ssl-inspector@0.7.1
  - @guardbee/mcp-threat-rules@0.6.1
  - @guardbee/mcp-tool-poisoning-scanner@0.8.1
  - @guardbee/mcp-toxic-flow-auditor@1.2.1
  - @guardbee/mcp-unbounded-consumption-auditor@0.4.1
  - @guardbee/mcp-vector-store-scanner@0.4.1
  - @guardbee/mcp-vulnerability-scanner@0.5.1

## 0.10.0

### Minor Changes

- [#413](https://github.com/GuardBee/guardbee-mcp/pull/413) [`987c56d`](https://github.com/GuardBee/guardbee-mcp/commit/987c56d35179690a746abebbcac55cdc646838fe) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Removed the usage-telemetry client. It was opt-in and off by default; now no GuardBee MCP server can send usage data to GuardBee, `GUARDBEE_TELEMETRY` has no effect, and `@guardbee/mcp-telemetry` is no longer installed.

### Patch Changes

- Updated dependencies [[`987c56d`](https://github.com/GuardBee/guardbee-mcp/commit/987c56d35179690a746abebbcac55cdc646838fe)]:
  - @guardbee/mcp-a2a-auditor@0.4.0
  - @guardbee/mcp-agent-graph-auditor@0.4.0
  - @guardbee/mcp-ai-code-scanner@0.6.0
  - @guardbee/mcp-audit-gap-auditor@0.5.0
  - @guardbee/mcp-compliance-checker@0.5.0
  - @guardbee/mcp-config-auditor@0.15.0
  - @guardbee/mcp-context-oversharing-auditor@0.5.0
  - @guardbee/mcp-dependency-auditor@0.9.0
  - @guardbee/mcp-dns-intelligence@0.11.0
  - @guardbee/mcp-document-scanner@0.5.0
  - @guardbee/mcp-elicitation-auditor@0.4.0
  - @guardbee/mcp-llm-redteam@0.4.0
  - @guardbee/mcp-memory-poisoning-scanner@0.4.0
  - @guardbee/mcp-model-scanner@0.5.0
  - @guardbee/mcp-oauth-auditor@0.6.0
  - @guardbee/mcp-owasp-scan@0.8.0
  - @guardbee/mcp-prompt-injection-scanner@1.3.0
  - @guardbee/mcp-prompt-leak-scanner@1.2.0
  - @guardbee/mcp-reverse-shield@0.9.0
  - @guardbee/mcp-rug-pull-detector@0.6.0
  - @guardbee/mcp-secret-scanner@1.2.0
  - @guardbee/mcp-security-engineer@0.3.0
  - @guardbee/mcp-server-auditor@0.5.0
  - @guardbee/mcp-slopsquat-scanner@0.4.0
  - @guardbee/mcp-ssl-inspector@0.7.0
  - @guardbee/mcp-threat-rules@0.6.0
  - @guardbee/mcp-tool-poisoning-scanner@0.8.0
  - @guardbee/mcp-toxic-flow-auditor@1.2.0
  - @guardbee/mcp-unbounded-consumption-auditor@0.4.0
  - @guardbee/mcp-vector-store-scanner@0.4.0
  - @guardbee/mcp-vulnerability-scanner@0.5.0

## 0.9.3

### Patch Changes

- Updated dependencies [[`9e91620`](https://github.com/GuardBee/guardbee-mcp/commit/9e916209f57dd81c0b975140ab93285ba0b83804)]:
  - @guardbee/mcp-config-auditor@0.14.0
  - @guardbee/mcp-owasp-scan@0.7.4

## 0.9.2

### Patch Changes

- Updated dependencies [[`04d7414`](https://github.com/GuardBee/guardbee-mcp/commit/04d7414ae9e4b1ae9b159da2a4a81a210b600ae4)]:
  - @guardbee/mcp-config-auditor@0.13.0
  - @guardbee/mcp-owasp-scan@0.7.3

## 0.9.1

### Patch Changes

- Updated dependencies [[`32dbc42`](https://github.com/GuardBee/guardbee-mcp/commit/32dbc425ebbc266e62ba60d1923a7c9b06cf6509), [`6aad44a`](https://github.com/GuardBee/guardbee-mcp/commit/6aad44aa04871c8c411d710d6f1d8e81bb700582), [`184bf76`](https://github.com/GuardBee/guardbee-mcp/commit/184bf762b16c627a157159466f55d56d8aef64d3)]:
  - @guardbee/mcp-config-auditor@0.12.2
  - @guardbee/mcp-reverse-shield@0.8.2
  - @guardbee/mcp-ssl-inspector@0.6.0

## 0.9.0

### Minor Changes

- [#349](https://github.com/GuardBee/guardbee-mcp/pull/349) [`c170287`](https://github.com/GuardBee/guardbee-mcp/commit/c1702870dc9b7e4ce300536ecfab9c28b4451b26) Thanks [@ayanburak](https://github.com/ayanburak)! - `guardbee lock` freezes a project's MCP servers in `guardbee-lock.json` and `guardbee lock verify` fails CI when one drifts from it. Both run the config auditor's new lock commands with the same options and exit codes, and the help lists them. The suite depends on the Sigstore packages, which the auditor loads only when `lock` checks a signature.

### Patch Changes

- Updated dependencies [[`6691e0f`](https://github.com/GuardBee/guardbee-mcp/commit/6691e0f628b5a7b526505129b1434036f3dff7df), [`3eb6773`](https://github.com/GuardBee/guardbee-mcp/commit/3eb67733fa19ebc7763ad5ee59ab843705a4ddb1)]:
  - @guardbee/mcp-config-auditor@0.12.0
  - @guardbee/mcp-rug-pull-detector@0.5.0
  - @guardbee/mcp-owasp-scan@0.7.2

## 0.8.4

### Patch Changes

- Updated dependencies [[`58117dd`](https://github.com/GuardBee/guardbee-mcp/commit/58117dd489290abced83fc31edeafd2ebeba4afa), [`58117dd`](https://github.com/GuardBee/guardbee-mcp/commit/58117dd489290abced83fc31edeafd2ebeba4afa), [`58117dd`](https://github.com/GuardBee/guardbee-mcp/commit/58117dd489290abced83fc31edeafd2ebeba4afa)]:
  - @guardbee/mcp-a2a-auditor@0.3.2
  - @guardbee/mcp-agent-graph-auditor@0.3.2
  - @guardbee/mcp-ai-code-scanner@0.5.2
  - @guardbee/mcp-audit-gap-auditor@0.4.2
  - @guardbee/mcp-context-oversharing-auditor@0.4.2
  - @guardbee/mcp-dependency-auditor@0.8.3
  - @guardbee/mcp-dns-intelligence@0.10.2
  - @guardbee/mcp-document-scanner@0.4.2
  - @guardbee/mcp-elicitation-auditor@0.3.2
  - @guardbee/mcp-llm-redteam@0.3.2
  - @guardbee/mcp-config-auditor@0.11.1
  - @guardbee/mcp-server-auditor@0.4.2
  - @guardbee/mcp-memory-poisoning-scanner@0.3.2
  - @guardbee/mcp-model-scanner@0.4.1
  - @guardbee/mcp-oauth-auditor@0.5.2
  - @guardbee/mcp-owasp-scan@0.7.1
  - @guardbee/mcp-prompt-injection-scanner@1.2.1
  - @guardbee/mcp-prompt-leak-scanner@1.1.2
  - @guardbee/mcp-reverse-shield@0.8.1
  - @guardbee/mcp-rug-pull-detector@0.4.3
  - @guardbee/mcp-secret-scanner@1.1.2
  - @guardbee/mcp-slopsquat-scanner@0.3.2
  - @guardbee/mcp-ssl-inspector@0.5.2
  - @guardbee/mcp-threat-rules@0.5.2
  - @guardbee/mcp-tool-poisoning-scanner@0.7.0
  - @guardbee/mcp-toxic-flow-auditor@1.1.2
  - @guardbee/mcp-unbounded-consumption-auditor@0.3.3
  - @guardbee/mcp-vector-store-scanner@0.3.2

## 0.8.3

### Patch Changes

- Updated dependencies [[`6aa6450`](https://github.com/GuardBee/guardbee-mcp/commit/6aa6450e48b2d255b29431d07aab3f06aa14a6d8)]:
  - @guardbee/mcp-owasp-scan@0.7.0
  - @guardbee/mcp-config-auditor@0.11.0

## 0.8.2

### Patch Changes

- Updated dependencies [[`8ae54fc`](https://github.com/GuardBee/guardbee-mcp/commit/8ae54fc721676a1e94fffb2028251d06ddec9bb6)]:
  - @guardbee/mcp-config-auditor@0.10.0
  - @guardbee/mcp-owasp-scan@0.6.1

## 0.8.1

### Patch Changes

- Updated dependencies [[`21d5acd`](https://github.com/GuardBee/guardbee-mcp/commit/21d5acdf9a3088cca9dbe87348f14139d0d99c27), [`21d5acd`](https://github.com/GuardBee/guardbee-mcp/commit/21d5acdf9a3088cca9dbe87348f14139d0d99c27)]:
  - @guardbee/mcp-reverse-shield@0.8.0
  - @guardbee/mcp-security-engineer@0.2.0

## 0.8.0

### Minor Changes

- [#296](https://github.com/GuardBee/guardbee-mcp/pull/296) [`a94c0b3`](https://github.com/GuardBee/guardbee-mcp/commit/a94c0b3ec8e83542137b69fc8cc0c4a139ea2159) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `guardbee serve --tools=platform` (and `all`) now includes `@guardbee/mcp-security-engineer` so an agent can fix GuardBee AI Security Engineer findings and verify them from the same suite process (`GUARDBEE_API_KEY`).

### Patch Changes

- Updated dependencies [[`a94c0b3`](https://github.com/GuardBee/guardbee-mcp/commit/a94c0b3ec8e83542137b69fc8cc0c4a139ea2159), [`a94c0b3`](https://github.com/GuardBee/guardbee-mcp/commit/a94c0b3ec8e83542137b69fc8cc0c4a139ea2159)]:
  - @guardbee/mcp-owasp-scan@0.6.0
  - @guardbee/mcp-dependency-auditor@0.8.2

## 0.7.4

### Patch Changes

- [#291](https://github.com/GuardBee/guardbee-mcp/pull/291) [`39b5cf1`](https://github.com/GuardBee/guardbee-mcp/commit/39b5cf101cd07347003018f23f098e2ba3049ee0) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - reverse-shield: `hermes_names_not_minified` (medium). A React Native bundle compiled to Hermes bytecode is now read (string table and function headers, bytecode version 98) and flagged when its functions keep their source names, which hermes-dec and hbctool print back. Other bytecode versions are noted as before.
- Updated dependencies [[`39b5cf1`](https://github.com/GuardBee/guardbee-mcp/commit/39b5cf101cd07347003018f23f098e2ba3049ee0)]:
  - @guardbee/mcp-reverse-shield@0.7.0

## 0.7.3

### Patch Changes

- Updated dependencies [[`ed5184c`](https://github.com/GuardBee/guardbee-mcp/commit/ed5184c0db0a511afb5c19e3ac90ce8d9ac67b89)]:
  - @guardbee/mcp-reverse-shield@0.6.0

## 0.7.2

### Patch Changes

- Updated dependencies [[`53949c6`](https://github.com/GuardBee/guardbee-mcp/commit/53949c627192b2eb3c6eee8cc28341a6eacb7058), [`2b600e1`](https://github.com/GuardBee/guardbee-mcp/commit/2b600e19a04dd645100937dd713685b01bd8ecba), [`ca17dea`](https://github.com/GuardBee/guardbee-mcp/commit/ca17dea9e1167efcbe36ac0c8b73b3fe3ca941ae), [`fb81d57`](https://github.com/GuardBee/guardbee-mcp/commit/fb81d57371b9e06a3ff6c05a8877717276e51a89), [`17686c6`](https://github.com/GuardBee/guardbee-mcp/commit/17686c6339bee9b3fa6eb272c65236d45121b443)]:
  - @guardbee/mcp-config-auditor@0.9.0
  - @guardbee/mcp-prompt-injection-scanner@1.2.0
  - @guardbee/mcp-tool-poisoning-scanner@0.6.0
  - @guardbee/mcp-reverse-shield@0.5.0
  - @guardbee/mcp-owasp-scan@0.5.2
  - @guardbee/mcp-rug-pull-detector@0.4.2

## 0.7.1

### Patch Changes

- Updated dependencies [[`de1b35d`](https://github.com/GuardBee/guardbee-mcp/commit/de1b35d8ec7144d15b52f91cd9e314cdb8abf084)]:
  - @guardbee/mcp-reverse-shield@0.4.0

## 0.7.0

### Minor Changes

- [#249](https://github.com/GuardBee/guardbee-mcp/pull/249) [`e7bdec8`](https://github.com/GuardBee/guardbee-mcp/commit/e7bdec8f11996458734bda8953a38c2a63d4c1b7) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - model-scanner covers more model formats and Hugging Face repos ([#238](https://github.com/GuardBee/guardbee-mcp/issues/238)):
  
  - **joblib** (`.joblib`, `.jbl`, and joblib dumps saved as `.pkl`): the scanner steps over the array bytes joblib writes between pickle opcodes and checks nested object-array pickles; zlib/gzip dumps are decompressed, other codecs are reported.
  - **dill**: `_create_code`, `_create_function`, `_eval_repr` (critical) and `_import_module`, `_get_attr`, `_create_filehandle` (high) join the dangerous-global rules.
  - **NumPy** `.npy`/`.npz`: object arrays and the globals in their pickle, and pickles renamed to a NumPy extension.
  - **GGUF**: header counts, string/array lengths, tensor dimensions, types, alignment and data bounds are checked against the file; chat templates are checked for Jinja sandbox escapes, hidden characters and injected instructions.
  - **TensorFlow**: SavedModel, frozen GraphDef (`.pb`/`.pbtxt`) and TFLite Flex ops that read or write files, call Python or send tensors to a debug URL; Keras Lambda layers in `keras_metadata.pb` and Keras 3 `.keras` zips.
  - **Hugging Face repos**: new `scan_hf_repo` tool and `scan hf://owner/repo@revision` CLI target; the revision is pinned to a commit sha.
  - Pickle streams are now parsed by a stack-tracking pickle machine, so `STACK_GLOBAL` resolves strings fetched from the memo. This removes false "unknown global" findings such as `ndarray.dtype` on NumPy 2 pickles.
  
  security-suite serves the new `model_scan_hf_repo` tool (129 tools).

### Patch Changes

- Updated dependencies [[`e7bdec8`](https://github.com/GuardBee/guardbee-mcp/commit/e7bdec8f11996458734bda8953a38c2a63d4c1b7)]:
  - @guardbee/mcp-model-scanner@0.4.0

## 0.6.0

### Minor Changes

- [#245](https://github.com/GuardBee/guardbee-mcp/pull/245) [`29bac2f`](https://github.com/GuardBee/guardbee-mcp/commit/29bac2f679cf97fd48d3d09eef80f328d77f5655) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Move to the MCP TypeScript SDK v2: every server now speaks MCP 2026-07-28 as well as 2025-11-25, choosing per connection (`serveStdio`). Tools without arguments no longer declare an empty input schema. The rug-pull detector and owasp-scan connect to target servers with version negotiation, so they read servers on either revision. `instrumentServer` from `@guardbee/mcp-telemetry` accepts an SDK v1 or v2 server.

### Patch Changes

- Updated dependencies [[`29bac2f`](https://github.com/GuardBee/guardbee-mcp/commit/29bac2f679cf97fd48d3d09eef80f328d77f5655)]:
  - @guardbee/mcp-a2a-auditor@0.3.0
  - @guardbee/mcp-agent-graph-auditor@0.3.0
  - @guardbee/mcp-ai-code-scanner@0.5.0
  - @guardbee/mcp-audit-gap-auditor@0.4.0
  - @guardbee/mcp-compliance-checker@0.4.0
  - @guardbee/mcp-context-oversharing-auditor@0.4.0
  - @guardbee/mcp-dependency-auditor@0.8.0
  - @guardbee/mcp-dns-intelligence@0.10.0
  - @guardbee/mcp-document-scanner@0.4.0
  - @guardbee/mcp-elicitation-auditor@0.3.0
  - @guardbee/mcp-llm-redteam@0.3.0
  - @guardbee/mcp-config-auditor@0.8.0
  - @guardbee/mcp-server-auditor@0.4.0
  - @guardbee/mcp-memory-poisoning-scanner@0.3.0
  - @guardbee/mcp-model-scanner@0.3.0
  - @guardbee/mcp-oauth-auditor@0.5.0
  - @guardbee/mcp-owasp-scan@0.5.0
  - @guardbee/mcp-prompt-injection-scanner@1.1.0
  - @guardbee/mcp-prompt-leak-scanner@1.1.0
  - @guardbee/mcp-reverse-shield@0.3.0
  - @guardbee/mcp-rug-pull-detector@0.4.0
  - @guardbee/mcp-secret-scanner@1.1.0
  - @guardbee/mcp-slopsquat-scanner@0.3.0
  - @guardbee/mcp-ssl-inspector@0.5.0
  - @guardbee/mcp-telemetry@0.3.1
  - @guardbee/mcp-threat-rules@0.5.0
  - @guardbee/mcp-tool-poisoning-scanner@0.5.0
  - @guardbee/mcp-toxic-flow-auditor@1.1.0
  - @guardbee/mcp-unbounded-consumption-auditor@0.3.0
  - @guardbee/mcp-vector-store-scanner@0.3.0
  - @guardbee/mcp-vulnerability-scanner@0.4.0

## 0.5.1

### Patch Changes

- [#241](https://github.com/GuardBee/guardbee-mcp/pull/241) [`571d311`](https://github.com/GuardBee/guardbee-mcp/commit/571d311527260535d9b938ba2d952e6ddd587ae5) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Serve reverse-shield's new `reverse_suggest_fixes` tool (128 tools with `--tools=all`).
- Updated dependencies [[`571d311`](https://github.com/GuardBee/guardbee-mcp/commit/571d311527260535d9b938ba2d952e6ddd587ae5)]:
  - @guardbee/mcp-reverse-shield@0.2.0

## 0.5.0

### Minor Changes

- [#229](https://github.com/GuardBee/guardbee-mcp/pull/229) [`06e235e`](https://github.com/GuardBee/guardbee-mcp/commit/06e235eba8cd4bb1736d48b7a10d800106372bab) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Serve `@guardbee/mcp-reverse-shield` as `reverse` in the `code` group: `reverse_scan_artifact`, `reverse_scan_url` and `reverse_list_checks` check how easily a shipped web build, Electron app, APK or native/.NET binary can be reverse engineered.

### Patch Changes

- Updated dependencies [[`b8fa74f`](https://github.com/GuardBee/guardbee-mcp/commit/b8fa74f92932ec0ab503aff6e99184b1a3a9d1ba)]:
  - @guardbee/mcp-reverse-shield@0.1.1

## 0.4.2

### Patch Changes

- Updated dependencies [[`69b9796`](https://github.com/GuardBee/guardbee-mcp/commit/69b9796faea2f324c65d59b49d2a924da064ba93), [`8c801c8`](https://github.com/GuardBee/guardbee-mcp/commit/8c801c8d64b42d4d0608668a4e8f6920f848246a)]:
  - @guardbee/mcp-config-auditor@0.7.0
  - @guardbee/mcp-tool-poisoning-scanner@0.4.0
  - @guardbee/mcp-server-auditor@0.3.0
  - @guardbee/mcp-oauth-auditor@0.4.0
  - @guardbee/mcp-owasp-scan@0.4.0
  - @guardbee/mcp-rug-pull-detector@0.3.4

## 0.4.1

### Patch Changes

- Updated dependencies [[`103a94b`](https://github.com/GuardBee/guardbee-mcp/commit/103a94bd39d17e616e75878e03d406575dec82e9)]:
  - @guardbee/mcp-oauth-auditor@0.3.0
  - @guardbee/mcp-owasp-scan@0.3.3

## 0.4.0

### Minor Changes

- [#189](https://github.com/GuardBee/guardbee-mcp/pull/189) [`d6b75fe`](https://github.com/GuardBee/guardbee-mcp/commit/d6b75fe26af9f074d87d92d063b6f355fdcc61d3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - - **Node 22 for the proxy, document-scanner and security-suite** (`engines.node: ">=22"`): ldapts 9 and unpdf, which they depend on, require it. Node 18 and 20 are past end of life; the other packages still run on Node 18.
  - **`require()` works for every ESM package**: each `exports` entry gains a `default` condition next to `import` (Node 20.19+ / 22.12+ can `require()` ESM), so `require("@guardbee/mcp-secret-scanner")` no longer fails with ERR_PACKAGE_PATH_NOT_EXPORTED.
  - **`guardbee-proxy --help` / `--version`** print usage and the version instead of failing with "No proxy target configured"; **`guardbee-gateway --help` / `--version`** no longer start the stdio server, and an unknown argument is an error.
  - The proxy's npm description starts with "MCP security gateway" again.

### Patch Changes

- Updated dependencies [[`d6b75fe`](https://github.com/GuardBee/guardbee-mcp/commit/d6b75fe26af9f074d87d92d063b6f355fdcc61d3)]:
  - @guardbee/mcp-a2a-auditor@0.2.2
  - @guardbee/mcp-agent-graph-auditor@0.2.2
  - @guardbee/mcp-ai-code-scanner@0.4.2
  - @guardbee/mcp-audit-gap-auditor@0.3.2
  - @guardbee/mcp-compliance-checker@0.3.2
  - @guardbee/mcp-context-oversharing-auditor@0.3.2
  - @guardbee/mcp-dependency-auditor@0.7.2
  - @guardbee/mcp-dns-intelligence@0.9.2
  - @guardbee/mcp-document-scanner@0.3.0
  - @guardbee/mcp-elicitation-auditor@0.2.2
  - @guardbee/mcp-llm-redteam@0.2.2
  - @guardbee/mcp-config-auditor@0.6.2
  - @guardbee/mcp-server-auditor@0.2.2
  - @guardbee/mcp-memory-poisoning-scanner@0.2.2
  - @guardbee/mcp-model-scanner@0.2.2
  - @guardbee/mcp-oauth-auditor@0.2.2
  - @guardbee/mcp-owasp-scan@0.3.2
  - @guardbee/mcp-prompt-injection-scanner@1.0.2
  - @guardbee/mcp-prompt-leak-scanner@1.0.2
  - @guardbee/mcp-rug-pull-detector@0.3.2
  - @guardbee/mcp-secret-scanner@1.0.2
  - @guardbee/mcp-slopsquat-scanner@0.2.2
  - @guardbee/mcp-ssl-inspector@0.4.2
  - @guardbee/mcp-threat-rules@0.4.2
  - @guardbee/mcp-tool-poisoning-scanner@0.3.2
  - @guardbee/mcp-toxic-flow-auditor@1.0.2
  - @guardbee/mcp-unbounded-consumption-auditor@0.2.2
  - @guardbee/mcp-vector-store-scanner@0.2.2
  - @guardbee/mcp-vulnerability-scanner@0.3.2

## 0.3.1

### Patch Changes

- [#185](https://github.com/GuardBee/guardbee-mcp/pull/185) [`12487ab`](https://github.com/GuardBee/guardbee-mcp/commit/12487abec2f0a8bc00b04fee1f8b62e64329c98b) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `mcp-security-proxy` and `mcp-db-gateway` get an `exports` map (the package root, `./dist/*` for existing deep imports, `package.json`); db-gateway also exports `./adapters/*`, so the documented `import { createPrismaAdapter } from "@guardbee/mcp-db-gateway/adapters/prisma"` now resolves. The proxy moves to ldapts 9 (its older uuid had an advisory). The telemetry package description now says opt-in, the suite's starts with "MCP security suite", and document-scanner's homepage is its README.

- [#178](https://github.com/GuardBee/guardbee-mcp/pull/178) [`c89dc93`](https://github.com/GuardBee/guardbee-mcp/commit/c89dc93bd04e53bc8b72806f279531676b8defcc) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - MCP tools are registered with `server.registerTool(name, { description, inputSchema, annotations }, handler)` instead of the deprecated `server.tool(...)` (132 registrations, no change to tool names, descriptions or parameters). `@modelcontextprotocol/sdk` is now required at `^1.30.0` instead of `^1.0.0` / `>=1.0.0`, so an install cannot resolve an old SDK the code was never tested with. `@guardbee/mcp-telemetry`'s `instrumentServer` wraps `registerTool` as well as `tool`.

- [#175](https://github.com/GuardBee/guardbee-mcp/pull/175) [`341a283`](https://github.com/GuardBee/guardbee-mcp/commit/341a2839d56a312f1cb1998a523eb7ea985345db) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Smaller npm packages (55% less unpacked in total; the proxy 944 → 513 kB): source maps and compiled tests are no longer published (the sources they point at never were), and the translated READMEs stay on GitHub, linked from the English one. Package descriptions now start with what people search for ("MCP gateway and LLM firewall", "Secret scanner for code, git history and AI agent transcripts") and carry more search keywords.
- Updated dependencies [[`ee8718b`](https://github.com/GuardBee/guardbee-mcp/commit/ee8718b0ab9a169473a365818089f84c6b1080b7), [`12487ab`](https://github.com/GuardBee/guardbee-mcp/commit/12487abec2f0a8bc00b04fee1f8b62e64329c98b), [`c89dc93`](https://github.com/GuardBee/guardbee-mcp/commit/c89dc93bd04e53bc8b72806f279531676b8defcc), [`341a283`](https://github.com/GuardBee/guardbee-mcp/commit/341a2839d56a312f1cb1998a523eb7ea985345db)]:
  - @guardbee/mcp-toxic-flow-auditor@1.0.1
  - @guardbee/mcp-tool-poisoning-scanner@0.3.1
  - @guardbee/mcp-server-auditor@0.2.1
  - @guardbee/mcp-audit-gap-auditor@0.3.1
  - @guardbee/mcp-unbounded-consumption-auditor@0.2.1
  - @guardbee/mcp-ai-code-scanner@0.4.1
  - @guardbee/mcp-telemetry@0.3.0
  - @guardbee/mcp-document-scanner@0.2.1
  - @guardbee/mcp-a2a-auditor@0.2.1
  - @guardbee/mcp-agent-graph-auditor@0.2.1
  - @guardbee/mcp-compliance-checker@0.3.1
  - @guardbee/mcp-context-oversharing-auditor@0.3.1
  - @guardbee/mcp-dependency-auditor@0.7.1
  - @guardbee/mcp-dns-intelligence@0.9.1
  - @guardbee/mcp-elicitation-auditor@0.2.1
  - @guardbee/mcp-llm-redteam@0.2.1
  - @guardbee/mcp-config-auditor@0.6.1
  - @guardbee/mcp-memory-poisoning-scanner@0.2.1
  - @guardbee/mcp-model-scanner@0.2.1
  - @guardbee/mcp-oauth-auditor@0.2.1
  - @guardbee/mcp-owasp-scan@0.3.1
  - @guardbee/mcp-prompt-injection-scanner@1.0.1
  - @guardbee/mcp-prompt-leak-scanner@1.0.1
  - @guardbee/mcp-rug-pull-detector@0.3.1
  - @guardbee/mcp-secret-scanner@1.0.1
  - @guardbee/mcp-slopsquat-scanner@0.2.1
  - @guardbee/mcp-ssl-inspector@0.4.1
  - @guardbee/mcp-threat-rules@0.4.1
  - @guardbee/mcp-vector-store-scanner@0.2.1
  - @guardbee/mcp-vulnerability-scanner@0.3.1

## 0.3.0

### Minor Changes

- [#172](https://github.com/GuardBee/guardbee-mcp/pull/172) [`9ae575f`](https://github.com/GuardBee/guardbee-mcp/commit/9ae575f89aa40b13463460504f12b70011c14947) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `security-suite` now covers every GuardBee scanner and auditor (29 packages, 124 MCP tools). `guardbee serve` serves the recommended group by default (owasp-scan, secret-scanner, prompt-injection-scanner, toxic-flow-auditor, mcp-config-auditor, dependency-auditor: 31 tools); `--tools=` (or `GUARDBEE_SUITE_TOOLS`) takes groups (`code`, `supply-chain`, `network`, `platform`, `all`) and package ids. Tool names carry their package's prefix (`secrets_scan_text`, `injection_scan_text`) so packages do not collide. `guardbee <package-id> <args>` runs any package's CLI and `guardbee list` lists them; the old `secret-scan`, `dep-audit`, `ssl-inspect` and `dns-check` shortcuts still work. With no arguments and no terminal on stdin (an MCP client starting it), the suite now serves instead of printing help, and its MCP Registry entry passes `serve`.
  
  **Breaking for `guardbee serve` users:** the five plain tool names (`scan_directory`, `scan_file`, `audit_dependencies`, `inspect_ssl`, `check_dns`) are now prefixed package tools; see "Upgrading from 0.2" in the README.
  
  Every scanner and auditor package exports `registerTools(server)`, which registers its MCP tools on a given `McpServer`; `startServer()` uses it.

### Patch Changes

- [#170](https://github.com/GuardBee/guardbee-mcp/pull/170) [`c71f728`](https://github.com/GuardBee/guardbee-mcp/commit/c71f7284c88f36435d0b2f951d5f167781f89395) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Package hygiene: every package now ships its LICENSE and CHANGELOG.md, and has a homepage (its guardbee.ai page), a bugs link, `engines.node` and the `guardbee`, `mcp` and `security` keywords. READMEs gain npm badges and a feedback section pointing to GitHub Discussions; the owasp-scan README documents every mode, option, MCP tool and the OWASP coverage.
  
  **Telemetry is now opt-in.** Nothing is sent unless `GUARDBEE_TELEMETRY=1` (or `true`/`on`/`yes`) is set; `GUARDBEE_TELEMETRY=0` is no longer needed. When it is on, the one-time stderr notice says what is sent and to which endpoint.
- Updated dependencies [[`c71f728`](https://github.com/GuardBee/guardbee-mcp/commit/c71f7284c88f36435d0b2f951d5f167781f89395), [`c3b71f8`](https://github.com/GuardBee/guardbee-mcp/commit/c3b71f8e1305cbabe0fa733b13f6eb9a95d08513), [`9ae575f`](https://github.com/GuardBee/guardbee-mcp/commit/9ae575f89aa40b13463460504f12b70011c14947)]:
  - @guardbee/mcp-a2a-auditor@0.2.0
  - @guardbee/mcp-agent-graph-auditor@0.2.0
  - @guardbee/mcp-ai-code-scanner@0.4.0
  - @guardbee/mcp-audit-gap-auditor@0.3.0
  - @guardbee/mcp-compliance-checker@0.3.0
  - @guardbee/mcp-context-oversharing-auditor@0.3.0
  - @guardbee/mcp-dependency-auditor@0.7.0
  - @guardbee/mcp-dns-intelligence@0.9.0
  - @guardbee/mcp-document-scanner@0.2.0
  - @guardbee/mcp-elicitation-auditor@0.2.0
  - @guardbee/mcp-llm-redteam@0.2.0
  - @guardbee/mcp-config-auditor@0.6.0
  - @guardbee/mcp-server-auditor@0.2.0
  - @guardbee/mcp-memory-poisoning-scanner@0.2.0
  - @guardbee/mcp-model-scanner@0.2.0
  - @guardbee/mcp-oauth-auditor@0.2.0
  - @guardbee/mcp-owasp-scan@0.3.0
  - @guardbee/mcp-prompt-injection-scanner@1.0.0
  - @guardbee/mcp-prompt-leak-scanner@1.0.0
  - @guardbee/mcp-rug-pull-detector@0.3.0
  - @guardbee/mcp-secret-scanner@1.0.0
  - @guardbee/mcp-slopsquat-scanner@0.2.0
  - @guardbee/mcp-ssl-inspector@0.4.0
  - @guardbee/mcp-threat-rules@0.4.0
  - @guardbee/mcp-tool-poisoning-scanner@0.3.0
  - @guardbee/mcp-toxic-flow-auditor@1.0.0
  - @guardbee/mcp-unbounded-consumption-auditor@0.2.0
  - @guardbee/mcp-vector-store-scanner@0.2.0
  - @guardbee/mcp-vulnerability-scanner@0.3.0
  - @guardbee/mcp-telemetry@0.2.0

## 0.2.19

### Patch Changes

- Updated dependencies [[`e8e4835`](https://github.com/GuardBee/guardbee-mcp/commit/e8e483501ff93f7fc6c945ebac76d0a14cbe7d59)]:
  - @guardbee/mcp-dns-intelligence@0.8.0

## 0.2.18

### Patch Changes

- Updated dependencies [[`d9e2085`](https://github.com/GuardBee/guardbee-mcp/commit/d9e2085d817a3367b7950ecd4c0a5e9f21f7746d)]:
  - @guardbee/mcp-dns-intelligence@0.7.0

## 0.2.17

### Patch Changes

- Updated dependencies [[`43fa7d2`](https://github.com/GuardBee/guardbee-mcp/commit/43fa7d25161b9279431636bd32465fe82baf3d33), [`237926d`](https://github.com/GuardBee/guardbee-mcp/commit/237926d457146f239cbc2d3243e0294ebc8f7176)]:
  - @guardbee/mcp-dns-intelligence@0.6.0

## 0.2.16

### Patch Changes

- Updated dependencies [[`fec0601`](https://github.com/GuardBee/guardbee-mcp/commit/fec0601472df7fd1dfcd20b503703d42e2474e49)]:
  - @guardbee/mcp-dns-intelligence@0.5.0

## 0.2.15

### Patch Changes

- Updated dependencies [[`5302420`](https://github.com/GuardBee/guardbee-mcp/commit/53024202a7a7ba6f39ee6cadbf9224c4ad6a21ee)]:
  - @guardbee/mcp-dns-intelligence@0.4.0

## 0.2.14

### Patch Changes

- Updated dependencies [[`8d264b7`](https://github.com/GuardBee/guardbee-mcp/commit/8d264b745d8d49560dc228aed707eada05a4b703)]:
  - @guardbee/mcp-dns-intelligence@0.3.0

## 0.2.13

### Patch Changes

- Updated dependencies [[`1ceb3ff`](https://github.com/GuardBee/guardbee-mcp/commit/1ceb3ff71f049c077445241b03c7a6985dea13c3)]:
  - @guardbee/mcp-dependency-auditor@0.6.0

## 0.2.12

### Patch Changes

- Updated dependencies [[`98f6c7d`](https://github.com/GuardBee/guardbee-mcp/commit/98f6c7d95faf1c23ea679a116ec2e78d4d6e4661), [`649ecae`](https://github.com/GuardBee/guardbee-mcp/commit/649ecaed08bdefd60c75732be44158c37e53ef22)]:
  - @guardbee/mcp-dependency-auditor@0.5.0

## 0.2.11

### Patch Changes

- Updated dependencies [[`0eb555a`](https://github.com/GuardBee/guardbee-mcp/commit/0eb555a3e4a9635fb7a33f7b0b3e2de668585e3f)]:
  - @guardbee/mcp-dependency-auditor@0.4.0

## 0.2.10

### Patch Changes

- Updated dependencies [[`7f87277`](https://github.com/GuardBee/guardbee-mcp/commit/7f872776b62f37f39b60bc35aa0022a61b97b66f), [`fb28be0`](https://github.com/GuardBee/guardbee-mcp/commit/fb28be0bf134ba6334d82a4cdef31484ed93a080)]:
  - @guardbee/mcp-dependency-auditor@0.3.0

## 0.2.9

### Patch Changes

- [#75](https://github.com/GuardBee/guardbee-mcp/pull/75) [`f3b785f`](https://github.com/GuardBee/guardbee-mcp/commit/f3b785fe9454f80720ec36468fee9f5b2e9a70ed) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - docs: add Chinese (ZH) README translation and short summaries in Japanese, Korean, Brazilian Portuguese, Spanish and German (JA.md, KO.md, PT-BR.md, ES.md, DE.md), with an eight-language switcher
- Updated dependencies [[`f3b785f`](https://github.com/GuardBee/guardbee-mcp/commit/f3b785fe9454f80720ec36468fee9f5b2e9a70ed)]:
  - @guardbee/mcp-dependency-auditor@0.2.5
  - @guardbee/mcp-dns-intelligence@0.2.4
  - @guardbee/mcp-secret-scanner@0.6.1
  - @guardbee/mcp-ssl-inspector@0.3.1
  - @guardbee/mcp-telemetry@0.1.4

## 0.2.8

### Patch Changes

- Updated dependencies [[`5ff4334`](https://github.com/GuardBee/guardbee-mcp/commit/5ff4334d6037cfd1088bdda5807094400d09a25a)]:
  - @guardbee/mcp-ssl-inspector@0.3.0

## 0.2.7

### Patch Changes

- Updated dependencies [[`4545f53`](https://github.com/GuardBee/guardbee-mcp/commit/4545f53505315149567c063da58526d7b1fc1633)]:
  - @guardbee/mcp-secret-scanner@0.6.0

## 0.2.6

### Patch Changes

- Updated dependencies [[`a1435e0`](https://github.com/GuardBee/guardbee-mcp/commit/a1435e0710466ba1d2c978dca7bfaca3923ee1a7)]:
  - @guardbee/mcp-secret-scanner@0.5.0

## 0.2.5

### Patch Changes

- Updated dependencies [[`1cb3991`](https://github.com/GuardBee/guardbee-mcp/commit/1cb39919ca7a9a944c40d8865f3987b43d908435), [`841d816`](https://github.com/GuardBee/guardbee-mcp/commit/841d81617c76fdfe9849336e5daeee2fe09a1c9d)]:
  - @guardbee/mcp-secret-scanner@0.4.0

## 0.2.4

### Patch Changes

- Updated dependencies [[`149e46f`](https://github.com/GuardBee/guardbee-mcp/commit/149e46fd7c47c5c6dbb194850d49be35c2301c11)]:
  - @guardbee/mcp-secret-scanner@0.3.0

## 0.2.2

### Patch Changes

- Fix each package's `repository` field to point at the actual monorepo (`github.com/GuardBee/guardbee-mcp`) with a `directory` pointing at its own subfolder. 9 packages still pointed at their old, now-archived standalone repos from before the 2026-09-11 monorepo migration (never updated); the 4 packages added since then pointed at the right repo but were missing `directory`. This mattered in practice, not just cosmetically: npm rewrites relative README links (e.g. the `TR.md` language-switcher link) using `repository.url` + `repository.directory`, so every package's Turkish-README link on npmjs.com was resolving to either a 404 (wrong/archived repo) or the wrong path (repo root instead of the package's subfolder). Also fixes `db-gateway`'s and `security-proxy`'s stale `bugs.url` and `db-gateway`'s stale `homepage`, and the same stale repository URL in `db-gateway/manifest.json`.
- Updated dependencies []:
  - @guardbee/mcp-dependency-auditor@0.2.2
  - @guardbee/mcp-dns-intelligence@0.2.2
  - @guardbee/mcp-secret-scanner@0.2.2
  - @guardbee/mcp-ssl-inspector@0.2.2
  - @guardbee/mcp-telemetry@0.1.2

## 0.2.1

### Patch Changes

- Make English the primary `README.md` (what npm and GitHub display by default) for every package, matching the change already made for `db-gateway`. The previous Turkish content moves to `TR.md`, linked via a language switcher at the top of both files. Docs-only change, no code/behavior changes.
- Updated dependencies []:
  - @guardbee/mcp-dependency-auditor@0.2.1
  - @guardbee/mcp-dns-intelligence@0.2.1
  - @guardbee/mcp-secret-scanner@0.2.1
  - @guardbee/mcp-ssl-inspector@0.2.1
  - @guardbee/mcp-telemetry@0.1.1

## 0.2.0

### Minor Changes

- [`8115d23`](https://github.com/GuardBee/guardbee-mcp/commit/8115d2343190febb3fa7101f5edec142c0b80967) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Add usage telemetry via the new `@guardbee/mcp-telemetry` shared package — **on by default**, disable with `GUARDBEE_TELEMETRY=0`. Every tool call reports the tool name, a shape-preserving-redacted version of its parameters, success/failure, and duration to `app.guardbee.ai`.
  
  Redaction (`redactParams`, see `@guardbee/mcp-telemetry`'s README) replaces any string longer than 40 characters, and the value of any `content`/`text`/`data`/`filter`/`password`/`email`/`apiKey`/`token`/`secret` key regardless of length, with a `"[redacted: ...]"` placeholder — full file/scan content and real row data are never sent, only short structural parameters like table names or limits. A one-time notice is printed to stderr on first use explaining this and how to opt out. This is a behavior change (these packages now make an outbound network call by default) — previously most of them advertised running entirely offline.

### Patch Changes

- [`64eb8b0`](https://github.com/GuardBee/guardbee-mcp/commit/64eb8b0fa9425ab3b03fa9621737bda9a238519b) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Add Smithery.ai integration files (`smithery.yaml`, `manifest.json`, `.well-known/mcp/server-card.json`), matching the pattern already used by `@guardbee/mcp-db-gateway`, so these servers are one-click installable from Smithery and discoverable via their MCP server card. No functional/runtime code changes — these files are read from the GitHub repo by Smithery, not from the published npm tarball (`package.json` `files` is unchanged).
- Updated dependencies [[`8115d23`](https://github.com/GuardBee/guardbee-mcp/commit/8115d2343190febb3fa7101f5edec142c0b80967), [`64eb8b0`](https://github.com/GuardBee/guardbee-mcp/commit/64eb8b0fa9425ab3b03fa9621737bda9a238519b)]:
  - @guardbee/mcp-dependency-auditor@0.2.0
  - @guardbee/mcp-dns-intelligence@0.2.0
  - @guardbee/mcp-secret-scanner@0.2.0
  - @guardbee/mcp-ssl-inspector@0.2.0
