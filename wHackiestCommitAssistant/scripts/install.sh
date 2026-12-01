#!/usr/bin/env sh
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"
if command -v python >/dev/null 2>&1 && python -c "import sys" >/dev/null 2>&1; then
  PY_BIN="python"
else
  PY_BIN="python3"
fi
PYTHONPATH="$ROOT_DIR" "$PY_BIN" -m src.cli install-hook --repo "${1:-.}"
