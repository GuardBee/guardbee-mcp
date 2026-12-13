# Policy simulation demo

What would a policy change have done to last week's traffic? This demo answers that end to end, with nothing mocked between the gateway and the simulator:

1. The real gateway runs [`guardbee-proxy.yaml`](guardbee-proxy.yaml) over HTTP on `127.0.0.1:18787`, in front of a stand-in CRM MCP server, [`crm-server.mjs`](crm-server.mjs). The config turns on `audit.simulationFields`, which is off by default and which the simulator needs.
2. Four agent sessions call the CRM through it: a support reply after reading a ticket, a ticket that asks for the customer list, a cleanup that tries to delete customers, a monthly export. The gateway writes every decision to `audit.jsonl`.
3. `guardbee-proxy simulate` replays that log under two candidates:
   - [`stricter.yaml`](stricter.yaml) blocks a lethal trifecta instead of warning and asks before exporting contacts. Nothing opens up, so the default gate passes: exit code 0.
   - [`looser.yaml`](looser.yaml) drops the rule against deletes and turns the taint check off. Two refused deletes would now go out, so the gate fails: exit code 1. The same report is written as Markdown to `simulation.md`, the form a pull request comment or a GitHub step summary takes.

## Run it

From a clone of the repository:

```bash
pnpm install && pnpm build
node examples/policy-simulation/run.mjs
```

Node 22.9 or later. The script needs nothing beyond the proxy build: the CRM server and the agent speak MCP's JSON-RPC directly. To run another build of the proxy, set `GUARDBEE_PROXY` to its `dist/cli.js`. Each run starts a fresh `audit.jsonl` and removes the previous `simulation.md`. The gateway's group salt goes into `state/` here instead of your home directory, since the script points `XDG_STATE_HOME` there. All three are git-ignored.

## What you should see

The loosened candidate, as printed by the run. Timestamps and session ids differ on every run:

```text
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

Gate      FAILED  fail on newly-allowed, approval-removed, block-to-approval, masking-removed, exact changes: 2 newly allowed
```

The table of totals, the examples per change and the notes are left out here. The second delete is marked counterfactual: once the first delete goes out, the agent would have seen a different answer, so what it asked next is no longer certain. The same candidate also drops the warning on `crm__send_email`, listed as `Warning removed`, which the default gate does not fail on.

The stricter candidate shows the other side of honesty. The e-mail after reading a ticket becomes a blocked toxic flow, which is exact. Exporting contacts now needs an approval nobody was asked when the log was written, so the simulator cannot know the answer: those two calls are only *possible* newly blocked, and coverage drops to 81.8% exact. The get-customer call after the first export is listed as `Taint changed downstream`, because an earlier change carries on in its session.

## Try it yourself

- Set `includePayloads: false` in `guardbee-proxy.yaml` and run again. The log keeps only a hash of the arguments, so `no-personal-mail`, which matches on `to`, can no longer be decided for sure: calls it might match turn *possible*.
- Pass `--strict` to make possible changes fail the gate too, or `--min-coverage 0.9` to fail with exit code 3 when too little can be decided. With `stricter.yaml` the demo then exits 3, as 81.8% is below 90%.
- Pass `--assume-approval approved` to the stricter run to settle the unknown approvals one way.

How the simulator works, what it can and cannot replay, and how to use it in CI: [docs/policy-simulation.md](../../docs/policy-simulation.md).
