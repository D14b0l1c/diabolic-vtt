# Changes which campaigns this tabletop offers (docs/installer.md in the repository). Windows PowerShell 5.1 or later:
#   powershell -ExecutionPolicy Bypass -File .\dvtt.ps1 help
#
# The work on the files is done by the application image itself, in a container that is gone afterwards. That container sees
# this folder and the release files, and nothing else: no saved games, no rulebooks, no network, no Docker. Only this script
# stops, starts and checks the tabletop. dvtt is the same for Linux and macOS; keep the two alike.
# Only ASCII in this file: Windows PowerShell 5.1 reads it in the computer's own character set.

function Fail($text) { [Console]::Error.WriteLine($text); exit 1 }

# this script's own options are taken out; the rest goes to the installer as it was typed (a,b without quotes is a list here)
$words = @(); $from = ''; $plan = $false; $yes = $false; $noStart = $false
for ($i = 0; $i -lt $args.Count; $i++) {
  $a = if ($args[$i] -is [array]) { $args[$i] -join ',' } else { [string]$args[$i] }
  switch -CaseSensitive ($a) {
    '--from' { $i++; if ($i -ge $args.Count) { Fail '--from needs the folder of the release files.' }; $from = [string]$args[$i] }
    '--plan' { $plan = $true }
    '--yes' { $yes = $true }
    '--no-start' { $noStart = $true }
    default { $words += $a }
  }
}
$command = if ($words.Count) { $words[0] } else { 'help' }
$start = ($command -eq 'setup') -and -not $noStart
$readonly = $plan -or ($command -eq 'help') -or ($command -eq 'status') -or (($words -join ' ') -like 'packs verify*')

if ($from) {
  $found = Resolve-Path -LiteralPath $from -ErrorAction SilentlyContinue
  if (-not $found -or -not (Test-Path -LiteralPath $from -PathType Container)) { Fail 'There is no folder with that name for --from.' }
  $from = $found.ProviderPath
}
$here = $PSScriptRoot
if (-not (Test-Path -LiteralPath (Join-Path $here 'compose.yaml'))) { Fail 'dvtt.ps1 belongs in the folder of compose.yaml.' }
if (-not $from -and (Test-Path -LiteralPath (Join-Path $here 'release') -PathType Container)) { $from = Join-Path $here 'release' }
if ("$here$from".Contains(',')) { Fail 'Docker cannot be given a folder with a comma in its path. Rename the folder.' }
$hidden = Join-Path $here '.dvtt'; $envFile = Join-Path $here '.env'
$settings = if (Test-Path -LiteralPath $envFile) { '.env' } else { '.env.example' }

# Each sets $script:code. What the program prints is shown, never mixed into a function's answer.
function Compose { & docker compose --env-file $script:settings @args | Out-Host; $script:code = $LASTEXITCODE }
function First($lines) { [string](@($lines) | Where-Object { $_ } | Select-Object -First 1) }
function Running { First (& docker compose --env-file $script:settings ps -q --status running --status restarting diabolic-vtt 2>$null) }

# Helper <'' or ',readonly'> <step> <words>: 0 done, 10 there is more to do, anything else a failure
function Helper($access, $step, $more) {
  $run = @('run', '--rm', '--network', 'none', '--read-only', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--mount', "type=bind,source=$here,target=/install$access")
  if ($from) { $run += @('--mount', "type=bind,source=$from,target=/release,readonly") }
  $run += @('--entrypoint', 'node', $image, 'installer/cli.js', $step, '--install', '/install')
  if ($from) { $run += @('--release', '/release') }
  # Windows PowerShell drops an empty argument, so a value that is not known is not given at all
  $run += @('--image', $image)
  if ($imageId) { $run += @('--image-id', $imageId) }
  if ($containerImage) { $run += @('--container-image', $containerImage) }
  if ($script:running) { $run += '--running' }
  $run += $more
  & docker @run | Out-Host
  $script:code = $LASTEXITCODE
}

# started, healthy, and offering the expected campaigns and not the absent ones: $true or $false
function Start-Tabletop($expect, $absent) {
  Compose up -d diabolic-vtt
  if ($script:code -ne 0) { return $false }
  $check = @('exec', '-T', 'diabolic-vtt', 'node', 'installer/cli.js', 'probe')
  if ($expect) { $check += @('--expect', $expect) }
  if ($absent) { $check += @('--absent', $absent) }
  for ($try = 0; $try -lt 15; $try++) {
    Compose @check
    if ($script:code -eq 0) { return $true }
    if ($script:code -eq 3) { return $false }
    Start-Sleep -Seconds 2
  }
  return $false
}

# finishes or undoes a change that was begun, and starts the tabletop again if it is running now or was when that began
function Recover {
  & docker compose --env-file $script:settings stop diabolic-vtt 2>$null | Out-Null
  Helper '' 'recover' @()
  if ($script:code -ne 0 -and $script:code -ne 10) {
    [Console]::Error.WriteLine('The campaigns could not be put in order. The tabletop is left stopped. Solve what is said above, then run: dvtt.ps1 rollback'); return $false
  }
  if ($script:code -eq 0 -and -not $script:running) { return $true }
  if (Start-Tabletop '' '') { return $true }
  [Console]::Error.WriteLine('The campaigns are in order, but the tabletop does not start as it should. See: docker compose logs diabolic-vtt')
  return $false
}
function Back($why) { [Console]::Error.WriteLine("$why Putting the earlier campaigns back."); $null = Recover; exit 1 }

$held = $null
Push-Location -LiteralPath $here
try {
  & docker compose version 2>$null | Out-Null
  if ($LASTEXITCODE -ne 0) { Fail 'This needs Docker with Compose, running.' }
  $image = First (& docker compose --env-file $settings config --images diabolic-vtt)
  if (-not $image) { Fail 'Which application image to run is not known: set DVTT_IMAGE in .env.' }
  $imageId = First (& docker image inspect -f '{{.Id}}' $image 2>$null)
  if ($imageId -notlike 'sha256:*') {
    Write-Host "The application image $image is not on this computer. Docker downloads it now; it is needed to run the tabletop too."
    & docker pull $image | Out-Host
    if ($LASTEXITCODE -ne 0) { Fail 'The image could not be downloaded. Nothing was changed.' }
    $imageId = First (& docker image inspect -f '{{.Id}}' $image 2>$null)
  }
  $container = First (& docker compose --env-file $settings ps -a -q diabolic-vtt 2>$null)
  $containerImage = if ($container) { First (& docker inspect -f '{{.Config.Image}}' $container 2>$null) } else { '' }
  $running = Running

  if ($readonly) {
    Helper ',readonly' 'preview' $words; $answer = $code
    if ($command -eq 'status') { if ($running) { Write-Host 'The tabletop is running.' } else { Write-Host 'The tabletop is not running.' } }
    if ($answer -eq 10) { $answer = 0 }
    exit $answer
  }

  # One installer at a time: the file stays open, so the lock ends with this process. (dvtt makes a folder of that name.)
  if (-not (Test-Path -LiteralPath $hidden)) { $null = New-Item -ItemType Directory -Path $hidden -ErrorAction SilentlyContinue }
  if (-not (Test-Path -LiteralPath $hidden)) { Fail 'This folder cannot be written to. Nothing was changed.' }
  try { $held = [IO.File]::Open((Join-Path $hidden 'busy'), 'OpenOrCreate', 'ReadWrite', 'None') }
  catch { Fail 'Another installer is at work in this folder. If you are sure that none is, delete .dvtt\busy and run this again.' }

  $open = Join-Path $hidden 'journal.json'; $done = Join-Path $hidden 'journal.done.json'; $undone = Join-Path $hidden 'journal.undone.json'
  if ((Test-Path -LiteralPath $open) -or (Test-Path -LiteralPath $done) -or (Test-Path -LiteralPath $undone)) {
    Write-Host 'An earlier change was interrupted.'
    $wasUndone = -not (Test-Path -LiteralPath $done)
    if (-not (Recover)) { exit 1 }
    # undoing it was the way back that was asked for: do not go back one change more
    if ($command -eq 'rollback' -and $wasUndone) { exit 0 }
    $running = Running
  }

  Helper ',readonly' 'preview' $words; $answer = $code
  if ($answer -ne 0 -and $answer -ne 10) { exit $answer }
  if ($answer -eq 10 -and -not $yes) {
    if ([Console]::IsInputRedirected) { Fail 'Nothing was changed. Add --yes to do this without being asked.' }
    if ((Read-Host 'Go ahead? [y/N]') -notmatch '^(y|yes)$') { Write-Host 'Nothing was changed.'; exit 0 }
  }
  if (-not (Test-Path -LiteralPath $envFile)) {
    Copy-Item -LiteralPath (Join-Path $here '.env.example') -Destination $envFile
    if (-not (Test-Path -LiteralPath $envFile)) { exit 1 }
    $settings = '.env'
  }
  if ($answer -eq 0) {
    if ($start -and -not $running) { if (-not (Start-Tabletop '' '')) { exit 1 } }
    exit 0
  }

  Helper '' 'prepare' $words
  if ($code -ne 10) { exit $code }
  $expect = First (Get-Content -LiteralPath (Join-Path $hidden 'staging/expect')); $absent = First (Get-Content -LiteralPath (Join-Path $hidden 'staging/absent'))
  if ($running) { Compose stop diabolic-vtt; if ($code -ne 0) { Back 'The tabletop could not be stopped.' } }
  Helper '' 'switch' @()
  if ($code -ne 0) { Back 'The campaigns could not be changed.' }
  if ($start -or $running) { if (-not (Start-Tabletop $expect $absent)) { Back 'The tabletop did not come up with the new campaigns.' } }
  Helper '' 'commit' @()
  if ($code -ne 0) {
    if (Test-Path -LiteralPath $open) { Back 'The change could not be finished.' }
    Fail 'The new campaigns are in place, but the last step was not finished. Run the same command again.'
  }
  Write-Host 'Done.'
  if (-not ($start -or $running)) { Write-Host 'The tabletop is not running. Start it with: docker compose up -d' }
}
finally {
  if ($held) { $held.Dispose(); Remove-Item -LiteralPath (Join-Path $hidden 'busy') -ErrorAction SilentlyContinue }
  Pop-Location
}
