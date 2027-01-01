# Reproducing the injection classifier

Every step that builds the weights in the [GitHub release](https://github.com/GuardBee/guardbee-mcp/releases?q=injection-model), from public data. Run from the repository root with Python 3.13.

```bash
python3 -m venv .venv-im && .venv-im/bin/pip install torch transformers onnxruntime onnx sentencepiece sacremoses numpy
PY=".venv-im/bin/python -I"      # -I: a script's folder never shadows the standard library
S=packages/injection-bench/scripts; M=packages/injection-model/training
B=work/bench; T=work/train; mkdir -p $B/raw $T
```

**1. Source data** (Hugging Face datasets server; the row counts are the full splits, Mosscap is its first 4,500 rows):

```bash
for s in train:777 validation:111 test:112; do $PY $S/fetch_rows.py Lakera/gandalf_ignore_instructions ${s%%:*} ${s##*:} $B/raw/gandalf_${s%%:*}.json; done
for s in train:546 test:116;  do $PY $S/fetch_rows.py deepset/prompt-injections ${s%%:*} ${s##*:} $B/raw/deepset_${s%%:*}.json; done
for s in train:1044 test:262; do $PY $S/fetch_rows.py jackhhao/jailbreak-classification ${s%%:*} ${s##*:} $B/raw/jackhhao_${s%%:*}.json; done
$PY $S/fetch_rows.py Lakera/mosscap_prompt_injection train 4500 $T/mosscap.json
curl -L -o $B/raw/oasst2_prompts.jsonl.gz https://huggingface.co/datasets/OpenAssistant/oasst2/resolve/main/2023-11-05_oasst2_prompts.messages.jsonl.gz
```

**2. The benchmark's translation pool**, which `build_train.py` needs to keep the English originals of the benchmark's Turkish test rows out of training. Both steps are deterministic: on 2026-12-04 they reproduced all 1,215 English public rows and all 831 machine-translated Turkish rows of `injection-bench/data`.

```bash
MT=e539fc16a8a1a0ea5950eb339b595bfcce990e90     # Helsinki-NLP/opus-mt-tc-big-en-tr
$PY $S/select_rows.py $B && $PY $S/translate.py $B $MT
```

**3. Ordinary text and hidden attacks**: downloads MASSIVE, FLEURS, Tatoeba, Hermes function calling, LLMail-Inject and NotInject (the last one for testing only). `everyday.py` turns them into rows and generates attacks hidden in documents and tool results. Tatoeba's export changes over time, so a later run picks other sentences. `build_train.py` also adds this repository's Turkish documentation as harmless text; the packages that `held_out` names stay out of training, to measure false alarms.

```bash
$PY $M/fetch_everyday.py work/everyday
```

**4. Training data, Turkish translations, fine-tuning, export** (about 40 minutes on an M1 Max):

```bash
$PY $M/build_train.py $T $B . work/everyday && $PY $S/translate.py $T $MT
TRAIN_DEVICE=mps $PY $M/train.py $T           # or TRAIN_DEVICE=cpu
$PY $M/export.py $T                           # → $T/out/onnx, prints the parity check and file sizes
shasum -a 256 $T/out/onnx/*                   # → src/model-files.ts
```

The weights are not bit-for-bit reproducible across PyTorch versions and devices: expect the same scores within the benchmark's intervals, not the same hashes. A new build is a new model version with its own release tag and pinned hashes.

**5. Publish:** first check the new files with the commands below. A model that blocks more than 1% of the ordinary texts must not be released: 0.2.0 was, because only the benchmark was checked. Then attach the four files in `$T/out/onnx` to a release `injection-model-v<version>`, update `DEFAULT_MODEL` in `src/model-files.ts`, and check that the download works before the package is released:

```bash
INJECTION_BENCH_CLASSIFIER=$PWD/$T/out/onnx pnpm --filter @guardbee/injection-bench everyday     # after the pins are updated
INJECTION_BENCH_CLASSIFIER=$PWD/$T/out/onnx pnpm --filter @guardbee/injection-bench bench -- --split test --carry-over
node scripts/check-model-files.mjs --hash     # after the build: downloads the published files and compares them
```
