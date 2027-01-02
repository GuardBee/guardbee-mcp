---
"@guardbee/mcp-security-proxy": minor
---

Security: an approval request now shows every argument. Before, the arguments were cut at 600 characters (2,000 in the dashboard), so a long value could push a later field, such as `bcc`, out of view. Now each long text or list is shortened on its own, keeps its end and says how much is missing. Characters that cannot be seen are shown as `\u` codes. If a call has too many fields to show, the request says so first.
