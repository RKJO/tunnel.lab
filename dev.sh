#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(pwd)"

# Odpala lokalny dev stack: backend (Django, :8000) i front (Vite, :5174) razem.
# Ctrl+C w tym terminalu zamyka oba.
#
# Opcjonalnie: ./dev.sh <branch> — najpierw przełącza repo na dany branch.
# Odmawia, jeśli drzewo robocze ma niezapisane zmiany, żeby nie zgubić pracy.

if [ "${1-}" ]; then
  if ! git diff --quiet HEAD --; then
    echo "Niezapisane zmiany w drzewie roboczym — zacommituj albo zrób stash przed zmianą brancha." >&2
    exit 1
  fi
  git checkout "$1"
fi

PY="$ROOT/server/.venv/bin/python"
if [ ! -x "$PY" ]; then
  echo "Brak server/.venv — utwórz go najpierw (README, sekcja Backend):" >&2
  echo "  cd server && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt -r requirements-dev.txt" >&2
  exit 1
fi

(cd server && "$PY" manage.py migrate && "$PY" manage.py runserver 8000) &
BACKEND_PID=$!
trap 'kill "$BACKEND_PID" 2>/dev/null' EXIT

npm run dev
