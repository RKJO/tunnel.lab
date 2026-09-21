"""
Jeden plik `.env` na cały projekt — front i backend.

Vite czyta go sam (`loadEnv` w `vite.config.js`), Django przez `load_env()`
wołane na górze `settings.py`. Dzięki temu adres API, przedrostek frontu,
sekrety i konfiguracja bazy mieszkają w JEDNYM miejscu, a nie w dwóch plikach,
które rozjeżdżają się po pierwszej zmianie.

Plik leży ZAWSZE piętro nad projektem Django:

    repo/.env                        + repo/server/     (dev, CI, compose)
    ~/domains/DOMENA/.env            + …/public_python/ (MyDevil)

To nie jest przypadek — na hostingu `rsync --delete` czyści `public_python/`
przy każdym deployu. Env piętro wyżej jest poza jego zasięgiem, więc sekrety
przeżywają wdrożenie bez żadnej listy wykluczeń.

Prawdziwe zmienne środowiska WYGRYWAJĄ z plikiem (`setdefault`): `compose.yml`
podaje swoje przez `environment:`, CI przez `env:`, a `DEBUG=0 … manage.py
check --deploy` z jednej linijki dalej działa tak, jak działał.
"""
import os
from pathlib import Path


def parse(text):
    """Zwraca pary klucz→wartość z treści pliku env.

    Celowo ubogi format — te same reguły rozumie `set -a; . .env` w shellu
    i `loadEnv` w Vite: `KLUCZ=wartość`, `#` na początku linii to komentarz.
    Bez `export`, bez interpolacji, bez wieloliniowych wartości. Cudzysłowy
    wokół wartości zdejmujemy, bo shell też by je zdjął.
    """
    pairs = {}
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        pairs[key] = value
    return pairs


def load_env(base_dir):
    """Wczytuje `.env` do `os.environ`, nie nadpisując tego, co już ustawione.

    `base_dir` to katalog projektu Django (`settings.BASE_DIR`); plik szukany
    jest piętro wyżej. `ENV_FILE` wskazuje go wprost — przydaje się w testach
    i wtedy, gdy ktoś trzyma sekrety gdzie indziej.

    Zwraca ścieżkę wczytanego pliku albo `None`. Brak pliku to NIE błąd:
    w CI i w kontenerze wszystko przychodzi zmiennymi środowiska.
    """
    override = os.environ.get("ENV_FILE")
    path = Path(override) if override else Path(base_dir).parent / ".env"
    if not path.is_file():
        return None
    for key, value in parse(path.read_text(encoding="utf-8")).items():
        os.environ.setdefault(key, value)
    return path
