---
"@guardbee/injection-model": minor
---

`guardbee-injection-model download` works. The model files of 0.1.x were never uploaded, so the download failed with HTTP 404. This version comes with a newly trained model, `injection-classifier-tr-en@0.2.0`. With GuardBee's rules it catches 86.8% of the Turkish and 85.0% of the English attacks in our test, with 2.8% and 3.4% false alarms.
