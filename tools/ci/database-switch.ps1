# docs/engineering/switching-to-the-database.md, "Without Docker", from start to end on Windows, in the PowerShell that Windows has:
# the commands of the page are taken from the page and run as they stand, with a real server on port 3000 in between. The server is
# stopped with Ctrl+C as a person does it, and once killed. For a throwaway checkout (CI): it makes ./vtt-data and ../diabolic-backups.
#
#   powershell -File tools/ci/database-switch.ps1
param([int]$SendCtrlC = 0)
$ErrorActionPreference = "Stop"

# Ctrl+C for a server in a console of its own. In a process of its own, because it leaves this one's console for it.
if ($SendCtrlC) {
  Add-Type -Namespace Vtt -Name Console -MemberDefinition @'
[DllImport("kernel32.dll", SetLastError = true)] public static extern bool FreeConsole();
[DllImport("kernel32.dll", SetLastError = true)] public static extern bool AttachConsole(uint id);
[DllImport("kernel32.dll", SetLastError = true)] public static extern bool SetConsoleCtrlHandler(IntPtr handler, bool add);
[DllImport("kernel32.dll", SetLastError = true)] public static extern bool GenerateConsoleCtrlEvent(uint what, uint group);
'@
  [void][Vtt.Console]::FreeConsole()
  if (-not [Vtt.Console]::AttachConsole([uint32]$SendCtrlC)) { exit 3 }
  [void][Vtt.Console]::SetConsoleCtrlHandler([IntPtr]::Zero, $true)
  if (-not [Vtt.Console]::GenerateConsoleCtrlEvent(0, 0)) { exit 4 }
  Start-Sleep -Milliseconds 500
  exit 0
}

Set-Location (Join-Path $PSScriptRoot "../..")
foreach ($made in "vtt-data", "vtt-data-db", "vtt-data-check", "vtt-data-files", "../diabolic-backups") { if (Test-Path $made) { throw "$made is there already: this is only for a throwaway checkout." } }
$base = "http://127.0.0.1:3000"
$page = Get-Content "docs/engineering/switching-to-the-database.md" -Raw -Encoding UTF8
$commands = @([regex]::Matches(($page -split "## With Docker")[0], "(?m)^ *(node tools/[^\r\n]+)") | ForEach-Object { $_.Groups[1].Value })
if ($commands.Count -ne 7) { throw "The page has $($commands.Count) commands and not 7: look at this script again." }

# Runs a command of the page with the name of the newest backup in it.
function Invoke-Page([string]$line, [string]$expected) {
  $newest = Get-ChildItem "../diabolic-backups" | Sort-Object Name | Select-Object -Last 1 -ExpandProperty Name
  if ($newest) { $line = $line -replace "diabolic-vtt-backup-20260102T183000Z", $newest }
  Write-Host "`nPS> $line"
  $text = Invoke-Expression $line | Out-String
  Write-Host $text
  if ($LASTEXITCODE) { throw "It ended with $LASTEXITCODE." }
  if ($text -notmatch $expected -or $text -cmatch "FAIL|BLOCKS") { throw "It did not say: $expected" }
}
function Start-Server([string]$data, [switch]$database) {
  $env:DATA_DIR = $data
  if ($database) { $env:EXPERIMENTAL_DATABASE = "1" } elseif (Test-Path Env:EXPERIMENTAL_DATABASE) { Remove-Item Env:EXPERIMENTAL_DATABASE }
  Write-Host "`nPS> node app/server.js   (DATA_DIR=$data, EXPERIMENTAL_DATABASE=$env:EXPERIMENTAL_DATABASE)"
  $p = Start-Process node -ArgumentList "app/server.js" -PassThru -WindowStyle Hidden -RedirectStandardOutput "server-out.log" -RedirectStandardError "server-err.log"
  [void]$p.Handle # without it the exit code is not kept
  $script:server = $p
}
function Wait-Server {
  node tools/ci/smoke-health.js --url $base --timeout 90
  if ($LASTEXITCODE) { Get-Content server-out.log, server-err.log; throw "The server is not healthy." }
}
function Stop-Server {
  $c = Start-Process powershell -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$PSCommandPath`"", "-SendCtrlC", $server.Id -PassThru -WindowStyle Hidden -Wait
  if ($c.ExitCode) { throw "Ctrl+C could not be sent ($($c.ExitCode))." }
  if (-not $server.WaitForExit(15000)) { throw "The server did not stop at Ctrl+C." }
  if ($server.ExitCode) { Get-Content server-out.log, server-err.log; throw "The server ended with $($server.ExitCode)." }
  Write-Host "stopped with Ctrl+C"
}
function Use-Table { node tools/ci/table.js $base @args; if ($LASTEXITCODE) { Get-Content server-out.log, server-err.log; throw "The table is not as it should be." } }
function Get-Sums([string]$dir) { (Get-ChildItem $dir -Recurse -File | Sort-Object FullName | ForEach-Object { $_.FullName + " " + (Get-FileHash $_.FullName).Hash }) -join "`n" }

try {
  Start-Server "./vtt-data"; Wait-Server
  Use-Table --say "Before the switch." --picture
  Stop-Server
  $before = Get-Sums "vtt-data"

  mkdir "../diabolic-backups" | Out-Null
  Invoke-Page $commands[0] "(?m)^DONE"
  Invoke-Page $commands[1] "(?m)^DONE"
  Invoke-Page $commands[2] "Dry run: nothing was written"
  Invoke-Page $commands[3] "read back whole and the same as the files, not in use"
  Invoke-Page $commands[4] "(?m)^compared "
  Invoke-Page $commands[5] "unchanged.*, in use"

  Start-Server "./vtt-data-db" -database; Wait-Server
  Use-Table --has "Before the switch." --say "Played from the database."
  Stop-Process -Id $server.Id -Force; $server.WaitForExit() # as the Task Manager or a power cut ends it
  Write-Host "killed"
  Start-Server "./vtt-data-db" -database; Wait-Server
  Use-Table --has "Before the switch." --has "Played from the database." --say "After it was killed."
  Stop-Server
  if (Test-Path "vtt-data-db/db/owner.json") { throw "The server did not give up its folder in order." }

  Invoke-Page $commands[0].Replace("./vtt-data ", "./vtt-data-db ") "in the database"
  Invoke-Page $commands[1] "plays from its database"
  Start-Server "./vtt-data-db"
  if (-not $server.WaitForExit(30000)) { throw "A server that plays from files started on the folder of the database." }
  if ($server.ExitCode -ne 1 -or -not (Select-String -Quiet "THE SERVER DID NOT START" server-err.log)) { throw "It ended with $($server.ExitCode)." }
  Write-Host "refused, as it should be"

  Invoke-Page $commands[6] "(?m)^exported "
  Start-Server "./vtt-data-files"; Wait-Server
  Use-Table --has "Before the switch." --has "Played from the database." --has "After it was killed." --say "From files again."
  Stop-Server
  if ((Get-Sums "vtt-data") -ne $before) { throw "The old folder was changed." }
  Start-Server "./vtt-data"; Wait-Server
  Use-Table --has "Before the switch."
  Stop-Server

  # a drive letter that stands for a folder on the network is found out: SQLite's locks cannot be trusted there
  net use V: "\\localhost\$((Get-Location).Drive.Name)$"
  if ($LASTEXITCODE) { throw "There is no network drive to try." }
  $text = cmd /c "node tools/import_saved_games.js --source ./vtt-data-files --target V:\vtt-data-network 2>&1" | Out-String
  Write-Host $text
  net use V: /delete
  if ($text -notmatch "FILESYSTEM_UNSUPPORTED") { throw "A database on a network drive was not refused." }
  Write-Host "`nDONE  there and back"
} finally { if ($server -and -not $server.HasExited) { $server.Kill() } }
