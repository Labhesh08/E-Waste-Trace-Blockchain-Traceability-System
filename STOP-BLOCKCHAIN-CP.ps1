$ErrorActionPreference = 'Stop'
$ProjectRoot = $PSScriptRoot
$RunDir = Join-Path $ProjectRoot '.local-run'
if (-not (Test-Path -LiteralPath $RunDir)) { Write-Host '[INFO] No Blockchain CP run directory exists.'; exit 0 }

foreach ($name in @('frontend','backend','hardhat')) {
  $pidFile = Join-Path $RunDir ($name + '.pid')
  if (-not (Test-Path -LiteralPath $pidFile)) { continue }
  $recordedPid = 0
  if (-not [int]::TryParse((Get-Content -LiteralPath $pidFile -Raw).Trim(), [ref]$recordedPid)) {
    Write-Host ("[SKIP] Invalid {0} PID record; no process was stopped." -f $name)
    continue
  }
  $process = Get-CimInstance Win32_Process -Filter ("ProcessId = {0}" -f $recordedPid) -ErrorAction SilentlyContinue
  if (-not $process) {
    Remove-Item -LiteralPath $pidFile -Force
    continue
  }
  $command = [string]$process.CommandLine
  $marker = Join-Path $RunDir ($name + '.log')
  if ($name -eq 'hardhat') { $marker = Join-Path $ProjectRoot 'blockchain\node_modules\.bin\hardhat.cmd' }
  if ($process.Name -ne 'cmd.exe' -or
      $command.IndexOf($ProjectRoot, [StringComparison]::OrdinalIgnoreCase) -lt 0 -or
      $command.IndexOf($marker, [StringComparison]::OrdinalIgnoreCase) -lt 0) {
    Write-Host ("[SKIP] {0} PID record no longer identifies its Blockchain CP launcher; left it untouched." -f $name)
    continue
  }
  & taskkill.exe /PID $recordedPid /T /F | Out-Null
  if ($LASTEXITCODE -eq 0) {
    Remove-Item -LiteralPath $pidFile -Force
    Write-Host ("[STOP] Stopped Blockchain CP {0} process tree." -f $name)
  } else {
    Write-Host ("[WARN] Could not stop Blockchain CP {0}; inspect its PID and log." -f $name)
  }
}

$wslPidFile = Join-Path $RunDir 'wsl-pg.pid'
if (Test-Path -LiteralPath $wslPidFile) {
  $wslPid = 0
  if ([int]::TryParse((Get-Content -LiteralPath $wslPidFile -Raw).Trim(), [ref]$wslPid)) {
    $wslProc = Get-Process -Id $wslPid -ErrorAction SilentlyContinue
    if ($wslProc -and $wslProc.ProcessName -eq 'wsl') {
      Stop-Process -Id $wslPid -Force -ErrorAction SilentlyContinue
      Write-Host '[STOP] Stopped WSL PostgreSQL keepalive process.'
    }
  }
  Remove-Item -LiteralPath $wslPidFile -Force -ErrorAction SilentlyContinue
}
Write-Host '[INFO] Other applications and ports were not targeted.'