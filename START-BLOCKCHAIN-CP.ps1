[CmdletBinding()]
param([switch]$OpenBrowser)

$ErrorActionPreference = 'Stop'
$ProjectRoot = $PSScriptRoot
$FrontendDir = Join-Path $ProjectRoot 'frontend'
$BackendDir = Join-Path $ProjectRoot 'backend'
$BlockchainDir = Join-Path $ProjectRoot 'blockchain'
$RunDir = Join-Path $ProjectRoot '.local-run'
$FrontendUrl = 'http://127.0.0.1:5188'
$BackendUrl = 'http://127.0.0.1:5088'
$RpcUrl = 'http://127.0.0.1:8588'

function Get-Listeners([int]$Port) {
  @(Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)
}

function Get-ProjectProcess([string]$Name) {
  $pidFile = Join-Path $RunDir ($Name + '.pid')
  if (-not (Test-Path -LiteralPath $pidFile)) { return $null }
  $recordedPid = 0
  if (-not [int]::TryParse((Get-Content -LiteralPath $pidFile -Raw).Trim(), [ref]$recordedPid)) { return $null }
  $process = Get-CimInstance Win32_Process -Filter ("ProcessId = {0}" -f $recordedPid) -ErrorAction SilentlyContinue
  if (-not $process -or $process.Name -ne 'cmd.exe') { return $null }
  $command = [string]$process.CommandLine
  $marker = Join-Path $RunDir ($Name + '.log')
  if ($Name -eq 'hardhat') { $marker = Join-Path $BlockchainDir 'node_modules\.bin\hardhat.cmd' }
  if ($command.IndexOf($ProjectRoot, [StringComparison]::OrdinalIgnoreCase) -lt 0 -or
      $command.IndexOf($marker, [StringComparison]::OrdinalIgnoreCase) -lt 0) { return $null }
  return $process
}

function Test-TcpPort([string]$HostName, [int]$Port, [int]$TimeoutMs = 400) {
  $client = [System.Net.Sockets.TcpClient]::new()
  try {
    $iar = $client.BeginConnect($HostName, $Port, $null, $null)
    if (-not $iar.AsyncWaitHandle.WaitOne($TimeoutMs, $false)) { return $false }
    $client.EndConnect($iar)
    return $true
  } catch {
    return $false
  } finally {
    $client.Dispose()
  }
}

function Test-PidIsDescendantOf([int]$ChildPid, [int]$AncestorPid) {
  $current = $ChildPid
  for ($depth = 0; $depth -lt 6; $depth++) {
    if ($current -eq $AncestorPid) { return $true }
    $proc = Get-CimInstance Win32_Process -Filter ("ProcessId = {0}" -f $current) -ErrorAction SilentlyContinue
    if (-not $proc -or -not $proc.ParentProcessId -or $proc.ParentProcessId -eq $current) { return $false }
    $current = [int]$proc.ParentProcessId
  }
  return $false
}

function Assert-PortAvailableOrOwned([string]$Name, [int]$Port) {
  $listeners = Get-Listeners $Port
  if ($listeners.Count -eq 0) { return }
  $owned = Get-ProjectProcess $Name
  $isOwned = $false
  if ($owned) {
    foreach ($l in $listeners) {
      if (Test-PidIsDescendantOf ([int]$l.OwningProcess) ([int]$owned.ProcessId)) {
        $isOwned = $true
        break
      }
    }
  }
  if (-not $isOwned) {
    $owner = Get-Process -Id $listeners[0].OwningProcess -ErrorAction SilentlyContinue
    throw ("Port {0} is occupied by PID {1} ({2}). Left it untouched." -f $Port, $listeners[0].OwningProcess, $owner.ProcessName)
  }
}

function Start-ProjectCommand([string]$Name, [string]$WorkingDirectory, [string]$Command) {
  $logPath = Join-Path $RunDir ($Name + '.log')
  $fullCommand = $Command + ' > "' + $logPath + '" 2>&1'
  if ($Name -eq 'hardhat') { $fullCommand = $Command + ' > NUL 2>&1' }
  $info = [System.Diagnostics.ProcessStartInfo]::new()
  $info.FileName = $env:ComSpec
  $info.Arguments = '/d /s /k "' + $fullCommand + '"'
  $info.WorkingDirectory = $WorkingDirectory
  $info.UseShellExecute = $false
  $info.CreateNoWindow = $true
  $process = [System.Diagnostics.Process]::Start($info)
  if (-not $process) { throw ("Could not start {0}." -f $Name) }
  [System.IO.File]::WriteAllText((Join-Path $RunDir ($Name + '.pid')), [string]$process.Id)
  return $process
}

function Invoke-LocalRpc([string]$Method, [object[]]$Params = @()) {
  $payload = @{ jsonrpc = '2.0'; id = 1; method = $Method; params = $Params } | ConvertTo-Json -Depth 6 -Compress
  $response = Invoke-RestMethod -Method Post -Uri $RpcUrl -ContentType 'application/json' -Body $payload -TimeoutSec 2
  if ($response.error) { throw ("Local RPC method failed: {0}" -f $Method) }
  return $response.result
}

function Wait-For([scriptblock]$Check, [string]$Description) {
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    try { if (& $Check) { return } } catch { }
    Start-Sleep -Milliseconds 500
  }
  throw ("Timed out waiting for {0}. See .local-run logs." -f $Description)
}

try {
  foreach ($required in @($FrontendDir, $BackendDir, $BlockchainDir)) {
    if (-not (Test-Path -LiteralPath (Join-Path $required 'package.json'))) { throw ("Project package missing under {0}." -f $required) }
  }
  if (-not (Get-Command node.exe -ErrorAction SilentlyContinue) -or -not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    throw 'Node.js and npm must be available in PATH.'
  }
  if (-not (Test-Path -LiteralPath (Join-Path $FrontendDir 'node_modules')) -or
      -not (Test-Path -LiteralPath (Join-Path $BackendDir 'node_modules')) -or
      -not (Test-Path -LiteralPath (Join-Path $BlockchainDir 'node_modules'))) {
    throw 'One or more project dependencies are missing. Run npm ci in frontend, backend, and blockchain.'
  }

  New-Item -ItemType Directory -Force -Path $RunDir | Out-Null
  Assert-PortAvailableOrOwned 'hardhat' 8588
  Assert-PortAvailableOrOwned 'backend' 5088
  Assert-PortAvailableOrOwned 'frontend' 5188

  # Ensure PostgreSQL 18.7 in WSL Ubuntu is awake and forwarded on 127.0.0.1:5432
  if (-not (Test-TcpPort '127.0.0.1' 5432) -and (Get-Command wsl.exe -ErrorAction SilentlyContinue)) {
    Write-Host '[START] Waking WSL Ubuntu keepalive so PostgreSQL is reachable on 127.0.0.1:5432.'
    $wslInfo = [System.Diagnostics.ProcessStartInfo]::new()
    $wslInfo.FileName = 'wsl.exe'
    $wslInfo.Arguments = '-d Ubuntu -- sleep infinity'
    $wslInfo.UseShellExecute = $false
    $wslInfo.CreateNoWindow = $true
    $wslProc = [System.Diagnostics.Process]::Start($wslInfo)
    if ($wslProc) {
      [System.IO.File]::WriteAllText((Join-Path $RunDir 'wsl-pg.pid'), [string]$wslProc.Id)
    }
    Wait-For { Test-TcpPort '127.0.0.1' 5432 } 'WSL PostgreSQL on 127.0.0.1:5432'
    Write-Host '[READY] PostgreSQL is reachable on 127.0.0.1:5432.'
  } elseif (Test-TcpPort '127.0.0.1' 5432) {
    Write-Host '[REUSE] PostgreSQL is already listening on 127.0.0.1:5432.'
  }

  $signerFile = Join-Path $RunDir 'local-signer.key'
  if (Test-Path -LiteralPath $signerFile) {
    $localSignerKey = (Get-Content -LiteralPath $signerFile -Raw).Trim()
    if ($localSignerKey -notmatch '^0x[0-9a-fA-F]{64}$') { throw 'The local signer file is invalid. Remove it only after stopping this project.' }
    Push-Location $BlockchainDir
    try {
      $localWallet = (& node.exe -e "const {Wallet}=require('ethers');const w=new Wallet(process.argv[1]);process.stdout.write(w.address)" $localSignerKey).Trim()
    } finally { Pop-Location }
  } else {
    Push-Location $BlockchainDir
    try {
      $walletJson = (& node.exe -e "const {Wallet}=require('ethers');const w=Wallet.createRandom();process.stdout.write(JSON.stringify({key:w.privateKey,address:w.address}))").Trim()
    } finally { Pop-Location }
    $wallet = $walletJson | ConvertFrom-Json
    $localSignerKey = [string]$wallet.key
    $localWallet = [string]$wallet.address
    [System.IO.File]::WriteAllText($signerFile, $localSignerKey, [System.Text.UTF8Encoding]::new($false))
  }

  if ((Get-Listeners 8588).Count -eq 0) {
    $hardhatCli = Join-Path $BlockchainDir 'node_modules\.bin\hardhat.cmd'
    if (-not (Test-Path -LiteralPath $hardhatCli)) { throw 'Hardhat CLI is missing from blockchain/node_modules.' }
    Start-ProjectCommand 'hardhat' $BlockchainDir ('"' + $hardhatCli + '" node --hostname 127.0.0.1 --port 8588') | Out-Null
    Write-Host '[START] Local Hardhat RPC requested on 127.0.0.1:8588.'
  } else {
    Write-Host '[REUSE] Project Hardhat RPC already owns port 8588.'
  }
  Wait-For { (Invoke-LocalRpc 'eth_chainId') -eq '0x7a69' } 'Hardhat chain ID 31337'

  $balance = '0x56BC75E2D63100000'
  [void](Invoke-LocalRpc 'hardhat_setBalance' @($localWallet, $balance))
  $env:BLOCKCHAIN_PRIVATE_KEY = $localSignerKey
  $env:BLOCKCHAIN_RPC_URL = $RpcUrl
  $env:BLOCKCHAIN_CHAIN_ID = '31337'
  $env:BLOCKCHAIN_NETWORK = 'localhost'

  $deploymentPath = Join-Path $BlockchainDir 'deployments\localhost.json'
  $deploymentIsUsable = $false
  if (Test-Path -LiteralPath $deploymentPath) {
    try {
      $deployment = Get-Content -LiteralPath $deploymentPath -Raw | ConvertFrom-Json
      if ([int]$deployment.chainId -eq 31337 -and $deployment.deployerAddress -eq $localWallet -and $deployment.contractAddress) {
        $bytecode = Invoke-LocalRpc 'eth_getCode' @([string]$deployment.contractAddress, 'latest')
        $deploymentIsUsable = ($bytecode -and $bytecode -ne '0x' -and $bytecode -ne '0x0')
      }
    } catch { $deploymentIsUsable = $false }
  }
  if (-not $deploymentIsUsable) {
    Write-Host '[DEPLOY] Deploying EWasteTracker to the local 31337 chain.'
    Push-Location $BlockchainDir
    try {
      & npm.cmd run deploy:local
      if ($LASTEXITCODE -ne 0) { throw 'Local contract deployment failed.' }
    } finally { Pop-Location }
    $deployment = Get-Content -LiteralPath $deploymentPath -Raw | ConvertFrom-Json
  } else {
    Write-Host '[REUSE] Existing local contract deployment is present.'
  }
  $env:BLOCKCHAIN_CONTRACT_ADDRESS = [string]$deployment.contractAddress

  $env:PORT = '5088'
  $env:NODE_ENV = 'development'
  $env:FRONTEND_URL = $FrontendUrl
  $env:FRONTEND_ORIGIN = $FrontendUrl
  $env:CORS_ORIGIN = $FrontendUrl
  $env:PUBLIC_APP_URL = $FrontendUrl
  # Preserve DATABASE_URL and JWT_SECRET from backend/.env; only generate JWT_SECRET if absent.
  $backendEnvPath = Join-Path $BackendDir '.env'
  $hasDatabaseUrl = (Test-Path -LiteralPath $backendEnvPath) -and (Select-String -Path $backendEnvPath -Pattern '^\s*DATABASE_URL\s*=\s*\S+' -Quiet)
  if (-not $hasDatabaseUrl -and -not $env:DATABASE_URL) {
    Write-Host '[WARN] DATABASE_URL is missing from backend/.env. Database-backed API routes will return 503.'
  }
  $hasJwtSecret = (Test-Path -LiteralPath $backendEnvPath) -and (Select-String -Path $backendEnvPath -Pattern '^\s*JWT_SECRET\s*=\s*\S+' -Quiet)
  if (-not $hasJwtSecret -and -not $env:JWT_SECRET) {
    $jwtBytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($jwtBytes) } finally { $rng.Dispose() }
    $env:JWT_SECRET = ([BitConverter]::ToString($jwtBytes) -replace '-', '').ToLowerInvariant()
    [Array]::Clear($jwtBytes, 0, $jwtBytes.Length)
  }

  if ((Get-Listeners 5088).Count -eq 0) {
    Start-ProjectCommand 'backend' $BackendDir 'npm.cmd run dev' | Out-Null
    Write-Host '[START] Backend requested on port 5088 (using DATABASE_URL from backend/.env).'
  } else { Write-Host '[REUSE] Project backend already owns port 5088.' }

  $env:VITE_API_BASE_URL = $BackendUrl + '/api'
  $env:VITE_API_URL = $BackendUrl + '/api'
  if ((Get-Listeners 5188).Count -eq 0) {
    Start-ProjectCommand 'frontend' $FrontendDir 'npm.cmd run dev' | Out-Null
    Write-Host '[START] Frontend requested on port 5188.'
  } else { Write-Host '[REUSE] Project frontend already owns port 5188.' }

  Wait-For { (Invoke-RestMethod -Uri ($BackendUrl + '/api/health') -TimeoutSec 2).status -eq 'healthy' } 'backend health endpoint'
  Wait-For { $page = Invoke-WebRequest -UseBasicParsing -Uri $FrontendUrl -TimeoutSec 2; $page.StatusCode -eq 200 -and $page.Content.Contains('id="root"') } 'Vite frontend page'
  $chainStatus = Invoke-RestMethod -Uri ($BackendUrl + '/api/blockchain/status') -TimeoutSec 6
  if (-not $chainStatus.blockchain.isAvailable -or -not $chainStatus.blockchain.isContractDeployed -or [int]$chainStatus.blockchain.chainId -ne 31337) {
    throw 'Backend is responding, but local blockchain status did not verify the deployed contract.'
  }
  $databaseStatus = $false
  try { $databaseStatus = (Invoke-RestMethod -Uri ($BackendUrl + '/api/health/db') -TimeoutSec 3).status -eq 'healthy' } catch { }

  Write-Host ''
  Write-Host '[READY] Blockchain CP frontend: http://127.0.0.1:5188'
  Write-Host '[READY] Blockchain CP API:      http://127.0.0.1:5088'
  Write-Host '[READY] API health:             http://127.0.0.1:5088/api/health'
  Write-Host '[READY] Database health:        http://127.0.0.1:5088/api/health/db'
  Write-Host '[READY] Blockchain status:      http://127.0.0.1:5088/api/blockchain/status'
  Write-Host '[READY] RPC:                    http://127.0.0.1:8588 (local Hardhat, chain 31337)'
  Write-Host ('[READY] Contract:               {0}' -f $deployment.contractAddress)
  if (-not $databaseStatus) { Write-Host '[WARN] /api/health/db did not report healthy. Verify WSL Ubuntu PostgreSQL is running and backend/.env DATABASE_URL is valid.' }
  else { Write-Host '[READY] Database health:        healthy (PostgreSQL connected)' }
  Write-Host '[INFO] Local signer is stored privately under .local-run and is never printed.'
  if ($OpenBrowser) {
    $chrome = Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'
    if (Test-Path -LiteralPath $chrome) { Start-Process -FilePath $chrome -ArgumentList $FrontendUrl | Out-Null }
    else { Start-Process $FrontendUrl | Out-Null }
  }
} catch {
  Write-Host ('[ERROR] {0}' -f $_.Exception.Message)
  exit 1
}
