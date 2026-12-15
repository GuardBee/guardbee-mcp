#!/bin/bash
# GuardBee MCP inventory on macOS: a LaunchAgent that runs `discover --upload` once a day
# as the logged-in user, whose home holds the MCP client configs.
#
#   Jamf Pro:  this script in a policy, parameter 4 = the workspace API key (scope gateway.write)
#   By hand:   GUARDBEE_API_KEY=gb_… ./install.sh
#
# The key is written to ~/Library/Application Support/GuardBee/api-key (mode 600) and the agent
# reads it through GUARDBEE_API_KEY_FILE, so it never appears in the plist or a process listing.
#
# Optional: GUARDBEE_AUDITOR_VERSION (pinned, default below), GUARDBEE_UPLOAD_URL (another dashboard),
# GUARDBEE_NO_LOAD=1 (write the files, do not start the agent).
set -euo pipefail

VERSION="${GUARDBEE_AUDITOR_VERSION:-0.14.0}"
LABEL="ai.guardbee.mcp-inventory"
# Jamf passes mount point, computer name and user as $1–$3, our parameter as $4
if [[ $# -ge 4 ]]; then KEY="$4"; else KEY="${1:-${GUARDBEE_API_KEY:-}}"; fi
[[ -n "$KEY" ]] || { echo "No API key: Jamf parameter 4, the first argument, or GUARDBEE_API_KEY" >&2; exit 2; }
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "GUARDBEE_AUDITOR_VERSION must be an exact version, e.g. 0.14.0" >&2; exit 2; }

if [[ $EUID -eq 0 ]]; then
  USER_NAME="$(stat -f%Su /dev/console)"
  if [[ -z "$USER_NAME" || "$USER_NAME" == root || "$USER_NAME" == loginwindow ]]; then
    echo "No user is logged in; run again at the next check-in" >&2
    exit 0
  fi
  USER_HOME="$(dscl . -read "/Users/$USER_NAME" NFSHomeDirectory | awk '{print $2}')"
  as_user() { sudo -u "$USER_NAME" -H "$@"; }
else
  USER_NAME="$(id -un)"
  USER_HOME="$HOME"
  as_user() { "$@"; }
fi
USER_ID="$(id -u "$USER_NAME")"

# Node.js comes from Homebrew, the nodejs.org installer, or a version manager in the user's shell
NPX=""
for candidate in /opt/homebrew/bin/npx /usr/local/bin/npx; do
  [[ -x "$candidate" ]] && { NPX="$candidate"; break; }
done
if [[ -z "$NPX" ]]; then
  NPX="$(as_user /bin/zsh -lc 'command -v npx' 2>/dev/null || true)"
  [[ -x "$NPX" ]] || NPX="$(as_user /bin/zsh -ic 'command -v npx' 2>/dev/null </dev/null | tail -1 || true)"
fi
[[ -x "$NPX" ]] || { echo "npx not found for $USER_NAME: install Node.js 20 or later first" >&2; exit 3; }
NODE_DIR="$(dirname "$NPX")"

SUPPORT="$USER_HOME/Library/Application Support/GuardBee"
LOGS="$USER_HOME/Library/Logs/GuardBee"
AGENTS="$USER_HOME/Library/LaunchAgents"
PLIST="$AGENTS/$LABEL.plist"
as_user mkdir -p "$SUPPORT" "$LOGS" "$AGENTS"
as_user chmod 700 "$SUPPORT"
( umask 077; printf '%s\n' "$KEY" | as_user tee "$SUPPORT/api-key" >/dev/null )
as_user chmod 600 "$SUPPORT/api-key"

UPLOAD_ARG=""
[[ -n "${GUARDBEE_UPLOAD_URL:-}" ]] && UPLOAD_ARG="<string>--upload-url=${GUARDBEE_UPLOAD_URL}</string>"
# A time of day per machine, so a fleet does not upload at the same minute; kept on a re-run
HOUR="$(plutil -extract StartCalendarInterval.Hour raw "$PLIST" 2>/dev/null || echo $(( 9 + RANDOM % 8 )))"
MINUTE="$(plutil -extract StartCalendarInterval.Minute raw "$PLIST" 2>/dev/null || echo $(( RANDOM % 60 )))"

NEW="$(mktemp)"
trap 'rm -f "$NEW"' EXIT
cat > "$NEW" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NPX</string><string>-y</string><string>@guardbee/mcp-config-auditor@$VERSION</string>
    <string>discover</string><string>--upload</string>$UPLOAD_ARG<string>--allowlist-from-dashboard</string>
    <string>--grades</string><string>--fail-on=none</string><string>--format=json</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>$NODE_DIR:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <key>GUARDBEE_API_KEY_FILE</key><string>$SUPPORT/api-key</string>
  </dict>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>$HOUR</integer><key>Minute</key><integer>$MINUTE</integer></dict>
  <key>RunAtLoad</key><true/>
  <key>ProcessType</key><string>Background</string>
  <key>LowPriorityIO</key><true/>
  <key>Nice</key><integer>10</integer>
  <key>StandardOutPath</key><string>/dev/null</string>
  <key>StandardErrorPath</key><string>$LOGS/mcp-inventory.log</string>
</dict>
</plist>
PLIST
plutil -lint "$NEW" >/dev/null
# Run by an MDM every day: nothing changed means nothing to reload (and no extra upload)
if cmp -s "$NEW" "$PLIST" && launchctl print "gui/$USER_ID/$LABEL" >/dev/null 2>&1; then
  echo "$LABEL is up to date for $USER_NAME"
  exit 0
fi
as_user tee "$PLIST" < "$NEW" >/dev/null

if [[ "${GUARDBEE_NO_LOAD:-}" == 1 ]]; then
  echo "Wrote $PLIST (not loaded)"
  exit 0
fi
launchctl bootout "gui/$USER_ID/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$USER_ID" "$PLIST"
echo "Installed $LABEL for $USER_NAME: @guardbee/mcp-config-auditor@$VERSION daily at $(printf '%02d:%02d' "$HOUR" "$MINUTE") and now; log: $LOGS/mcp-inventory.log"
