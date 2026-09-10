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

# Baza leży na wolumenie, nie w warstwie obrazu - inaczej ginie przy każdym deployu.
VOLUME /data
ENV DB_PATH=/data/db.sqlite3

CMD ["gunicorn", "config.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "3"]
