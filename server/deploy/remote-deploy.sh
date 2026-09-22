#!/bin/sh
# Zdalna część wdrożenia — uruchamiana przez ssh z joba `deploy` w ci.yml.
#
# POSIX sh, nie bash: powłoka logowania na FreeBSD bywa tcsh, a bash nie jest
# na MyDevil zagwarantowany.
#
# Skrypt leży w repo, a nie w jednolinijkowcu w YAML-u, z dwóch powodów: da się
# go przeczytać w code review i da się go uruchomić ręcznie na serwerze, kiedy
# trzeba zdiagnozować wdrożenie bez odpalania całego pipeline'u.
#
# Wymaga w środowisku: DOMAIN. Reszta wyliczana ze ścieżek domeny.
set -eu

: "${DOMAIN:?ustaw DOMAIN}"

DOMAIN_DIR="$HOME/domains/$DOMAIN"
APP_DIR="$DOMAIN_DIR/public_python"
VENV="${VENV:-$DOMAIN_DIR/venv}"
ENV_FILE="${ENV_FILE:-$DOMAIN_DIR/.env}"

# Ten sam plik, który `config/env.py` czyta przy starcie aplikacji. `manage.py`
# musi widzieć DOKŁADNIE tę samą bazę — inaczej migracje poszłyby do SQLite
# obok działającego Postgresa i nikt by tego nie zauważył aż do pierwszego
# zapisu. Django wczytałby go i sam, ale skrypt potrzebuje POSE_AUTHOR w shellu.
if [ -f "$ENV_FILE" ]; then
  set -a
  . "$ENV_FILE"
  set +a
else
  echo "UWAGA: brak $ENV_FILE — aplikacja wstanie bez sekretów." >&2
fi

cd "$APP_DIR"

# --upgrade, bo requirements pinują tylko dolne granice.
"$VENV/bin/pip" install --quiet --upgrade --no-input -r requirements-prod.txt

"$VENV/bin/python" manage.py migrate --noinput

# Statyki admina i DRF lądują w STATIC_ROOT, czyli w `public/static/` — katalogu,
# który Passenger oddaje bez budzenia Pythona. Robione na serwerze, żeby te
# ~2 MB nie jechały rsynciem przy każdym wdrożeniu.
"$VENV/bin/python" manage.py collectstatic --noinput

# Sama `migrate` zostawia tabelę Pose PUSTĄ, a zapis toru stempluje pierwszy
# waypoint identyfikatorem pozycji — serwer odrzuca wtedy tor błędem
# 400 "unknown pose". Aplikacja wygląda na działającą aż do pierwszej próby
# zapisu, więc katalog pozycji dogania kod przy każdym wdrożeniu.
# `import_poses` robi update_or_create, czyli powtórzenie jest bezpieczne.
if [ -z "${POSE_AUTHOR:-}" ]; then
  echo "POMINIĘTE: import katalogu pozycji — brak POSE_AUTHOR w $ENV_FILE." >&2
elif ! "$VENV/bin/python" manage.py shell -c \
    "import sys; from django.contrib.auth.models import User; \
     sys.exit(0 if User.objects.filter(username='$POSE_AUTHOR').exists() else 1)"; then
  # Pierwsze wdrożenie idzie PRZED założeniem konta instruktora (bez migracji
  # nie ma gdzie go założyć). Głośna notka zamiast czerwonego deployu — konto
  # zakłada się w /admin, a następne wdrożenie samo dowiezie pozycje.
  echo "POMINIĘTE: konto '$POSE_AUTHOR' jeszcze nie istnieje — załóż je w /admin." >&2
else
  "$VENV/bin/python" manage.py import_poses "$DOMAIN_DIR/poses-dump.json" \
    --author "$POSE_AUTHOR"
fi

# Passenger trzyma stary kod w pamięci procesu — bez restartu wdrożenie jest
# niewidoczne. `devil` bywa poza PATH powłoki nieinteraktywnej, stąd odwrót
# na kanoniczny mechanizm Passengera (dotknięcie tmp/restart.txt).
if command -v devil >/dev/null 2>&1; then
  devil www restart "$DOMAIN"
else
  mkdir -p "$APP_DIR/tmp" && touch "$APP_DIR/tmp/restart.txt"
fi

echo "Wdrożenie zakończone: $DOMAIN"
