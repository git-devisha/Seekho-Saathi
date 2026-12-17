@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"
title Seekho Saathi

echo.
echo  === Seekho Saathi - local start ===
echo.

rem ---- 1. Validate environment -------------------------------------------
where node >nul 2>nul || (echo [x] Node.js 20+ is required: https://nodejs.org & goto :fail)
for /f "tokens=1 delims=v." %%v in ('node -v') do set NODE_MAJOR=%%v
if !NODE_MAJOR! LSS 20 (echo [x] Node.js 20+ required, found & node -v & goto :fail)

set "UV="
where uv >nul 2>nul && set "UV=uv"
if not defined UV if exist "%USERPROFILE%\.local\bin\uv.exe" set "UV=%USERPROFILE%\.local\bin\uv.exe"

set "VENV=backend\.venv"
set "PY=%VENV%\Scripts\python.exe"

rem ---- 2. Python virtual environment --------------------------------------
if not exist "%PY%" (
  echo [..] Creating Python 3.12 virtual environment
  if defined UV (
    "!UV!" venv "%VENV%" --python 3.12 || goto :fail
  ) else (
    py -3.12 -m venv "%VENV%" 2>nul || py -3.11 -m venv "%VENV%" 2>nul || (
      echo [x] Python 3.11+ not found. Install Python 3.12 from https://python.org or install uv: https://docs.astral.sh/uv/
      goto :fail
    )
  )
)

rem ---- 3. Backend dependencies (re-installed only when requirements change) -
fc /b backend\requirements.txt "%VENV%\requirements.installed" >nul 2>nul
if errorlevel 1 (
  echo [..] Installing backend dependencies
  if defined UV (
    "!UV!" pip install -q -r backend\requirements.txt --python "%PY%" || goto :fail
  ) else (
    "%PY%" -m pip install -q -r backend\requirements.txt || goto :fail
  )
  copy /y backend\requirements.txt "%VENV%\requirements.installed" >nul
)

rem ---- 4. Config + database ---------------------------------------------
if not exist ".env" (
  copy /y .env.example .env >nul
  echo [ok] Created .env from .env.example ^(AI_PROVIDER=mock, no API key needed^)
)
if not exist backend\data mkdir backend\data
pushd backend
"..\%PY%" -m alembic upgrade head || (popd & goto :fail)
"..\%PY%" -m app.seed || (popd & goto :fail)
popd

rem ---- 5. Frontend dependencies -----------------------------------------
if not exist frontend\node_modules (
  echo [..] Installing frontend dependencies
  pushd frontend
  call npm install --no-fund --no-audit || (popd & goto :fail)
  popd
)

rem ---- 6. Start ----------------------------------------------------------
echo [..] Starting backend on http://localhost:8000
start "Seekho Saathi - backend" /d backend cmd /k "..\%PY% -m uvicorn app.main:app --host 127.0.0.1 --port 8000"

echo.
echo  Student app : http://localhost:5173
echo  Teacher     : http://localhost:5173/teacher   (demo login in .env: DEMO_TEACHER_EMAIL / DEMO_TEACHER_PASSWORD)
echo  API docs    : http://localhost:8000/docs
echo  Close this window and the backend window to stop.
echo.
cd frontend
call npm run dev -- --host 127.0.0.1
goto :eof

:fail
echo.
echo  Startup failed - see the message above.
pause
exit /b 1
