#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
demo_python="${PYTHON:-.venv/bin/python}"
"$demo_python" scripts/verify_model.py
npm --prefix frontend run build
"$demo_python" scripts/seed_demo.py
exec "$demo_python" -m uvicorn backend.main:app --host 127.0.0.1 --port "${PORT:-8000}"
