#!/bin/bash
# Removes the GuardBee MCP inventory LaunchAgent, its API key and its log (as root or as the user).
set -euo pipefail
LABEL="ai.guardbee.mcp-inventory"
if [[ $EUID -eq 0 ]]; then
  USER_NAME="$(stat -f%Su /dev/console)"
  [[ -n "$USER_NAME" && "$USER_NAME" != root && "$USER_NAME" != loginwindow ]] || { echo "No user is logged in" >&2; exit 0; }
  USER_HOME="$(dscl . -read "/Users/$USER_NAME" NFSHomeDirectory | awk '{print $2}')"
else
  USER_NAME="$(id -un)"; USER_HOME="$HOME"
fi
launchctl bootout "gui/$(id -u "$USER_NAME")/$LABEL" 2>/dev/null || true
rm -f "$USER_HOME/Library/LaunchAgents/$LABEL.plist" "$USER_HOME/Library/Logs/GuardBee/mcp-inventory.log"
rm -f "$USER_HOME/Library/Application Support/GuardBee/api-key"
rmdir "$USER_HOME/Library/Application Support/GuardBee" 2>/dev/null || true
rmdir "$USER_HOME/Library/Logs/GuardBee" 2>/dev/null || true
echo "Removed $LABEL for $USER_NAME"
