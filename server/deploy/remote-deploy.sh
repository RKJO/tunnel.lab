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

# ── Bramka wstępna ────────────────────────────────────────────────────────
#
# Zbiera WSZYSTKIE braki naraz, zanim cokolwiek ruszy stan serwera. Nie
# „pierwszy brak i koniec": kto stawia serwer, ma zobaczyć pełną listę za
# jednym razem, zamiast odkrywać ją po jednym wdrożeniu na brak.
#
# Bramka celowo NIE dostawia niczego sama. Wdrożenie, które po cichu tworzy
# brakujące elementy środowiska, ukrywa fakt, że serwer nie jest przygotowany
# — a `.env` i tak musi wypełnić człowiek.
missing=''
[ -f "$APP_DIR/manage.py" ] || missing="$missing kod"
[ -x "$VENV/bin/python" ]   || missing="$missing venv"

# Brak `.env` ZATRZYMUJE wdrożenie, a nie tylko ostrzega — i nie chodzi
# o same sekrety. Bez tego pliku nie ma `DB_ENGINE`, więc settings.py wchodzi
# w gałąź SQLite i `manage.py migrate` zakłada oraz migruje lokalną bazę
# SQLITE ZAMIAST POSTGRESA, nie mówiąc o tym ani słowa. Wdrożenie kończy się
# wtedy „sukcesem" na pustej, niewłaściwej bazie — i nikt tego nie zauważa aż
# do pierwszego zapisu. ALLOW_MISSING_ENV=1 pomija ten warunek, gdy zmienne
# przychodzą z zewnątrz; ma być świadomą decyzją, nie przypadkiem.
if [ "${ALLOW_MISSING_ENV:-0}" != "1" ] && [ ! -f "$ENV_FILE" ]; then
  missing="$missing env"
fi

if [ -n "$missing" ]; then
  echo "BŁĄD: serwer nie jest przygotowany do wdrożenia ($DOMAIN)." >&2
  echo "Brakuje:$missing" >&2
  echo "" >&2
  case "$missing" in *kod*)
    echo "  kod  — nie ma $APP_DIR/manage.py." >&2
    echo "         Wpis WWW dla $DOMAIN musi być typu python (MyDevil nie zna typu „django”):" >&2
    echo "           devil www list" >&2
    echo "           devil www add $DOMAIN python $VENV/bin/python production" >&2 ;;
  esac
  case "$missing" in *venv*)
    echo "  venv — nie ma $VENV/bin/python. Utwórz PRZED 'devil www add'," >&2
    echo "         bo wpis WWW zapisuje absolutną ścieżkę do interpretera:" >&2
    echo "           python3.12 -m venv $VENV" >&2
    echo "           $VENV/bin/pip install --upgrade pip setuptools wheel" >&2 ;;
  esac
  case "$missing" in *env*)
    echo "  env  — nie ma $ENV_FILE. Bez niego migracje poszłyby w SQLite" >&2
    echo "         zamiast w Postgresa. Wzór: .env.example w repo." >&2
    echo "           nano $ENV_FILE && chmod 600 $ENV_FILE" >&2 ;;
  esac
  echo "" >&2
  echo "Komplet kroków: docs/deploy-mydevil.md, sekcja 1." >&2
  exit 1
fi

# Ten sam plik, który `config/env.py` czyta przy starcie aplikacji. `manage.py`
# musi widzieć DOKŁADNIE tę samą bazę. Django wczytałby go i sam, ale skrypt
# potrzebuje POSE_AUTHOR w shellu.
if [ -f "$ENV_FILE" ]; then
  set -a
  . "$ENV_FILE"
  set +a
fi

# Które wdrożenie i do jakiej bazy — widoczne W LOGU OD RAZU, a nie do
# wydedukowania po fakcie. Bez wartości sekretów, sam fakt konfiguracji.
echo "Wdrożenie: $DOMAIN"
echo "  baza:  ${DB_ENGINE:-sqlite (domyślny)}"
echo "  venv:  $VENV"

cd "$APP_DIR"

# --upgrade, bo requirements pinują tylko dolne granice.
"$VENV/bin/pip" install --quiet --upgrade --no-input -r requirements-prod.txt

# Złe hasło, nieosiągalny host, brak sterownika na FreeBSD — wszystko, co
# może pójść nie tak z połączeniem, ma wyjść ZANIM ruszymy schemat bazy.
# Dotąd pierwszym kontaktem z bazą było `migrate`, czyli najgorszy możliwy
# moment na dowiadywanie się, że hasło jest złe.
"$VENV/bin/python" manage.py check --database default

"$VENV/bin/python" manage.py migrate --noinput

# Zgłoszenia z formularza strony starsze niż 12 miesięcy i nieopłacone zamówienia voucherów
# starsze niż 60 dni (polityka prywatności). Wdrożenie to
# najpewniejszy stały moment bez crona; baza wspólna, więc druga domena nic już nie znajdzie.
"$VENV/bin/python" manage.py purge_inquiries

# Artykuły z repo, których nie ma jeszcze w bazie, jako ukryte szkice; publikuje je właściciel
# w adminie. Tych już dodanych nie zmienia.
"$VENV/bin/python" manage.py add_articles

# Statyki admina i DRF lądują w STATIC_ROOT, czyli w `public/static/` — katalogu,
# który Passenger oddaje bez budzenia Pythona. Robione na serwerze, żeby te
# ~2 MB nie jechały rsynciem przy każdym wdrożeniu.
"$VENV/bin/python" manage.py collectstatic --noinput

# Sama `migrate` zostawia tabelę Pose PUSTĄ, a zapis toru stempluje pierwszy
# waypoint identyfikatorem pozycji — serwer odrzuca wtedy tor błędem
# 400 "unknown pose". Aplikacja wygląda na działającą aż do pierwszej próby
# zapisu, więc katalog pozycji trafia do bazy przy wdrożeniu — ale tylko do PUSTEJ (`--if-empty`):
# potem baza jest źródłem prawdy, a ponowny import wskrzeszałby Pozycje usunięte w aplikacji.
# Świadome odświeżenie katalogu: `manage.py import_poses <dump> --author <konto>` ręcznie.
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
  "$VENV/bin/python" manage.py import_poses "$DOMAIN_DIR/poses-dump.json" --if-empty \
    --author "$POSE_AUTHOR"
fi

# Szkice z filmu z repo (library/film-drafts), każdy raz, jako nieopublikowane Tory. Po katalogu Pozycji:
# szkic wskazuje swoją Pozycję.
"$VENV/bin/python" manage.py add_drafts

# Passenger trzyma stary kod w pamięci procesu — bez restartu wdrożenie jest
# niewidoczne. `devil` bywa poza PATH powłoki nieinteraktywnej, stąd odwrót
# na kanoniczny mechanizm Passengera (dotknięcie tmp/restart.txt).
if command -v devil >/dev/null 2>&1; then
  devil www restart "$DOMAIN"
else
  mkdir -p "$APP_DIR/tmp" && touch "$APP_DIR/tmp/restart.txt"
fi

echo "Wdrożenie zakończone: $DOMAIN"
