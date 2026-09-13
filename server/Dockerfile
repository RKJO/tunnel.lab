FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

# gettext jest potrzebny do compilemessages (Task 10)
RUN apt-get update && apt-get install -y --no-install-recommends gettext \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
# Polecenia manage.py w buildzie dostają DEBUG=1 JAWNIE: nie mają sekretów
# i ich nie potrzebują, a poleganie na domyślnej wartości z settings.py
# wiązałoby build z tym, co jest bezpiecznym domyślnym dla dev.
#
# Katalog server/locale/ pojawi się dopiero w Task 10 (tłumaczenia). Bez niego
# compilemessages nie ma czego kompilować i wywala build z CommandError.
# TASK 10: gdy dodasz server/locale/*.po, USUŃ "|| true" niżej — inaczej
# prawdziwy błąd kompilacji tłumaczeń przejdzie przez build bez ostrzeżenia.
RUN DEBUG=1 python manage.py compilemessages || true

# schema/ leży w repo obok server/, poza kontekstem builda (build: ./server) —
# dociągana jest z dodatkowego kontekstu "schema" zdefiniowanego w compose.yml.
# Bez tego walidacja Pose/Clip w kontenerze pada z FileNotFoundError.
COPY --from=schema . /app/schema
ENV SCHEMA_DIR=/app/schema

# `/admin` to jedyna droga założenia konta instruktora na produkcji, a
# gunicorn z DEBUG=0 nie serwuje statyków sam z siebie — whitenoise potrzebuje
# zebranego drzewa w STATIC_ROOT, nie plików rozrzuconych po aplikacjach.
RUN DEBUG=1 python manage.py collectstatic --noinput

# Baza leży na wolumenie, nie w warstwie obrazu - inaczej ginie przy każdym deployu.
# Katalog zakładany i chown-owany PRZED deklaracją VOLUME: nazwany wolumen
# dziedziczy właściciela z obrazu przy pierwszym użyciu.
RUN useradd --create-home app && mkdir -p /data && chown app:app /data
VOLUME /data
ENV DB_PATH=/data/db.sqlite3

# Proces nie chodzi jako root — w razie dziury w aplikacji napastnik nie
# dostaje roota w kontenerze na dokładkę.
USER app

# /api/me/ nie dotyka bazy; X-Forwarded-Proto omija SECURE_SSL_REDIRECT,
# bo healthcheck puka czystym HTTP od środka.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
    CMD python -c "import urllib.request as u; u.urlopen(u.Request('http://localhost:8000/api/me/', headers={'X-Forwarded-Proto': 'https'}), timeout=4)"

# Migracje przy starcie: kontener wstaje kompletny, bez ręcznego
# `docker compose exec api ... migrate` po każdym deployu z nową migracją.
CMD ["sh", "-c", "python manage.py migrate --noinput && exec gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers 3 --access-logfile -"]
