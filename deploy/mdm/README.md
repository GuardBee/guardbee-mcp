# Fleet install: MCP inventory on every developer machine

Scripts that make each machine upload its MCP server inventory to the GuardBee dashboard (**MCP Gateway → Inventory**) once a day, with the tool your organization already uses to manage devices. They install a per-user background job, because MCP client configs live in each user's home directory.

| OS | Script | Runs as | Background job |
|---|---|---|---|
| macOS | [`macos/install.sh`](macos/install.sh) | root (Jamf Pro, Kandji, Mosyle…) or the user | LaunchAgent `ai.guardbee.mcp-inventory` for the console user |
| Windows | [`windows/install.ps1`](windows/install.ps1) | the logged-on user (Intune: *Run this script using the logged on credentials: Yes*) | scheduled task *GuardBee MCP inventory* |
| Linux | [`linux/install.sh`](linux/install.sh) | the user, or root with `GUARDBEE_USER` | systemd user timer `guardbee-mcp-inventory` |

Each has an `uninstall` script next to it that removes the job, the key and the log.

## What every install does

- **Key kept off the command line.** The workspace API key (scope `gateway.write`, Settings → API keys) is written to a file only that user can read: `~/Library/Application Support/GuardBee/api-key`, `%LOCALAPPDATA%\GuardBee\api-key` (ACL: the user and SYSTEM) or `~/.config/guardbee/api-key`, mode 600. The job passes `GUARDBEE_API_KEY_FILE` (auditor 0.14.0 or later), so the key is not in the plist, the task definition, which every user of a Windows machine can list, or the process list.
- **Pinned version.** It runs `@guardbee/mcp-config-auditor@0.14.1`, not a range: an update reaches your fleet when you change `GUARDBEE_AUDITOR_VERSION` (or `-Version`) and push the script again.
- **Spread over the day.** Each machine picks its own time (09:00 plus up to 8 hours), and a day missed while the machine was off or asleep runs when it is back.
- **Once now.** The first upload starts right after the install, so the machine appears in the dashboard within minutes.
- **Quiet.** Low CPU and I/O priority; on Windows no console window appears (`conhost --headless`). Errors go to a log: `~/Library/Logs/GuardBee/mcp-inventory.log`, `%LOCALAPPDATA%\GuardBee\mcp-inventory.log`, `journalctl --user -u guardbee-mcp-inventory`.

Node.js 20 or later must be installed for the user (Homebrew, the nodejs.org installer, or a version manager); the script finds `npx` and records its path. If it cannot, it exits with code 3, so your MDM reports the machine as failed instead of installing a job that never runs.

## Jamf Pro

1. Settings → Computer management → Scripts: add `macos/install.sh`; label parameter 4 *GuardBee API key*.
2. A policy with the script, parameter 4 = the key, trigger **Recurring check-in** (and **Login**), frequency **Once every day**.

Running it again is safe: the machine keeps its time of day, and when nothing changed the agent is not reloaded (no extra upload). A daily policy also covers the check-ins when nobody is logged in (the script exits 0 and does nothing), a new user on a shared Mac, and a changed key or version. The same applies to Kandji, Mosyle or any MDM that runs scripts as root.

## Microsoft Intune

Devices → Scripts and remediations → Platform scripts → Add (Windows 10 and later): upload `windows/install.ps1`, **Run this script using the logged on credentials: Yes**, **Run script in 64 bit PowerShell: Yes**. Intune cannot pass parameters to platform scripts, so put the key in the copy you upload: change `[string]$ApiKey = $env:GUARDBEE_API_KEY` to `[string]$ApiKey = "gb_…"`. Intune keeps the script in its own storage; anyone who can read your Intune scripts can read the key, so give the key the `gateway.write` scope only.

## Linux

With your configuration management (Ansible, Puppet, Chef, Salt), for each developer:

```bash
GUARDBEE_API_KEY=gb_… GUARDBEE_USER=alice ./install.sh
```

The timer runs while the user's systemd instance runs, which is while they are logged in (or always, with `loginctl enable-linger alice`).

## Options

| Variable (PowerShell parameter) | Default | |
|---|---|---|
| `GUARDBEE_API_KEY` (`-ApiKey`) | | the key; or the first argument (Jamf: parameter 4) |
| `GUARDBEE_AUDITOR_VERSION` (`-Version`) | `0.14.1` | an exact version |
| `GUARDBEE_UPLOAD_URL` (`-UploadUrl`) | the GuardBee dashboard | a self-hosted dashboard's `/api/v1/mcp/inventory` |
| `GUARDBEE_USER` (Linux, as root) | `$SUDO_USER` | the developer's account |
| `GUARDBEE_NO_LOAD=1` (`-DryRun`) | | write the files and stop: nothing is scheduled |

Exit codes: 0 installed (or, on macOS, nobody logged in), 2 bad input, 3 no Node.js, 4 cannot protect the key file (Windows).

## Tested

- [`test/e2e.sh`](test/e2e.sh), against the published auditor and a mock dashboard ([`test/mock-dashboard.mjs`](test/mock-dashboard.mjs)) that accepts only the key from the file: macOS, the LaunchAgent's exact command line with the plist's environment; Linux, `install.sh` as root for another user in a Debian container, then the service's `ExecStart` as that user. Both uploads arrive, with a server configured next to the gateway reported as `proxy_bypass`, and `uninstall` leaves no file behind.
- `shellcheck` clean; `plutil -lint` on the plist; `systemd-analyze verify` on the units.
- Windows: parsed and run with `-DryRun` in PowerShell 7 on macOS (the key file, the task's command line, the exit codes). **Not yet run on a Windows machine**: the scheduled task, the ACL and `conhost --headless` are untested.
- Not tested: `launchctl bootstrap` and `systemctl --user enable` themselves (the tests stop before scheduling), and the MDM consoles.
