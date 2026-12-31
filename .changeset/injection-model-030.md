---
"@guardbee/injection-model": minor
---

New model, `injection-classifier-tr-en@0.3.0`: it no longer takes short, ordinary texts for attacks. In our test it blocks 1 of 454 tool arguments, short sentences, JSON and log lines (0.2.0: 72%). It catches 53% of the attacks hidden in documents and tool results (0.2.0: 10%), and with GuardBee's rules 88.2% of the direct attacks in Turkish and 85.6% in English. Run `guardbee-injection-model download` again after the update.
