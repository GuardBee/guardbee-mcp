# Removes the GuardBee MCP inventory task, its API key and its log (as the logged-on user).
$ErrorActionPreference = "Stop"
$TaskName = "GuardBee MCP inventory"
Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
$dir = Join-Path $env:LOCALAPPDATA "GuardBee"
Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path $dir "api-key"), (Join-Path $dir "mcp-inventory.log")
if ((Test-Path $dir) -and -not (Get-ChildItem $dir)) { Remove-Item $dir }
Write-Output "Removed '$TaskName' for $($env:USERNAME)"
