---
"@guardbee/guard-core": patch
---

PII masking and the prompt-injection rules now take linear time on any input. Before, some text made them backtrack for seconds to hours, stalling the proxy's event loop: a few hundred spaces or blank lines (the SGK, MERSİS and other label-gated patterns, the `System:` role rule), or a long run of `1.1.1…` or `a.a.a…` (the e-mail and street-address patterns). Label-gated patterns allow up to three spaces between the parts of a label.
