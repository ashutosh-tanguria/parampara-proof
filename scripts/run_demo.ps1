$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)
$demoPython = if ($env:PYTHON) { $env:PYTHON } else { ".venv\Scripts\python.exe" }
$demoPort = if ($env:PORT) { $env:PORT } else { "8000" }
& $demoPython scripts/verify_model.py
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm --prefix frontend run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $demoPython scripts/seed_demo.py
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $demoPython -m uvicorn backend.main:app --host 127.0.0.1 --port $demoPort
exit $LASTEXITCODE
