# Policy simulation

`guardbee-proxy simulate` answers one question before a policy change ships: what would this policy have done to the traffic the gateway actually saw? It replays the gateway's audit log through the gateway's own decision code, once under the policy in force and once under the candidate, and reports every call whose decision changes.

## Why

A gateway policy is security code. A rule that is one glob too wide refuses calls people depend on; one that is too narrow lets through what it was written to stop. Reading the YAML diff does not show either. The audit log already holds the calls that matter, so the simulator replays them:

- A reviewer sees which tools, rules and sessions a change touches, with real examples, before it is merged.
- CI fails the pull request when the change opens something up: a call that was refused goes out, or an approval is no longer asked.
- The report says how much of it is certain. Where the log does not hold an input a rule needs, the change is reported as possible, never guessed.

Nothing leaves the machine. The simulator calls no upstream server, no LLM judge, no classifier and no person. It reads no `${VAR}` and no secret from the policy files, so it runs in CI without the gateway's credentials.

## Quick start

```bash
guardbee-proxy simulate ./guardbee-audit.jsonl --policy candidate.yaml --baseline guardbee-proxy.yaml --days 14
```

- `--policy` is the candidate: a full `guardbee-proxy.yaml`, a YAML or JSON file with only the policy fields, or the dashboard's policy API answer.
- `--baseline` is the policy the log was written under. Without it the simulator looks where the gateway does: `--config`, `GUARDBEE_PROXY_CONFIG`, then `./guardbee-proxy.yaml`. Pass the full `guardbee-proxy.yaml` when the gateway runs a judge or a classifier: their thresholds decide calls too, and a file with only the policy fields does not carry them. `--baseline recorded` compares the candidate with the decisions in the log instead, with the limits [described below](#--baseline-recorded).
- `--days`, or `--from` and `--to`, pick the period. Without them the whole log is replayed.

To see it run end to end, with a real gateway writing the log first, use the [demo](../examples/policy-simulation/README.md).

## A real report

This is the demo's output for a candidate that drops a rule against deleting customers and turns the taint check off. It was produced by `node examples/policy-simulation/run.mjs` against a log the gateway wrote; the table of totals and the notes are cut. Timestamps and session ids differ on every run.

```text
$ guardbee-proxy simulate audit.jsonl --policy looser.yaml --baseline guardbee-proxy.yaml

Policy simulation: looser.yaml vs guardbee-proxy.yaml

Period    2026-12-09T13:45:50Z → 2026-12-09T13:45:50Z
Log       22 events · 11 calls · 4 sessions · 1 gateway process · hash chain intact
Baseline  100% of 11 logged decisions reproduced
Coverage  100% exact · 0% partial · 0% unknown

Newly allowed
  crm__delete_customer  rule no-deletes  2 calls · 1 session
    was  denied by rule no-deletes
    now  allowed by default
    exact: the log holds every input this decision needs · 1 call after an earlier change in the session: counterfactual
    2026-12-09T13:45:50Z  session dd2584f4-6d…  line 16
    2026-12-09T13:45:50Z  session dd2584f4-6d…  line 17

Warning removed
  crm__send_email  rule default  1 call · 1 session
    was  allowed by default, with a warning
    now  allowed by default
    exact: the log holds every input this decision needs
    2026-12-09T13:45:50Z  session 2ab64e1e-cc…  line 5

Gate      FAILED  fail on newly-allowed, approval-removed, block-to-approval, masking-removed, exact changes: 2 newly allowed
```

The report reads top down:

1. **Summary.** The period, the log with its hash chain, how well the baseline reproduces the log, and coverage.
2. **Totals.** Calls per kind of change, exact and possible.
3. **Changes.** For each kind, the tools and rules involved, how many calls, sessions and users, what the call got before and what it gets now, whether the change is exact or possible and why, and the first calls with their log line.
4. **Notes.** What this run could not simulate.
5. **Gate.** Passed or failed, and on what.

On a terminal the report is colored: loosenings red, tightenings yellow. Piped, written with `--out`, or with `NO_COLOR` set, it is plain text. `--format md` writes the same report as GitHub Markdown, for a pull request comment or a step summary. `--format json` writes the full report, schema `guardbee.policy-simulation/1`, with sorted keys: the same input always gives the same bytes.

Tool names, users, sessions and rule ids come from the log, and an agent or a tool server can influence them. The text and Markdown reports remove terminal escape sequences and replace control, zero-width and bidirectional override characters with `�` before printing them, so a log line can neither repaint the terminal nor make a rule id read backwards.

## Kinds of change

| Kind | Meaning |
|---|---|
| `newly-blocked` | Went out under the baseline, refused under the candidate |
| `newly-allowed` | Refused under the baseline, goes out under the candidate |
| `block-to-approval` | Refused under the baseline, now only needs a person's approval |
| `approval-added` | The candidate asks a person where the baseline did not |
| `approval-removed` | The call goes out without an approval the baseline asked for |
| `masking-removed` | Goes out under both; masking the baseline applied is gone under the candidate |
| `mask-changed` | Goes out under both, with its result masked more or differently, nothing the baseline masked left out |
| `warning-added`, `warning-removed` | Goes out under both, with a warning only under one |
| `rule-changed` | The same outcome, decided by another rule or check |
| `taint-changed` | The same decision, but the session's taint before the call differs because of an earlier change |

## Exact and possible

Every change is either **exact** or **possible**.

The log does not always hold every input a decision needs. Arguments may be logged only as a hash. A person was never asked about an approval the candidate adds. A classifier score is only recorded when the classifier warned or blocked. The simulator does not fill these gaps with a guess. It tries every answer the missing input could give and keeps every decision those answers lead to:

- **Exact:** the change happens whatever the missing inputs were. With no missing input, it is simply what the candidate decides.
- **Possible:** the change happens for some answers and not for others. The report names the inputs that were missing.

In the demo's stricter candidate, exporting contacts needs an approval. Nobody was asked when the log was written, so the answer is unknown:

```text
Newly blocked
  crm__export_contacts  rule approve-exports  2 calls · 2 sessions
    was  allowed, rule watch-exports, with a warning
    now  blocked: approval declined for policy:approve-exports
    possible: nobody was asked: the answer could go either way

Newly needs approval
  crm__export_contacts  rule policy:approve-exports  2 calls · 2 sessions
    was  allowed, rule watch-exports, with a warning
    now  allowed, rule approve-exports, after approval policy:approve-exports
    exact: the log holds every input this decision needs
```

That the call needs an approval is certain. That it is blocked depends on an answer nobody gave, so it is possible. `--assume-approval approved` or `declined` settles such answers one way.

This is the honest answer, and it is also the safe one. A simulator that guessed would report "no change" where it simply did not know, and a reviewer would merge a loosening on that word. Here a missing input can only widen the set of outcomes, never hide one.

By default only exact changes fail the gate. `--strict` makes possible changes fail it too.

**Counterfactual calls.** Once a call goes differently under the candidate, the agent would have seen a different answer, and what it asked next might not have been asked at all. Every later call in that session is marked counterfactual: its decision under the candidate is computed, but the call itself is a guess about the agent's behavior.

## Coverage and baseline fidelity

The summary says how far to trust a report.

**Baseline.** Before comparing, the simulator replays the log under the baseline and checks that it reproduces what the gateway decided. The calls the baseline cannot settle, because a missing input leaves it more than one decision, are counted as undetermined and neither confirm nor contradict the log. A rate below 100% means the log misses context, or the baseline is not what decided the calls. `--show-mismatches` lists those calls. `--baseline recorded` skips this check and takes the logged decisions as the baseline.

**Policy hash.** Every event carries `policyHash`, the SHA-256 of the settings in force that decide a call: the policy fields, and the thresholds the judge and the classifier turn a reading into a decision with. `DECISION_SETTINGS` in `src/audit/simulation.ts` lists them; every other setting is in `OTHER_SETTINGS`, each because it does not decide a call, and a setting in neither list fails the build. The gateway and the simulator hash after filling in the defaults, so the same settings give the same hash whether a default is written out or not.

The simulator reuses what the log recorded at a stage, such as a quota refusal, an injection finding or a credential the egress check found, only for a call logged under the baseline's hash. A call logged under another hash, because the policy was reloaded or the gateway restarted with other judge or classifier settings, reuses none of it: its decisions are worked out again from the inputs the log holds, and are at most possible where one is missing. Such calls are not counted in the baseline rate; the line says how many there are. From the first reload in the period on, by another hash or another dashboard `policyVersion`, the quota and anomaly counters the log implies are not the baseline's either, since a reload may reset them, so those checks are at most possible after it. The summary's `Policy` line shows where the policy changed, by version and hash.

**Coverage** splits the calls in the period:

- **exact:** both policies decide the call without any missing input;
- **partial:** something was missing, but whether the call goes out is known;
- **unknown:** whether the call goes out under either policy depends on a missing input, or the call is undetermined, see below.

The line under it names the missing inputs and how many calls lack each. `--min-coverage 0.8` fails with exit code 3 when fewer than 80% of the calls are exact, so a report that cannot see enough is not read as "no change".

**Undetermined calls.** The simulator tries every combination of missing answers for a call, up to 64 decision paths. A call with more is cut off: not every path was tried, so none of its changes is exact and it counts as unknown. Such a call also makes the gate exit with code 3, since a change among the paths nobody tried could have failed it; a gate that failed on an exact change still exits 1. The report then says `UNDETERMINED` and the notes count the calls.

### --baseline recorded

Without a baseline policy, the simulator compares the candidate with what the log recorded. It then does not know the settings the log was written under, so no outcome the log recorded at a stage stands for the candidate: whether the call passed the quota, the anomaly checks, the injection checks on arguments it holds only as a hash, the egress check on masked arguments, the definition checks, and what the checks on its result let through. Each of those is at most possible. A decision is exact only where the candidate decides it again from inputs the log holds, such as a rule on the tool and the arguments that refuses the call. In practice most calls the candidate lets out are possible in this mode, and only exact changes fail the default gate: use `--strict`, or better, pass the policy the log was written under as `--baseline`.

## How we know exact is exact

An exact change is a promise, so it is tested against the real thing. [`simulate-soundness.test.ts`](../packages/security-proxy/src/__tests__/simulate-soundness.test.ts) draws 400 seeded cases, `GUARDBEE_SIM_CASES` sets another number, each with a random baseline policy, a candidate that edits it and a script of calls over several sessions or stdio processes. What is drawn:

- **Rules** on tools, arguments, labels, users, groups, topics and tainted sessions, approvals answered from the arguments, the taint modes and hidden tools.
- **The settings beside the rules:** quotas, anomaly checks, the result-injection, egress-secret and prompt-injection checks with their modes, and judge and classifier thresholds, `onError` and scope. A fake classifier and a fake judge answer by marker words in the arguments, so their scores, verdicts and failures are known.
- **How the simulator is run:** against the baseline policy or with `--baseline recorded`, payloads on and off, a period that starts in the middle of the log, logs from before `processId`, a group salt the simulator has or lacks, and a small path budget.
- **Reloads in the log:** the policy fields reloaded as a dashboard update does, the judge and classifier settings changed, or both, and sometimes reverted to the baseline later.

Each case runs through real gateways: under the baseline with its reloads, which writes the log the simulator reads, and again with the candidate in charge from the start of the period, which gives what the candidate really decides. When the log holds reloads, the baseline runs in charge the same way, which gives what the baseline really decides. The test fails when:

- a decision the simulator calls exact differs from the real one, for the baseline or the candidate;
- the real decision is not among the ones the simulator lists, for a call that was not cut off;
- a call cut off at the path budget is called exact;
- a change called exact does not happen for real, or a real loosening the log can show is not reported.

It also fails if a kind of case, such as payloads off, a period in the middle, stdio, `--baseline recorded`, a reload or a judge or classifier, never reached an exact decision, so a draw that checks nothing cannot pass.

What it does not cover: `piiMasking`, content safety and topic rules on results are not drawn. Mask rules are, but masking is not in the log, so the test does not compare it and `masking-removed` and `mask-changed` rest on the unit tests. The judge and the classifier are fakes that answer the same text the same way every time, as the simulator assumes a recorded reading would be given again. A change to the decision code or the simulator that breaks the promise fails this test.

## What the log needs

The gateway writes these fields on every event for the simulator. Older logs without them are still read; the decisions that need them turn possible.

| Field | What it holds |
|---|---|
| `policyHash`, `policyVersion` | The settings in force that decide calls, as a hash, and the dashboard's version number |
| `callId`, `stage`, `action` | Ties a call's events together, and names the check that wrote each and what it did |
| `processId`, `seq` | A random id for each gateway process, and the event's number among those it wrote, from 1 |
| `groups` | The caller's groups, as salted hashes, never the names |
| `topics` | The policy topics found in the call, as keyed hashes of their ids, never the text |
| `saltId` | Names the salt the hashes were made with, without revealing it |
| `input` or `inputHash` | The arguments in clear with `audit.includePayloads: true`, otherwise only their hash |

**`audit.simulationFields`.** On by default. Set it to `false` for a log that will never be simulated: none of the fields above, `input` and `inputHash` aside, is written, and each event is as long as before they existed. Measured over 20,000 calls of three audit lines each, a caller in three groups and a topic rule: 211 µs per call with the fields and 205 µs without, against 257 µs before the salt id and the hashes were computed once per salt, identity and call; 788 bytes per line with the fields and 436 without. Most of the time is the file write and the checks themselves. The command under [Large logs](#large-logs) measures it again.

**`includePayloads`.** With payloads off, the default, the log holds a hash of the arguments, not the arguments. A rule that matches on arguments, such as `match.args.to: "*@gmail.com"`, can then only be decided for calls whose outcome does not depend on it: the others are possible, and the notes say so. Turn payloads on for exact argument rules, and weigh that against what the arguments may contain: personal data in arguments ends up in the log.

## Group salt

Group names and topic ids are hashed with a key, the group salt, so a log shipped to a SIEM reveals neither. The gateway takes the salt from `GUARDBEE_AUDIT_GROUP_SALT`, or else keeps a random one in `<audit file>.salt` next to the log. It trusts that file only when it is a regular file owned by its user with mode 0600; otherwise it warns and writes no groups and no topics, as it does without any salt.

To decide rules on groups or topics, the simulator needs the same salt. It looks for `--group-salt-file`, then `GUARDBEE_AUDIT_GROUP_SALT`, then the `.salt` file next to the log. It reads a salt file as the gateway does: never through a symlink, never a FIFO or another file that is not regular, and only when it belongs to the user running it with mode 0600. A `--group-salt-file` that fails this is an input error, exit code 2; in CI, write the secret to the file and `chmod 600` it. A `.salt` file next to the log that fails it is left out with a warning. Without a salt, group and topic conditions stay possible and the notes say so. Keep the salt apart from the log you ship: whoever has both can test guessed group names.

With `audit.enabled: false` the gateway creates no salt file.

## What the hash chain does and does not guarantee

Each event carries the SHA-256 of the one before it. `--require-chain` refuses a log whose chain is broken or missing, which catches a truncated copy, a line lost or edited by accident and a log stripped of its hashes. The chain is not keyed, though: anyone who can write the log can change an event and compute every hash after it again, and the chain is then intact. Such a person could, for example, turn a recorded refusal into a forward and so steer what the simulator reports. Ship the log as it is written to storage its writers cannot change afterwards, such as an object store with object lock or a SIEM that only appends, and simulate from that copy.

## In CI

[`examples/ci/policy-simulation.yml`](../examples/ci/policy-simulation.yml) runs on a pull request that changes `guardbee-proxy.yaml`. It takes the baseline from the base branch, fetches the audit log from where your gateway ships it, writes the Markdown report to the run summary and fails the job on the gate. The core of it:

```bash
git show "origin/$GITHUB_BASE_REF:guardbee-proxy.yaml" > baseline.yaml
guardbee-proxy simulate audit.jsonl --policy guardbee-proxy.yaml --baseline baseline.yaml \
  --days 14 --require-chain --min-coverage 0.8 --format md --out simulation.md
```

| Exit code | Meaning |
|---|---|
| 0 | No change the gate fails on |
| 1 | The gate failed |
| 2 | Input error: a file that cannot be read, an invalid policy or flag, a `--group-salt-file` that is not a private regular file, or with `--require-chain` a broken or missing hash chain |
| 3 | Exact coverage below `--min-coverage`, or calls left undetermined |

A failed gate wins over exit code 3. Input errors have their own code, so CI never reads a typo as a failed gate.

The gate fails on `newly-allowed,approval-removed,block-to-approval,masking-removed` by default: a loosening is a security risk, while a tightening is an availability risk a reviewer can accept. `--fail-on` takes any list of kinds, `masking` for `masking-removed` and `mask-changed`, or `any`. The default is `DEFAULT_FAIL_ON` in `src/simulate/diff.ts`; the usage text of `guardbee-proxy --help` prints it from there.

`--session`, `--user` and `--tool` take globs and limit the report to matching calls; every call is still replayed, so taint and counters stay right.

## Known limitations

What the simulator cannot tell you, in one place.

- **`--baseline recorded` is weaker.** It does not know the settings the log was written under, so most calls the candidate lets out are possible, not exact. Pass the policy the log was written under; see [`--baseline recorded`](#--baseline-recorded).
- **Checks on tool results are not replayed.** Injection in results, content safety and topic rules on results keep their logged outcome. When the two policies configure them differently, the affected calls are at most possible and the notes say so.
- **Masked data stays masked.** A log written with PII masking cannot show what the masking hid, so a change to `piiMasking` is noted, not simulated.
- **Model readings are assumed repeatable.** Recorded judge verdicts and classifier scores are reused under the candidate's thresholds, taken to be what the model would answer again. A classifier that logged nothing for a call it let through scored below its warning threshold or, with `onError: open`, failed; the simulator tries both. A call the candidate's judge or classifier would see without a recorded verdict or score is possible. A change of judge model is noted, not simulated.
- **Reloads without an event.** A reload is seen by the `policyHash` or `policyVersion` of the events after it. A reload and a revert with no event between them leave no trace in the log, though the gateway may have reset its anomaly counters.
- **Logs from before `policyHash`.** Without the hash the simulator cannot tell that the policy changed, so it takes such a log to be written under the baseline throughout. A reload inside it goes unseen; narrow the period to one policy.
- **Quotas and anomaly checks** are recounted on a virtual clock from the event timestamps. Counts from before the period are not known.
- **The hash chain is not keyed.** It catches accidents, not a writer who recomputes it; see [the chain section](#what-the-hash-chain-does-and-does-not-guarantee).
- **Memory grows with the calls in the period**, about 6 KB per call; see [Large logs](#large-logs).
- **Counterfactual sessions** are approximate after the first change, as described above.
- **Sessions and processes.** Over HTTP every session has its id. A stdio log has none: each gateway process is one session, told apart by the `processId` its events carry, and `seq` shows whether the log holds a process from its first event. Taint and counters are exact only for a process seen from its start, or, for quota windows, a window that opens inside the period. In logs from before `processId` existed, several stdio processes cannot be told apart, so what depends on taint, quotas or anomaly counters is possible. Quotas shared by several processes or replicas are possible too: which calls shared a counter is not known.

## Large logs

The file is read line by line, and a line longer than 16 MiB is skipped as it streams past, never held in memory. The sessions and the decisions of every call in the period are kept until the report is built, though, so memory grows with the number of calls. Measured with the built CLI, which reports its own peak resident memory, on an 8-core development machine with Node 24, over the logs the scale test writes: payloads off, about a thousand sessions:

| Lines | Calls | Calls that never end | Time | Peak RSS |
|---:|---:|---:|---:|---:|
| 112,500 | 50,000 | 0 | 10 s | 522 MB |
| 225,000 | 100,000 | 0 | 20 s | 813 MB |
| 87,500 | 25,000 | 25,000 | 7 s | 448 MB |

That is about 6 KB per call on top of about 230 MB, and about 0.2 ms per call. Node's heap limit depends on the machine and can be as low as 2 GB, which this reaches at about 300,000 calls in the period. For more, raise it, for example to 8 GB for about a million calls:

```bash
NODE_OPTIONS=--max-old-space-size=8192 guardbee-proxy simulate audit.jsonl --policy candidate.yaml --baseline guardbee-proxy.yaml
```

Or narrow the period with `--days`, or `--from` and `--to`: events outside it are not replayed. `--session`, `--user` and `--tool` only limit the report, not the replay, and save nothing. To measure on your machine, from a clone of the repository:

```bash
pnpm install && pnpm build
GUARDBEE_SIM_SCALE=1 pnpm --filter @guardbee/mcp-security-proxy exec vitest run src/__tests__/simulate-scale.test.ts
```
