---
"@guardbee/guard-core": patch
---

Mask personal data inside every base64, base64url or hex run, not only in runs whose bytes look like prose. A control byte, symbol padding or invalid UTF-8 in the decoded bytes no longer makes a run pass through unmasked, invalid bytes are kept exactly as they were, and a run nested past `MAX_ENCODED_DEPTH` (now 5) layers is masked whole as `[ENCODED]` instead of being forwarded unread (GHSA-x3q4-3f9x-73g5).
