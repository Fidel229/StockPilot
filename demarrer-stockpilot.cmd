@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0demarrer-stockpilot.ps1"
if errorlevel 1 pause
