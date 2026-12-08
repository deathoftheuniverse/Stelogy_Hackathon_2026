# Configure l'envoi réel des e-mails (invitations à signer, notifications) dans .env.local.
# Par défaut : Gmail avec un « mot de passe d'application » (compte Google avec validation en 2 étapes :
# https://myaccount.google.com/apppasswords). Le mot de passe est saisi masqué et n'est écrit que dans
# .env.local (ignoré par git). Autre fournisseur (Brevo, Mailjet…) : indiquez son serveur SMTP.
# Usage : powershell -ExecutionPolicy Bypass -File scripts\smtp-setup.ps1   (puis redémarrer npm run dev)
$ErrorActionPreference = 'Stop'
$envFile = Join-Path (Split-Path $PSScriptRoot -Parent) '.env.local'

function Set-EnvValue([string]$key, [string]$value) {
  $lines = @(); if (Test-Path $envFile) { $lines = @(Get-Content $envFile -Encoding UTF8) }
  $found = $false
  $lines = @($lines | ForEach-Object { if ($_ -match "^\s*$key=") { $found = $true; "$key=$value" } else { $_ } })
  if (-not $found) { $lines += "$key=$value" }
  [IO.File]::WriteAllLines($envFile, [string[]]$lines, (New-Object Text.UTF8Encoding $false))
}

$smtpHost = Read-Host 'Serveur SMTP [smtp.gmail.com]'; if (-not $smtpHost) { $smtpHost = 'smtp.gmail.com' }
$port = Read-Host 'Port [587]'; if (-not $port) { $port = '587' }
$user = Read-Host 'Adresse / identifiant SMTP (ex. vous@gmail.com)'
$secure = Read-Host 'Mot de passe (Gmail : mot de passe d''application à 16 lettres)' -AsSecureString
$pass = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)) -replace '\s', ''
$from = Read-Host "Expéditeur affiché [Stelogy RH <$user>]"; if (-not $from) { $from = "Stelogy RH <$user>" }

Set-EnvValue 'SMTP_HOST' $smtpHost
Set-EnvValue 'SMTP_PORT' $port
Set-EnvValue 'SMTP_SECURE' ($(if ($port -eq '465') { 'true' } else { 'false' }))
Set-EnvValue 'SMTP_USER' $user
Set-EnvValue 'SMTP_PASS' $pass
Set-EnvValue 'MAIL_FROM' $from
Write-Host "SMTP enregistré dans $envFile. Redémarrez l'application puis envoyez une invitation de test." -ForegroundColor Green
