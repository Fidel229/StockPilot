@echo off
rem Tunnel public StockPilot via Cloudflare Quick Tunnel (gratuit, URL temporaire en *.trycloudflare.com).
rem Relance automatiquement le tunnel s'il se coupe ; l'adresse en cours est ecrite dans data\public\tunnel.log
cd /d "%~dp0"
if not exist "data\public" mkdir "data\public"
:loop
"%~dp0tools\cloudflared.exe" tunnel --no-autoupdate --protocol http2 --edge-ip-version 4 --url http://localhost:3002 >> "data\public\tunnel.log" 2>&1
ping -n 6 127.0.0.1 >nul
goto loop
