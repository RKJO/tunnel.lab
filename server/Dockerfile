FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

# gettext jest potrzebny do compilemessages (Task 10)
RUN apt-get update && apt-get install -y --no-install-recommends gettext \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
# Katalog server/locale/ pojawi się dopiero w Task 10 (tłumaczenia). Bez niego
# compilemessages nie ma czego kompilować i wywala build z CommandError.
# TASK 10: gdy dodasz server/locale/*.po, USUŃ "|| true" niżej — inaczej
# prawdziwy błąd kompilacji tłumaczeń przejdzie przez build bez ostrzeżenia.
RUN python manage.py compilemessages || true

# schema/ leży w repo obok server/, poza kontekstem builda (build: ./server) —
# dociągana jest z dodatkowego kontekstu "schema" zdefiniowanego w compose.yml.
# Bez tego walidacja Pose/Clip w kontenerze pada z FileNotFoundError.
COPY --from=schema . /app/schema
ENV SCHEMA_DIR=/app/schema

# `/admin` to jedyna droga założenia konta instruktora na produkcji, a
# gunicorn z DEBUG=0 nie serwuje statyków sam z siebie — whitenoise potrzebuje
# zebranego drzewa w STATIC_ROOT, nie plików rozrzuconych po aplikacjach.
# Build-time DEBUG nie jest ustawiony, więc leci domyślne "1" i SECRET_KEY nie
# jest tu wymagany.
RUN python manage.py collectstatic --noinput

# Baza leży na wolumenie, nie w warstwie obrazu - inaczej ginie przy każdym deployu.
VOLUME /data
ENV DB_PATH=/data/db.sqlite3

CMD ["gunicorn", "config.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "3"]
