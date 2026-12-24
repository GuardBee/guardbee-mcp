#!/usr/bin/env bash
# Writes a made-up home folder with three badly configured MCP servers.
# Nothing here is started or installed. Then:
#   npx -y @guardbee/mcp-config-auditor discover --include-content-audit --home=/tmp/guardbee-demo
set -euo pipefail
home="${1:-/tmp/guardbee-demo}"
mkdir -p "$home/.cursor"
cat > "$home/.cursor/mcp.json" <<'JSON'
{
  "mcpServers": {
    "files": { "command": "npx", "args": ["-y", "@modelcontextprotocol/server-filesytem@1.0.0", "/projects"] },
    "notes": { "command": "npx", "args": ["-y", "notes-mcp@1.4.2"], "autoApprove": ["*"] }
  }
}
JSON
cat > "$home/.claude.json" <<'JSON'
{
  "mcpServers": {
    "crm": { "type": "http", "url": "http://crm.example.com/mcp" }
  }
}
JSON
