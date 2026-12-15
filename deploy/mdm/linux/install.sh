#!/bin/bash
# GuardBee MCP inventory on Linux: a systemd user timer that runs `discover --upload` once a day
# as the user whose home holds the MCP client configs.
#
#   As the user:  GUARDBEE_API_KEY=gb_… ./install.sh
#   As root:      GUARDBEE_API_KEY=gb_… GUARDBEE_USER=alice ./install.sh   (default: $SUDO_USER)
#
# The key is written to ~/.config/guardbee/api-key (mode 600) and the service reads it through
# GUARDBEE_API_KEY_FILE, so it never appears in the unit files or a process listing.
#
# Optional: GUARDBEE_AUDITOR_VERSION (pinned, default below), GUARDBEE_UPLOAD_URL (another dashboard),
# GUARDBEE_NO_LOAD=1 (write the files, do not enable the timer).
set -euo pipefail

VERSION="${GUARDBEE_AUDITOR_VERSION:-0.14.1}"
UNIT="guardbee-mcp-inventory"
KEY="${1:-${GUARDBEE_API_KEY:-}}"
[[ -n "$KEY" ]] || { echo "No API key: the first argument or GUARDBEE_API_KEY" >&2; exit 2; }
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "GUARDBEE_AUDITOR_VERSION must be an exact version, e.g. 0.14.1" >&2; exit 2; }

if [[ $EUID -eq 0 ]]; then
  USER_NAME="${GUARDBEE_USER:-${SUDO_USER:-}}"
  [[ -n "$USER_NAME" && "$USER_NAME" != root ]] || { echo "Running as root: set GUARDBEE_USER to the developer's account" >&2; exit 2; }
  USER_HOME="$(getent passwd "$USER_NAME" | cut -d: -f6)"
  USER_ID="$(id -u "$USER_NAME")"
  as_user() { runuser -u "$USER_NAME" -- env HOME="$USER_HOME" XDG_RUNTIME_DIR="/run/user/$USER_ID" "$@"; }
else
  USER_NAME="$(id -un)"; USER_HOME="$HOME"
  as_user() { "$@"; }
fi

NPX="$(as_user bash -lc 'command -v npx' 2>/dev/null || true)"
[[ -x "$NPX" ]] || NPX="$(as_user bash -ic 'command -v npx' 2>/dev/null </dev/null | tail -1 || true)"
[[ -x "$NPX" ]] || { echo "npx not found for $USER_NAME: install Node.js 20 or later first" >&2; exit 3; }
NODE_DIR="$(dirname "$NPX")"

CONFIG="$USER_HOME/.config/guardbee"
UNITS="$USER_HOME/.config/systemd/user"
as_user mkdir -p "$CONFIG" "$UNITS"
as_user chmod 700 "$CONFIG"
( umask 077; printf '%s\n' "$KEY" | as_user tee "$CONFIG/api-key" >/dev/null )
as_user chmod 600 "$CONFIG/api-key"

UPLOAD_ARG=""
[[ -n "${GUARDBEE_UPLOAD_URL:-}" ]] && UPLOAD_ARG=" --upload-url=${GUARDBEE_UPLOAD_URL}"

NEW="$(mktemp -d)"
trap 'rm -rf "$NEW"' EXIT
cat > "$NEW/$UNIT.service" <<UNIT
[Unit]
Description=Upload the MCP server inventory to GuardBee
After=network-online.target

[Service]
Type=oneshot
Environment=PATH=$NODE_DIR:/usr/local/bin:/usr/bin:/bin
Environment=GUARDBEE_API_KEY_FILE=%h/.config/guardbee/api-key
ExecStart=$NPX -y @guardbee/mcp-config-auditor@$VERSION discover --upload$UPLOAD_ARG --allowlist-from-dashboard --grades --fail-on=none --format=json
StandardOutput=null
Nice=10
IOSchedulingClass=idle
TimeoutStartSec=15min
UNIT

cat > "$NEW/$UNIT.timer" <<UNIT
[Unit]
Description=Upload the MCP server inventory to GuardBee once a day

[Timer]
OnCalendar=daily
# Spread a fleet over the day; run a missed day after the machine wakes or boots
RandomizedDelaySec=8h
Persistent=true

[Install]
WantedBy=timers.target
UNIT

# Run by configuration management on every pass: nothing changed means no reload and no extra upload
if cmp -s "$NEW/$UNIT.service" "$UNITS/$UNIT.service" && cmp -s "$NEW/$UNIT.timer" "$UNITS/$UNIT.timer" &&
  as_user systemctl --user is-enabled --quiet "$UNIT.timer" 2>/dev/null; then
  echo "$UNIT is up to date for $USER_NAME"
  exit 0
fi
for file in service timer; do as_user tee "$UNITS/$UNIT.$file" < "$NEW/$UNIT.$file" >/dev/null; done

if [[ "${GUARDBEE_NO_LOAD:-}" == 1 ]]; then
  echo "Wrote $UNITS/$UNIT.{service,timer} (not enabled)"
  exit 0
fi
as_user systemctl --user daemon-reload
as_user systemctl --user enable --now "$UNIT.timer"
as_user systemctl --user start --no-block "$UNIT.service"
echo "Installed $UNIT for $USER_NAME: @guardbee/mcp-config-auditor@$VERSION daily and now; log: journalctl --user -u $UNIT"
