"""
Wejście Phusion Passengera na MyDevil.

Passenger importuje ten plik i szuka w nim `application`. Interpreterem jest
python z virtualenva wskazany przy `devil www add` — nic tu nie trzeba
aktywować, to po prostu jego własny python.

Plik leży w `server/`, czyli WEWNĄTRZ drzewa synchronizowanego rsynciem.
To celowe: deploy leci z `--delete`, więc wszystko, co ma przetrwać w
katalogu docelowym, musi pochodzić z repo. Plik dołożony ręcznie na serwerze
zniknąłby przy pierwszym wdrożeniu i położył całą domenę.

Różnica wobec `config/wsgi.py`: tam środowisko wstrzykuje compose, tutaj nie
ma nikogo, kto by je ustawił — Passenger startuje proces z niemal pustym env.
Sekrety wczytuje `config.env.load_env` wołane z `settings.py`; tu zostaje
tylko to, co musi być znane ZANIM Django wstanie.

Sprawdzenie bez przeglądarki, na serwerze:

    ~/domains/DOMENA/venv/bin/python passenger_wsgi.py

Brak wyjścia i brak wyjątku = konfiguracja poprawna.
"""
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent

# Passenger nie gwarantuje katalogu aplikacji w `sys.path` — bez tego pierwsze
# żądanie kończy się `ModuleNotFoundError: config` i pustą stroną 500.
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

# Ten sam strażnik co w `config/wsgi.py`: brak DEBUG w środowisku nie ma prawa
# oznaczać produkcji z DEBUG=1 i zastępczym SECRET_KEY.
os.environ.setdefault("DEBUG", "0")
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

# Import PO ustawieniu środowiska — `config.settings` czyta je przy wczytaniu.
from config.wsgi import application  # noqa: E402

__all__ = ["application"]
