[CmdletBinding()]
param(
  [switch]$Setup,
  [switch]$Rebuild,
  [switch]$Lan,
  [switch]$Public,
  [switch]$Desktop,
  [int]$Port = 3001
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$ServerDir = Join-Path $Root "server"
$FrontendDir = Join-Path $Root "frontend"
$ToolsDir = Join-Path $Root "tools"

function Write-Step([string]$Message) {
  Write-Host "==> $Message" -ForegroundColor Magenta
}

function Stop-Script([string]$Message) {
  Write-Host "ERROR: $Message" -ForegroundColor Red
  exit 1
}

function Invoke-Npm([string]$Directory, [string[]]$Arguments) {
  Push-Location $Directory
  try {
    & npm @Arguments
    if ($LASTEXITCODE -ne 0) {
      Stop-Script ("npm " + ($Arguments -join " ") + " failed in " + $Directory)
    }
  }
  finally {
    Pop-Location
  }
}

# ---------------------------------------------------------------- desktop mode
if ($Desktop) {
  $exe = Join-Path $Root "release\win-unpacked\GAMEHUB Store.exe"
  if (Test-Path $exe) {
    Write-Step "Starting GAMEHUB Store desktop app"
    Start-Process -FilePath $exe
    exit 0
  }
  Write-Host "Packaged app not found (run 'npm run dist' first). Starting Electron in development mode..." -ForegroundColor Yellow
  Push-Location $Root
  if (-not (Test-Path (Join-Path $Root "node_modules\electron"))) {
    & npm install --no-audit --no-fund
  }
  if (-not (Test-Path (Join-Path $ServerDir "dist\server.cjs"))) {
    & node scripts/build-server.mjs
  }
  & npm start
  exit $LASTEXITCODE
}

# ---------------------------------------------------------------- prerequisites
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Stop-Script "Node.js 20 or newer is required. Install it from https://nodejs.org and run this script again."
}

function Initialize-Database {
  Write-Step "Preparing the database"
  Push-Location $ServerDir
  try {
    & npx prisma generate
    if ($LASTEXITCODE -ne 0) { Stop-Script "prisma generate failed." }
    & npx prisma db push
    if ($LASTEXITCODE -ne 0) { Stop-Script "prisma db push failed. Stop any running GAMEHUB server first." }
    & npm run db:seed
    if ($LASTEXITCODE -ne 0) { Stop-Script "Database seed failed." }
  }
  finally {
    Pop-Location
  }
}

# ---------------------------------------------------------------- server
if ($Setup -or -not (Test-Path (Join-Path $ServerDir "node_modules"))) {
  Write-Step "Installing server dependencies"
  Invoke-Npm $ServerDir @("install", "--no-audit", "--no-fund")
  Initialize-Database
}
elseif (-not (Test-Path (Join-Path $ServerDir "prisma\dev.db"))) {
  Initialize-Database
}

# ---------------------------------------------------------------- storefront
if ($Setup -or -not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
  Write-Step "Installing storefront dependencies"
  Invoke-Npm $FrontendDir @("install", "--no-audit", "--no-fund")
}

if ($Rebuild -or -not (Test-Path (Join-Path $FrontendDir "dist\index.html"))) {
  Write-Step "Building the storefront"
  Invoke-Npm $FrontendDir @("run", "build")
}

# ---------------------------------------------------------------- server process
$bindHost = "127.0.0.1"
if ($Lan -or $Public) { $bindHost = "0.0.0.0" }

$env:PORT = "$Port"
$env:HOST = $bindHost

$pin = "4826"
$envFile = Join-Path $ServerDir ".env"
if (Test-Path $envFile) {
  $match = Select-String -Path $envFile -Pattern '^\s*ADMIN_PIN\s*=\s*(.+?)\s*$' | Select-Object -First 1
  if ($match) { $pin = $match.Matches[0].Groups[1].Value.Trim() }
}

$serverOut = Join-Path $env:TEMP "gamehub-server-$Port.out.log"
$serverErr = Join-Path $env:TEMP "gamehub-server-$Port.err.log"
Remove-Item $serverOut, $serverErr -Force -ErrorAction SilentlyContinue

Write-Step "Starting GAMEHUB Store server on port $Port ($bindHost)"
$server = Start-Process -FilePath "cmd.exe" -ArgumentList "/c", "npm start" -WorkingDirectory $ServerDir -WindowStyle Hidden -RedirectStandardOutput $serverOut -RedirectStandardError $serverErr -PassThru

function Stop-Server {
  try {
    Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
      ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
  }
  catch { }
  if ($server -and -not $server.HasExited) {
    try { $server.Kill() } catch { }
  }
}

$ready = $false
for ($i = 0; $i -lt 80; $i++) {
  Start-Sleep -Milliseconds 500
  try {
    $health = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/health" -TimeoutSec 1
    if ($health.status -eq "ok") { $ready = $true; break }
  }
  catch { }
  if ($server.HasExited) { break }
}

if (-not $ready) {
  Stop-Server
  Write-Host "--- server output ---" -ForegroundColor Yellow
  if (Test-Path $serverOut) { Get-Content $serverOut -Tail 15 }
  if (Test-Path $serverErr) { Get-Content $serverErr -Tail 15 }
  Stop-Script "The server did not become ready on port $Port. Is the port already in use? Try -Port 3002."
}

# ---------------------------------------------------------------- public tunnel
$tunnel = $null
try {
  if ($Public) {
    Write-Step "Opening a temporary public link with Cloudflare Quick Tunnel"
    if (-not (Test-Path $ToolsDir)) { New-Item -ItemType Directory -Path $ToolsDir | Out-Null }
    $cloudflared = Join-Path $ToolsDir "cloudflared.exe"
    if (-not (Test-Path $cloudflared)) {
      Write-Step "Downloading cloudflared.exe"
      [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
      try {
        Invoke-WebRequest -Uri "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe" -OutFile $cloudflared -UseBasicParsing
      }
      catch {
        Stop-Script "Could not download cloudflared.exe. Check the internet connection or run without -Public."
      }
    }
    $tunnelLog = Join-Path $env:TEMP "gamehub-tunnel-$Port.log"
    Remove-Item $tunnelLog -Force -ErrorAction SilentlyContinue
    $tunnel = Start-Process -FilePath $cloudflared -ArgumentList "tunnel", "--url", "http://127.0.0.1:$Port", "--no-autoupdate", "--logfile", $tunnelLog -WindowStyle Hidden -PassThru
    $publicUrl = $null
    for ($i = 0; $i -lt 60; $i++) {
      Start-Sleep -Milliseconds 500
      if (Test-Path $tunnelLog) {
        $found = Select-String -Path $tunnelLog -Pattern "https://[a-z0-9-]+\.trycloudflare\.com" -AllMatches | Select-Object -First 1
        if ($found) { $publicUrl = $found.Matches[0].Value; break }
      }
      if ($tunnel.HasExited) { break }
    }
    if ($publicUrl) {
      Write-Host ""
      Write-Host "Public link (temporary, works while this window stays open):" -ForegroundColor Cyan
      Write-Host "  $publicUrl" -ForegroundColor Cyan
      Write-Host "  $publicUrl/admin  (staff dashboard)" -ForegroundColor Cyan
    }
    else {
      Write-Host "Could not read the public URL. Check $tunnelLog" -ForegroundColor Yellow
    }
  }

  Write-Host ""
  Write-Host "GAMEHUB Store is running" -ForegroundColor Green
  Write-Host "  Storefront:      http://127.0.0.1:$Port/"
  Write-Host "  Staff dashboard: http://127.0.0.1:$Port/admin   (PIN: $pin)"
  if ($Lan) {
    $lanIp = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
      Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" } |
      Select-Object -First 1).IPAddress
    if ($lanIp) {
      Write-Host "  Tablets on LAN:  http://${lanIp}:$Port/"
    }
    else {
      Write-Host "  LAN mode is on, but no local IPv4 address was found." -ForegroundColor Yellow
    }
  }
  Write-Host "  Server log:      $serverOut"
  Write-Host ""
  Write-Host "Press Enter to stop GAMEHUB Store..."
  [void](Read-Host)
}
finally {
  Write-Step "Stopping GAMEHUB Store"
  if ($tunnel -and -not $tunnel.HasExited) {
    try { $tunnel.Kill() } catch { }
  }
  Stop-Server
}
