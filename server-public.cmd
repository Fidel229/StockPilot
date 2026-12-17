@echo off
rem Instance publique de démonstration StockPilot (port 3002, base de démo neuve, réglages sécurisés)
cd /d "%~dp0"
set "PORT=3002"
set "STOCKPILOT_DB=%~dp0data\public\stockpilot-public.db"
set "COOKIE_SECURE=true"
set "EXPOSE_RESET_TOKEN=false"
if not exist "data\public" mkdir "data\public"
node server\index.js >> "data\public\server.log" 2>&1
