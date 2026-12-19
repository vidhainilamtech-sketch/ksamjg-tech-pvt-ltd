@echo off
title KSAMJG - launcher
echo Starting KSAMJG backend (port 8000) and frontend (port 4200)...
rem Database settings (DATABASE_URL = local PostgreSQL) come from backend\.env  - private, never committed
start "KSAMJG Backend" cmd /k "cd /d %~dp0backend && .venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --env-file .env"
start "KSAMJG Frontend" cmd /k "cd /d %~dp0frontend && npx ng serve"
echo Waiting for the site to compile...
timeout /t 15 /nobreak >nul
start "" http://localhost:4200
echo Opened http://localhost:4200 . Close the two server windows to stop.
