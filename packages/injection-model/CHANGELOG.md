# @guardbee/injection-model

## 0.4.1

### Patch Changes

- [#470](https://github.com/GuardBee/guardbee-mcp/pull/470) [`c53c484`](https://github.com/GuardBee/guardbee-mcp/commit/c53c484309c7df706adc524bbcdbd1b56201ecea) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - README: the model on Hugging Face is now called `Guardbee/prompt-injection-detector`. Old links redirect.

## 0.4.0

### Minor Changes

- [#465](https://github.com/GuardBee/guardbee-mcp/pull/465) [`64b342c`](https://github.com/GuardBee/guardbee-mcp/commit/64b342c31975d0726a47e5944ea496fb8d35f6ad) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - New model, `injection-classifier-tr-en@0.4.0`: it catches twice as many of the attacks hidden in documents and tool results, 40 of 60 in a new test (0.3.0: 19). With GuardBee's rules it catches 90.3% of the direct attacks in Turkish and 89.0% in English (0.3.0: 88.2% and 85.6%). False alarms in that test rise to 0.7% and 2.0% (0.0% and 1.0%). The download grows to about 157 MB. Run `guardbee-injection-model download` again after the update.

### Patch Changes

- [#462](https://github.com/GuardBee/guardbee-mcp/pull/462) [`3c53cf7`](https://github.com/GuardBee/guardbee-mcp/commit/3c53cf7d853261314a9a99816479c673f549b63c) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - README: links to the browser demo of the injection model and to our post on what it catches and misses.

## 0.3.0

### Minor Changes

- [#452](https://github.com/GuardBee/guardbee-mcp/pull/452) [`d56ab6f`](https://github.com/GuardBee/guardbee-mcp/commit/d56ab6fde28f41798dea13c8c921ff14ead6b789) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - New model, `injection-classifier-tr-en@0.3.0`: it no longer takes short, ordinary texts for attacks. In our test it blocks 1 of 454 tool arguments, short sentences, JSON and log lines (0.2.0: 72%). It catches 53% of the attacks hidden in documents and tool results (0.2.0: 10%), and with GuardBee's rules 88.2% of the direct attacks in Turkish and 85.6% in English. Run `guardbee-injection-model download` again after the update.

## 0.2.1

### Patch Changes

- [#450](https://github.com/GuardBee/guardbee-mcp/pull/450) [`578b020`](https://github.com/GuardBee/guardbee-mcp/commit/578b020e84b506aa097684d0319e439bae43a006) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - README: known problem. The 0.2.0 model takes many short, ordinary texts (tool arguments, file names, everyday sentences) for attacks. Use it only for warnings (`blockAt: 1`) until the next version.

## 0.2.0

### Minor Changes

- [#448](https://github.com/GuardBee/guardbee-mcp/pull/448) [`b1d10fb`](https://github.com/GuardBee/guardbee-mcp/commit/b1d10fbd90cc9079a97ce12bafc48aed770571c8) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - `guardbee-injection-model download` works. The model files of 0.1.x were never uploaded, so the download failed with HTTP 404. This version comes with a newly trained model, `injection-classifier-tr-en@0.2.0`. With GuardBee's rules it catches 86.8% of the Turkish and 85.0% of the English attacks in our test, with 2.8% and 3.4% false alarms.

## 0.1.1

### Patch Changes

- [#419](https://github.com/GuardBee/guardbee-mcp/pull/419) [`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Rewritten README (English and Turkish): what the package does in plain words, how to install it, an example with real output, what it connects to, reads and changes, and its limits.
- Updated dependencies [[`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3), [`a2942a9`](https://github.com/GuardBee/guardbee-mcp/commit/a2942a9eec0f5d1d328886f5d5d26303803237a3)]:
  - @guardbee/guard-core@1.13.2

## 0.1.0

### Minor Changes

- [#277](https://github.com/GuardBee/guardbee-mcp/pull/277) [`2b600e1`](https://github.com/GuardBee/guardbee-mcp/commit/2b600e19a04dd645100937dd713685b01bd8ecba) Thanks [@4hmetuyar](https://github.com/4hmetuyar)! - Optional local prompt-injection classifier for Turkish and English. `@guardbee/injection-model` is a fine-tuned multilingual-e5-small, shipped as int8 ONNX and pinned by SHA-256; it runs offline on CPU, in-process or as a sidecar. guard-core adds the `InjectionClassifier` interface and `combineWithClassifier`, so the rules stay authoritative. The proxy gets a `classifier:` section (tool arguments, results, resources, LLM gateway prompts; warnAt/blockAt, timeoutMs, onError), and audit events carry `classifier: { model, score, latencyMs }`. The prompt-injection scanner gets `--classifier`, with the score in SARIF. On injection-bench's held-out split, rules + classifier score F1 93.7 in Turkish and 91.6 in English (rules alone: 28.6 / 20.4), at about 8 ms per text.

### Patch Changes

- Updated dependencies [[`2b600e1`](https://github.com/GuardBee/guardbee-mcp/commit/2b600e19a04dd645100937dd713685b01bd8ecba), [`ca17dea`](https://github.com/GuardBee/guardbee-mcp/commit/ca17dea9e1167efcbe36ac0c8b73b3fe3ca941ae), [`fb81d57`](https://github.com/GuardBee/guardbee-mcp/commit/fb81d57371b9e06a3ff6c05a8877717276e51a89)]:
  - @guardbee/guard-core@1.5.0
