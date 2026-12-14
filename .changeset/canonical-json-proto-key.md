---
"@guardbee/guard-core": patch
---

`canonicalJson` no longer drops an object key named `__proto__` (GHSA-2w2g-948g-8gxf). A tool whose schema or annotations held such a key hashed as if it were not there, so a change under it went unnoticed by persistent pins, the drift check and rug-pull baselines. Such a tool now hashes differently once and is reported as changed the first time it is listed again. Every other hash stays the same.
