# Ouvre un accès public temporaire à l'application locale (http://localhost:3000) via un tunnel
# Cloudflare gratuit (« quick tunnel », sans compte), le temps d'une démonstration.
#  - écrit l'adresse publique dans BASE_URL (.env.local) : les liens des e-mails pointent vers le tunnel ;
#  - depuis Internet, seules les pages ouvertes depuis un e-mail sont servies (voir proxy.js) ;
#  - Ctrl+C ferme le tunnel et remet BASE_URL=http://localhost:3000.
# Prérequis : cloudflared (winget install Cloudflare.cloudflared) et l'application démarrée (npm run dev).
# Usage : powershell -ExecutionPolicy Bypass -File scripts\tunnel.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$envFile = Join-Path $root '.env.local'
$port = 3000

function Set-EnvValue([string]$key, [string]$value) {
  $lines = @(); if (Test-Path $envFile) { $lines = @(Get-Content $envFile -Encoding UTF8) }
  $found = $false
  $lines = @($lines | ForEach-Object { if ($_ -match "^\s*$key=") { $found = $true; "$key=$value" } else { $_ } })
  if (-not $found) { $lines += "$key=$value" }
  [IO.File]::WriteAllLines($envFile, [string[]]$lines, (New-Object Text.UTF8Encoding $false))
}

$exe = (Get-Command cloudflared -ErrorAction SilentlyContinue).Source
if (-not $exe) {
  foreach ($p in @("$env:ProgramFiles\cloudflared\cloudflared.exe", "${env:ProgramFiles(x86)}\cloudflared\cloudflared.exe")) { if (Test-Path $p) { $exe = $p } }
}
if (-not $exe) { throw 'cloudflared introuvable : winget install Cloudflare.cloudflared' }
try { Invoke-WebRequest "http://localhost:$port/login" -UseBasicParsing -TimeoutSec 60 | Out-Null }
catch { Write-Warning "L'application ne répond pas sur http://localhost:$port : lancez d'abord npm run dev." }

$log = Join-Path $env:TEMP "stelogy-tunnel-$PID.log"
$proc = Start-Process $exe -ArgumentList @('tunnel', '--no-autoupdate', '--url', "http://localhost:$port") -RedirectStandardError $log -NoNewWindow -PassThru
try {
  $url = $null
  for ($i = 0; $i -lt 60 -and -not $url; $i++) {
    Start-Sleep -Seconds 1
    if ($proc.HasExited) { throw "cloudflared s'est arrêté : voir $log" }
    $m = Select-String -Path $log -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($m) { $url = $m.Matches[0].Value }
  }
  if (-not $url) { throw "Adresse du tunnel introuvable : voir $log" }
  Set-EnvValue 'BASE_URL' $url
  Write-Host ''
  Write-Host "  Tunnel ouvert : $url" -ForegroundColor Green
  Write-Host '  Les nouveaux e-mails de signature contiennent cette adresse (BASE_URL mis à jour dans .env.local).'
  Write-Host '  Depuis Internet, seules les pages de signature sont accessibles. Ctrl+C pour fermer.'
  Write-Host ''
  Wait-Process -Id $proc.Id
} finally {
  if (-not $proc.HasExited) { Stop-Process -Id $proc.Id -Force }
  Set-EnvValue 'BASE_URL' "http://localhost:$port"
  Write-Host 'Tunnel fermé, BASE_URL remis à http://localhost:3000.'
}
