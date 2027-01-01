---
"@guardbee/injection-model": minor
---

New model, `injection-classifier-tr-en@0.4.0`: it catches twice as many of the attacks hidden in documents and tool results, 40 of 60 in a new test (0.3.0: 19). With GuardBee's rules it catches 90.3% of the direct attacks in Turkish and 89.0% in English (0.3.0: 88.2% and 85.6%). False alarms in that test rise to 0.7% and 2.0% (0.0% and 1.0%). The download grows to about 157 MB. Run `guardbee-injection-model download` again after the update.
