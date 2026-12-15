#!/bin/bash
# End to end, against the published auditor and a mock dashboard:
#   macOS:  the LaunchAgent's own command line, run with the plist's environment (no launchctl)
#   Linux:  install.sh as root for a user in a Debian container, then the service's ExecStart as that user
#   both:   uninstall.sh leaves nothing behind
#   VERSION=0.14.1 ./test/e2e.sh
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION="${VERSION:-0.14.1}"
KEY=gb_test123
PORT=18787
WORK="$(mktemp -d)"
trap 'kill "$MOCK" 2>/dev/null || true; rm -rf "$WORK"' EXIT
node test/mock-dashboard.mjs "$PORT" "$KEY" "$WORK" & MOCK=$!
sleep 1

echo "== macOS"
H="$WORK/home"; mkdir -p "$H/.cursor"
cat > "$H/.cursor/mcp.json" <<'JSON'
{ "mcpServers": {
  "guardbee": { "command": "npx", "args": ["-y", "@guardbee/mcp-security-proxy@1"] },
  "slack": { "command": "npx", "args": ["-y", "@modelcontextprotocol/server-slack@1.0.0"] } } }
JSON
cp "$H/.cursor/mcp.json" "$WORK/mcp.json"
HOME="$H" GUARDBEE_AUDITOR_VERSION="$VERSION" GUARDBEE_NO_LOAD=1 GUARDBEE_UPLOAD_URL="http://127.0.0.1:$PORT/api/v1/mcp/inventory" ./macos/install.sh "$KEY"
PLIST="$H/Library/LaunchAgents/ai.guardbee.mcp-inventory.plist"
ARGS=(); while IFS= read -r line; do ARGS+=("$line"); done < <(plutil -extract ProgramArguments json -o - "$PLIST" | python3 -c 'import json,sys; print("\n".join(json.load(sys.stdin)))')
env -i HOME="$H" PATH="$(plutil -extract EnvironmentVariables.PATH raw "$PLIST")" \
  GUARDBEE_API_KEY_FILE="$(plutil -extract EnvironmentVariables.GUARDBEE_API_KEY_FILE raw "$PLIST")" \
  "${ARGS[@]}" >/dev/null 2>>"$H/Library/Logs/GuardBee/mcp-inventory.log"
cat "$H/Library/Logs/GuardBee/mcp-inventory.log"
python3 - "$WORK/upload-1.json" <<'PY'
import json, sys
inv = json.load(open(sys.argv[1]))
assert inv["summary"]["bypass"] == 1, inv["summary"]
assert [s["name"] for s in inv["servers"] if "proxy_bypass" in s["findings"]] == ["slack"]
print("macOS upload:", inv["summary"])
PY
HOME="$H" ./macos/uninstall.sh
LEFT="$(find "$H/Library" -type f)"; [[ -z "$LEFT" ]] || { echo "left behind: $LEFT"; exit 1; }

echo "== Linux"
docker run --rm --add-host=host.docker.internal:host-gateway -v "$PWD":/mdm:ro -v "$WORK":/work:ro node:22-bookworm bash -euc "
  useradd -m alice
  mkdir -p /home/alice/.cursor && cp /work/mcp.json /home/alice/.cursor/mcp.json && chown -R alice /home/alice/.cursor
  GUARDBEE_API_KEY=$KEY GUARDBEE_USER=alice GUARDBEE_NO_LOAD=1 GUARDBEE_AUDITOR_VERSION=$VERSION \\
    GUARDBEE_UPLOAD_URL=http://host.docker.internal:$PORT/api/v1/mcp/inventory /mdm/linux/install.sh
  UNIT=/home/alice/.config/systemd/user/guardbee-mcp-inventory.service
  EXEC=\$(sed -n 's/^ExecStart=//p' \$UNIT)
  PATHV=\$(sed -n 's/^Environment=PATH=//p' \$UNIT)
  runuser -u alice -- env -i HOME=/home/alice PATH=\$PATHV GUARDBEE_API_KEY_FILE=/home/alice/.config/guardbee/api-key \$EXEC >/dev/null
  GUARDBEE_USER=alice /mdm/linux/uninstall.sh
  test -z \"\$(find /home/alice/.config -type f)\"
"
python3 - "$WORK/upload-2.json" <<'PY'
import json, sys
inv = json.load(open(sys.argv[1]))
assert inv["summary"]["bypass"] == 1, inv["summary"]
assert inv["source"]["os"] == "linux", inv["source"]
print("Linux upload:", inv["summary"])
PY
echo "e2e OK ($VERSION)"
