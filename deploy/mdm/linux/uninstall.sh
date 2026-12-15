#!/bin/bash
# Removes the GuardBee MCP inventory timer and its API key (as the user, or as root with GUARDBEE_USER).
set -euo pipefail
UNIT="guardbee-mcp-inventory"
if [[ $EUID -eq 0 ]]; then
  USER_NAME="${GUARDBEE_USER:-${SUDO_USER:-}}"
  [[ -n "$USER_NAME" && "$USER_NAME" != root ]] || { echo "Running as root: set GUARDBEE_USER" >&2; exit 2; }
  USER_HOME="$(getent passwd "$USER_NAME" | cut -d: -f6)"; USER_ID="$(id -u "$USER_NAME")"
  as_user() { runuser -u "$USER_NAME" -- env HOME="$USER_HOME" XDG_RUNTIME_DIR="/run/user/$USER_ID" "$@"; }
else
  USER_NAME="$(id -un)"; USER_HOME="$HOME"
  as_user() { "$@"; }
fi
as_user systemctl --user disable --now "$UNIT.timer" 2>/dev/null || true
rm -f "$USER_HOME/.config/systemd/user/$UNIT.service" "$USER_HOME/.config/systemd/user/$UNIT.timer"
rm -f "$USER_HOME/.config/guardbee/api-key"
rmdir "$USER_HOME/.config/guardbee" 2>/dev/null || true
as_user systemctl --user daemon-reload 2>/dev/null || true
echo "Removed $UNIT for $USER_NAME"
