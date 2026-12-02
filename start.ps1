<#
.SYNOPSIS
    Starts the FastAPI backend (port 8000) and Vite React frontend (port 5173).
#>
$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $RootDir

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    $LocalNode = Join-Path $env:LOCALAPPDATA "Programs\nodejs"
    if (Test-Path (Join-Path $LocalNode "node.exe")) {
        $env:PATH = "$LocalNode;$env:PATH"
    } else {
        Write-Error "Node.js not found on PATH or in $LocalNode. Please install Node.js LTS."
        exit 1
    }
}

$UvicornExe = Join-Path $RootDir ".venv\Scripts\uvicorn.exe"
if (-not (Test-Path $UvicornExe)) {
    $UvicornCmd = Get-Command uvicorn -ErrorAction SilentlyContinue
    if (-not $UvicornCmd) {
        Write-Error "uvicorn not found. Create .venv and run: pip install -r requirements.txt"
        exit 1
    }
    $UvicornExe = $UvicornCmd.Source
}

Write-Host "Starting FastAPI backend on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
$BackendProc = Start-Process -FilePath $UvicornExe `
    -ArgumentList "backend.main:app", "--reload", "--host", "127.0.0.1", "--port", "8000" `
    -WorkingDirectory $RootDir -NoNewWindow -PassThru

Write-Host "Starting Vite frontend on http://127.0.0.1:5173 ..." -ForegroundColor Cyan
$FrontendDir = Join-Path $RootDir "frontend"
$FrontendProc = Start-Process -FilePath "npm.cmd" `
    -ArgumentList "run", "dev" `
    -WorkingDirectory $FrontendDir -NoNewWindow -PassThru

Write-Host ""
Write-Host "LBO Deal Screener is running:" -ForegroundColor Green
Write-Host "  Frontend: http://127.0.0.1:5173  (http://localhost:5173)"
Write-Host "  API Docs: http://127.0.0.1:8000/docs  (http://localhost:8000/docs)"
Write-Host "Press Ctrl+C to stop both servers." -ForegroundColor Yellow

try {
    while (-not $BackendProc.HasExited -and -not $FrontendProc.HasExited) {
        Start-Sleep -Seconds 1
    }
} finally {
    if ($BackendProc -and -not $BackendProc.HasExited) { Stop-Process -Id $BackendProc.Id -Force -ErrorAction SilentlyContinue }
    if ($FrontendProc -and -not $FrontendProc.HasExited) { Stop-Process -Id $FrontendProc.Id -Force -ErrorAction SilentlyContinue }
}
