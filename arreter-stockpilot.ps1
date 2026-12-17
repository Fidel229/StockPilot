$task = Get-ScheduledTask -TaskName 'StockPilot' -ErrorAction SilentlyContinue
if ($task) { Stop-ScheduledTask -TaskName 'StockPilot' -ErrorAction SilentlyContinue }

Start-Sleep -Milliseconds 500
$conn = Get-NetTCPConnection -LocalPort 3001 -State Listen -ErrorAction SilentlyContinue
if ($conn) {
  Stop-Process -Id $conn[0].OwningProcess -Force
  Write-Host 'StockPilot a été arrêté.' -ForegroundColor Yellow
} else {
  Write-Host 'StockPilot ne tourne pas actuellement.' -ForegroundColor Gray
}
