@echo off
cd /d "%~dp0"
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
if %errorlevel% neq 0 (
    if exist "%~dp0.venv\Scripts\uvicorn.exe" (
        start "" /B "%~dp0.venv\Scripts\uvicorn.exe" backend.main:app --host 127.0.0.1 --port 8000 > "%TEMP%\lbo_deal_screener.log" 2>&1
    ) else (
        start "" /B uvicorn backend.main:app --host 127.0.0.1 --port 8000 > "%TEMP%\lbo_deal_screener.log" 2>&1
    )
    timeout /t 2 /nobreak >nul
)
start "" "http://127.0.0.1:8000"
