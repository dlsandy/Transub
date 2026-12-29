#!/usr/bin/env bash
# Create the macOS engine runtime (transub-engine/runtime-mac) as a Python 3.12 venv.
# Mirrors the Windows embedded-CPython layout expected by engine-runtime-env.js:
#   runtime-mac/bin/python -m transub_engine serve
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENGINE_DIR="$ROOT/transub-engine"
VENV="$ENGINE_DIR/runtime-mac"
PKG_SRC="$ENGINE_DIR/runtime/Lib/site-packages/transub_engine"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "[setup-engine-mac] macOS only (got $(uname -s))" >&2
  exit 1
fi

mkdir -p "$VENV"
if [[ ! -x "$VENV/bin/python" ]]; then
  if command -v uv >/dev/null 2>&1; then
    uv venv "$VENV" --python 3.12
  else
    PY="$(command -v python3.12 || true)"
    if [[ -z "$PY" ]]; then
      echo "[setup-engine-mac] need uv or python3.12 (e.g. brew install python@3.12)" >&2
      exit 1
    fi
    "$PY" -m venv "$VENV"
  fi
fi

PY="$VENV/bin/python"
if command -v uv >/dev/null 2>&1; then
  uv pip install --python "$PY" pip setuptools wheel fastapi "uvicorn[standard]" pydantic numpy httpx packaging "huggingface-hub>=0.21.0"
else
  "$PY" -m pip install --upgrade pip setuptools wheel
  "$PY" -m pip install fastapi "uvicorn[standard]" pydantic numpy httpx packaging "huggingface-hub>=0.21.0"
fi

# Share the engine sources tracked in git (runtime/Lib/site-packages/transub_engine).
SITE="$("$PY" -c 'import sysconfig; print(sysconfig.get_paths()["purelib"])')"
ln -sfn "$PKG_SRC" "$SITE/transub_engine"

echo "[setup-engine-mac] ready: $PY -m transub_engine"
