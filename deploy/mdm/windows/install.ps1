<#
GuardBee MCP inventory on Windows: a scheduled task that runs `discover --upload` once a day
as the logged-on user, whose profile holds the MCP client configs.

  Intune:  Platform script, "Run this script using the logged on credentials: Yes".
           Put the key in -ApiKey, or set GUARDBEE_API_KEY for the script.
  By hand: powershell -ExecutionPolicy Bypass -File install.ps1 -ApiKey gb_...

The key is written to %LOCALAPPDATA%\GuardBee\api-key, readable by this user only, and the
task reads it through GUARDBEE_API_KEY_FILE, so it is not in the task definition, which
every user of the machine can list.
#>
param(
  [string]$ApiKey = $env:GUARDBEE_API_KEY,
  [string]$Version = $(if ($env:GUARDBEE_AUDITOR_VERSION) { $env:GUARDBEE_AUDITOR_VERSION } else { "0.14.1" }),
  [string]$UploadUrl = $env:GUARDBEE_UPLOAD_URL,
  # Write the files and print the task instead of registering it
  [switch]$DryRun
)
$ErrorActionPreference = "Stop"
$TaskName = "GuardBee MCP inventory"
# Exit codes: 2 bad input, 3 no Node.js, 4 cannot protect the key file; MDM reports show them
function Fail([string]$message, [int]$code) { [Console]::Error.WriteLine($message); exit $code }

if (-not $ApiKey) { Fail "No API key: -ApiKey or GUARDBEE_API_KEY" 2 }
if ($Version -notmatch '^\d+\.\d+\.\d+$') { Fail "Version must be exact, e.g. 0.14.1" 2 }
$onWindows = [System.Environment]::OSVersion.Platform -eq "Win32NT"
if ($onWindows) {
  $identity = [System.Security.Principal.WindowsIdentity]::GetCurrent()
  if ($identity.IsSystem) { Fail "Running as SYSTEM: run this as the logged-on user (Intune: logged on credentials = Yes)" 2 }
}

$npx = Get-Command "npx.cmd", "npx" -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $npx) { Fail "npx not found: install Node.js 20 or later first" 3 }
$npxPath = $npx.Source

$dir = Join-Path $env:LOCALAPPDATA "GuardBee"
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$keyFile = Join-Path $dir "api-key"
Set-Content -Path $keyFile -Value $ApiKey -NoNewline -Encoding ascii
if ($onWindows) {
  # Only this user (and SYSTEM, for backups) may read the key
  & icacls.exe $keyFile /inheritance:r /grant:r "$($env:USERDOMAIN)\$($env:USERNAME):(R,W)" "*S-1-5-18:(F)" | Out-Null
  if ($LASTEXITCODE -ne 0) { Fail "icacls failed on $keyFile" 4 }
}
$log = Join-Path $dir "mcp-inventory.log"

$auditorArgs = @("-y", "@guardbee/mcp-config-auditor@$Version", "discover", "--upload")
if ($UploadUrl) { $auditorArgs += "--upload-url=$UploadUrl" }
$auditorArgs += @("--allowlist-from-dashboard", "--grades", "--fail-on=none", "--format=json")
# conhost --headless: no console window flashes on the user's screen
$command = "set GUARDBEE_API_KEY_FILE=$keyFile&& `"$npxPath`" $($auditorArgs -join ' ') > NUL 2>> `"$log`""
$execute = "conhost.exe"
$arguments = "--headless cmd.exe /d /c `"$command`""

if ($DryRun) {
  Write-Output "Task: $TaskName"
  Write-Output "Execute: $execute"
  Write-Output "Arguments: $arguments"
  Write-Output "Key file: $keyFile"
  exit 0
}

$action = New-ScheduledTaskAction -Execute $execute -Argument $arguments
# A random time per machine, so a fleet does not upload at the same minute
$trigger = New-ScheduledTaskTrigger -Daily -At "09:00" -RandomDelay (New-TimeSpan -Hours 8)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 15) -MultipleInstances IgnoreNew
$principal = New-ScheduledTaskPrincipal -UserId "$($env:USERDOMAIN)\$($env:USERNAME)" -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal `
  -Description "Uploads the MCP server inventory to GuardBee (@guardbee/mcp-config-auditor@$Version)" -Force | Out-Null
Start-ScheduledTask -TaskName $TaskName
Write-Output "Installed '$TaskName' for $($env:USERNAME): @guardbee/mcp-config-auditor@$Version daily and now; log: $log"
