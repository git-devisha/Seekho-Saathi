#!/usr/bin/env bash
# Seekho Saathi - local start (macOS / Linux / Git Bash)
set -euo pipefail
cd "$(dirname "$0")"

die() { echo "[x] $*" >&2; exit 1; }

# 1. Validate environment
command -v node >/dev/null || die "Node.js 20+ is required: https://nodejs.org"
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 20 ] || die "Node.js 20+ required, found $(node -v)"

UV=""
command -v uv >/dev/null && UV=uv
[ -z "$UV" ] && [ -x "$HOME/.local/bin/uv" ] && UV="$HOME/.local/bin/uv"

VENV=backend/.venv
PY="$VENV/bin/python"
[ -x "$VENV/Scripts/python.exe" ] && PY="$VENV/Scripts/python.exe"   # Git Bash on Windows

# 2. Python virtual environment
if [ ! -x "$PY" ]; then
  echo "[..] Creating Python 3.12 virtual environment"
  if [ -n "$UV" ]; then "$UV" venv "$VENV" --python 3.12
  else
    PYBIN=$(command -v python3.12 || command -v python3.11 || true)
    [ -n "$PYBIN" ] || die "Python 3.11+ not found. Install Python 3.12 or uv (https://docs.astral.sh/uv/)"
    "$PYBIN" -m venv "$VENV"
  fi
  PY="$VENV/bin/python"; [ -x "$VENV/Scripts/python.exe" ] && PY="$VENV/Scripts/python.exe"
fi

# 3. Backend dependencies (only when requirements change)
if ! cmp -s backend/requirements.txt "$VENV/requirements.installed"; then
  echo "[..] Installing backend dependencies"
  if [ -n "$UV" ]; then "$UV" pip install -q -r backend/requirements.txt --python "$PY"
  else "$PY" -m pip install -q -r backend/requirements.txt; fi
  cp backend/requirements.txt "$VENV/requirements.installed"
fi

# 4. Config + database
[ -f .env ] || { cp .env.example .env; echo "[ok] Created .env (AI_PROVIDER=mock, no API key needed)"; }
mkdir -p backend/data
PYABS="$(cd "$(dirname "$PY")" && pwd)/$(basename "$PY")"
(cd backend && "$PYABS" -m alembic upgrade head && "$PYABS" -m app.seed)

# 5. Frontend dependencies
[ -d frontend/node_modules ] || (cd frontend && npm install --no-fund --no-audit)

# 6. Start
(cd backend && exec "$PYABS" -m uvicorn app.main:app --host 127.0.0.1 --port 8000) &
BACKEND=$!
trap 'kill $BACKEND 2>/dev/null' EXIT INT TERM

echo
echo " Student app : http://localhost:5173"
echo " Teacher     : http://localhost:5173/teacher   (demo login in .env)"
echo " API docs    : http://localhost:8000/docs"
echo " Ctrl+C to stop."
echo
cd frontend && npm run dev -- --host 127.0.0.1
