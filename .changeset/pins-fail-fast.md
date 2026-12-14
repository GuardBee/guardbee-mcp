---
"@guardbee/mcp-security-proxy": patch
---

The gateway now stops at start, with what to do, when it cannot save tool pins (`~/.guardbee/pins.json`), for example in a container with a read-only root filesystem and no volume for the home directory. Before, it started and every `tools/list` failed with `ENOENT`.
