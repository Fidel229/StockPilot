param([switch]$NoBrowser)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
Set-Location $root

# Déjà démarré ? On ouvre simplement l'application.
$listening = Get-NetTCPConnection -LocalPort 3001 -State Listen -ErrorAction SilentlyContinue
if (-not $listening) {
  $task = Get-ScheduledTask -TaskName 'StockPilot' -ErrorAction SilentlyContinue
  if ($task) {
    # Démarrage via le Planificateur de tâches : le serveur survit à la fermeture du terminal.
    Start-ScheduledTask -TaskName 'StockPilot'
  } else {
    $log = Join-Path $root 'data\server.log'
    $err = Join-Path $root 'data\server.log.err'
    Start-Process -FilePath 'node' `
      -ArgumentList 'server/index.js' `
      -WorkingDirectory $root `
      -WindowStyle Hidden `
      -RedirectStandardOutput $log `
      -RedirectStandardError $err
  }
  Start-Sleep -Seconds 2
}

# Vérification de santé
try {
  $health = Invoke-RestMethod -Uri 'http://localhost:3001/api/health' -TimeoutSec 8
  if (-not $health.ok) { throw 'Réponse de santé invalide.' }
} catch {
  Write-Host "StockPilot n'a pas pu démarrer. Consultez data\server.log.err" -ForegroundColor Red
  exit 1
}

if (-not $NoBrowser) { Start-Process 'http://localhost:3001' }
Write-Host 'StockPilot est en ligne : http://localhost:3001' -ForegroundColor Green
