#!/bin/sh
# Test wejścia Passengera — patrz server/passenger_wsgi.py.
#
# Pilnuje awarii, która położyła pierwsze wdrożenie na made4.pl: Passenger
# uruchamiał aplikację systemowym Pythonem bez Django, bo wpis WWW powstał
# przed virtualenvem i zapamiętał tamtą ścieżkę. `manage.py` z venv chodził
# wtedy bez zarzutu, więc nic tego nie wyłapywało aż do 500 z produkcji.
#
# Scenariusz odtwarzany na katalogu tymczasowym, bez serwera:
#   <tmp>/.env                 sekrety (tu: sam SECRET_KEY)
#   <tmp>/venv        -> dowiązanie do server/.venv
#   <tmp>/public_python/       kopia projektu Django
#
# Uruchomienie: sh server/deploy/test-passenger-wsgi.sh
set -eu

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
VENV="$REPO/server/.venv"
SYSTEM_PYTHON="${SYSTEM_PYTHON:-$(command -v python3)}"
ZIELONE=0
CZERWONE=0

zdaj() { ZIELONE=$((ZIELONE + 1)); echo "  OK    $1"; }
oblej() { CZERWONE=$((CZERWONE + 1)); echo "  BŁĄD  $1"; }

if [ ! -x "$VENV/bin/python" ]; then
  echo "Pomijam: brak $VENV (README, sekcja Backend)." >&2
  exit 0
fi

# Przytomność: gdyby systemowy python MIAŁ Django, test niczego by nie dowodził.
if "$SYSTEM_PYTHON" -c "import django" 2>/dev/null; then
  echo "Pomijam: $SYSTEM_PYTHON ma Django, więc scenariusz jest nieodtwarzalny." >&2
  exit 0
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

mkdir -p "$TMP/public_python"
ln -s "$VENV" "$TMP/venv"
cp -r "$REPO/server/config" "$REPO/server/accounts" "$REPO/server/library" \
      "$REPO/server/templates" "$REPO/server/manage.py" \
      "$REPO/server/passenger_wsgi.py" "$TMP/public_python/"
# DEBUG=0 wymaga SECRET_KEY, więc samo wstanie aplikacji dowodzi przy okazji,
# że `config/env.py` znajduje `.env` piętro nad projektem.
printf 'SECRET_KEY=test-only-nie-jest-sekretem-0123456789abcdefghijk\nDEBUG=0\n' > "$TMP/.env"

odpal() {
  set +e
  ( cd "$TMP/public_python" && timeout 60 "$1" passenger_wsgi.py >/dev/null 2>&1 )
  KOD=$?
  set -e
}

echo "1. Zły interpreter, venv obok — ma się podmienić i wstać"
odpal "$SYSTEM_PYTHON"
[ "$KOD" = "0" ] && zdaj "aplikacja wstała mimo pythona bez Django" \
                 || oblej "kod wyjścia $KOD, oczekiwano 0"

echo "2. Właściwy interpreter — wstaje bez podmiany"
odpal "$TMP/venv/bin/python"
[ "$KOD" = "0" ] && zdaj "aplikacja wstała" || oblej "kod wyjścia $KOD, oczekiwano 0"

echo "3. Brak venv — czytelny błąd importu, NIE pętla execl"
rm "$TMP/venv"
odpal "$SYSTEM_PYTHON"
# 124 = timeout, czyli podmiana zapętliła się w nieskończoność.
[ "$KOD" = "124" ] && oblej "pętla execl — timeout" \
                   || zdaj "zakończone bez pętli (kod $KOD)"

echo ""
echo "Zdane: $ZIELONE, oblane: $CZERWONE"
[ "$CZERWONE" = "0" ] || exit 1
