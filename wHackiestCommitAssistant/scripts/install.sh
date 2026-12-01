#!/usr/bin/env sh
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"
PYTHONPATH="$ROOT_DIR" python3 -m src.cli install-hook --repo "${1:-.}"
