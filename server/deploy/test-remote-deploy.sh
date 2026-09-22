#!/bin/sh
# Test bramki wstępnej z remote-deploy.sh.
#
# Samego wdrożenia nie da się przetestować bez serwera, ale bramka — czyli ta
# część, która decyduje, czy wdrożenie W OGÓLE ma ruszyć — jest w pełni
# sprawdzalna lokalnie na sztucznym HOME.
#
# Uruchomienie: sh server/deploy/test-remote-deploy.sh
set -eu

SKRYPT="$(cd "$(dirname "$0")" && pwd)/remote-deploy.sh"
DOMENA="test.example"
ZIELONE=0
CZERWONE=0

zdaj() { ZIELONE=$((ZIELONE + 1)); echo "  OK    $1"; }
oblej() { CZERWONE=$((CZERWONE + 1)); echo "  BŁĄD  $1"; }

# Świeży, pusty dom na każdy przypadek. `mktemp -d` zamiast stałej ścieżki,
# żeby dwa równoległe uruchomienia nie deptały sobie po katalogach.
nowy_dom() {
  DOM="$(mktemp -d)"
  mkdir -p "$DOM/domains/$DOMENA/public_python"
}

posprzataj() { [ -n "${DOM:-}" ] && rm -rf "$DOM"; }
trap posprzataj EXIT

# Atrapa venv: sam plik wykonywalny wystarczy, bo bramka sprawdza `-x`.
# Co dzieje się PO bramce, testuje dopiero prawdziwe wdrożenie.
dodaj_venv() {
  mkdir -p "$DOM/domains/$DOMENA/venv/bin"
  printf '#!/bin/sh\nexit 66\n' > "$DOM/domains/$DOMENA/venv/bin/python"
  printf '#!/bin/sh\nexit 66\n' > "$DOM/domains/$DOMENA/venv/bin/pip"
  chmod +x "$DOM/domains/$DOMENA/venv/bin/python" "$DOM/domains/$DOMENA/venv/bin/pip"
}

dodaj_kod() { touch "$DOM/domains/$DOMENA/public_python/manage.py"; }
dodaj_env() { echo "DB_ENGINE=postgresql" > "$DOM/domains/$DOMENA/.env"; }

# Zwraca wyjście skryptu (stdout+stderr) w WYNIK i kod wyjścia w KOD.
#
# `set +e` wokół wywołania jest konieczne: bez tego `set -e` z góry pliku
# ubija test w chwili, gdy skrypt zwróci niezerowy kod — czyli dokładnie
# w przypadkach, które tu sprawdzamy. Jedno wywołanie, nie dwa, bo drugie
# powtarzałoby skutki uboczne skryptu.
odpal() {
  ALLOW="${1:-}"
  set +e
  WYNIK="$(HOME="$DOM" DOMAIN="$DOMENA" ALLOW_MISSING_ENV="$ALLOW" sh "$SKRYPT" 2>&1)"
  KOD=$?
  set -e
}

echo "1. Nic nie przygotowane — pełna lista braków, nie tylko pierwszy"
nowy_dom
odpal
[ "$KOD" = "1" ] && zdaj "kod wyjścia 1" || oblej "kod wyjścia $KOD, oczekiwano 1"
for czego in kod venv env; do
  case "$WYNIK" in *"$czego"*) zdaj "wymienia brak: $czego" ;;
    *) oblej "nie wymienia braku: $czego" ;; esac
done
case "$WYNIK" in *"$DOMENA"*) zdaj "podpowiedzi zawierają nazwę domeny" ;;
  *) oblej "podpowiedzi bez nazwy domeny" ;; esac
case "$WYNIK" in *"devil www add"*) zdaj "podaje komendę naprawczą" ;;
  *) oblej "brak komendy naprawczej" ;; esac
posprzataj

# To jest regresja na defekt, przez który wdrożenie mogło zmigrować SQLite
# zamiast Postgresa i zakończyć się „sukcesem" na niewłaściwej bazie.
echo "2. Jest kod i venv, brak .env — MUSI zatrzymać (regresja)"
nowy_dom; dodaj_kod; dodaj_venv
odpal
[ "$KOD" = "1" ] && zdaj "kod wyjścia 1" || oblej "kod wyjścia $KOD, oczekiwano 1"
case "$WYNIK" in *SQLite*) zdaj "tłumaczy, czym to grozi" ;;
  *) oblej "nie tłumaczy powodu" ;; esac
posprzataj

echo "3. ALLOW_MISSING_ENV=1 przepuszcza brak .env"
nowy_dom; dodaj_kod; dodaj_venv
odpal 1
[ "$KOD" != "1" ] && zdaj "bramka przepuszcza (kod $KOD)" || oblej "bramka dalej blokuje"
posprzataj

echo "4. Komplet na miejscu — bramka przepuszcza"
nowy_dom; dodaj_kod; dodaj_venv; dodaj_env
odpal
case "$WYNIK" in *"nie jest przygotowany"*) oblej "bramka blokuje mimo kompletu" ;;
  *) zdaj "bramka przepuszcza" ;; esac
# Za bramką skrypt pada na atrapie venv (exit 66) — to poprawny wynik,
# granica bramki jest zdana.
[ "$KOD" = "66" ] && zdaj "przechodzi do pip (atrapa zwraca 66)" || oblej "za bramką kod $KOD, oczekiwano 66"
case "$WYNIK" in *postgresql*) zdaj "log pokazuje silnik bazy" ;;
  *) oblej "log nie pokazuje silnika bazy" ;; esac
posprzataj

echo ""
echo "Zdane: $ZIELONE, oblane: $CZERWONE"
[ "$CZERWONE" = "0" ] || exit 1
