@echo off
rem Demarre l'instance publique (base de demonstration separee) et le tunnel Internet, puis affiche l'adresse.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "foreach ($n in 'StockPilot-Public','StockPilot-Tunnel') { $t = Get-ScheduledTask -TaskName $n -ErrorAction SilentlyContinue; if (-not $t) { Write-Host ('Tache manquante : ' + $n + ' (relancez l''installation des taches).'); continue }; if ($t.State -ne 'Running') { Start-ScheduledTask -TaskName $n } }"
ping -n 9 127.0.0.1 >nul
call "%~dp0adresse-publique.cmd"
