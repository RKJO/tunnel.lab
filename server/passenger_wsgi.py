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

# ── Właściwy interpreter ──────────────────────────────────────────────────
#
# Passenger uruchamia ten plik Pythonem zapisanym we wpisie WWW. Ten wpis
# powstaje raz i zapamiętuje ABSOLUTNĄ ścieżkę — więc jeśli domenę dodano,
# zanim powstał virtualenv (a tak jest zawsze, gdy domena już wcześniej
# stała na hostingu), Passenger woła systemowego Pythona bez Django i każde
# żądanie kończy się `ModuleNotFoundError: No module named 'django'`.
# Z zewnątrz wygląda to na 500 „Web application could not be started",
# a `manage.py` z venv chodzi wtedy bez zarzutu — bo używa innego pythona.
#
# Zamiast polegać na tym, że panel jest ustawiony poprawnie, przełączamy się
# sami: proces podmienia się na interpreter z venv i wraca tutaj już z nim.
# To standardowy zabieg Passengera i usuwa całą klasę problemów z kolejnością
# „venv przed czy po dodaniu domeny".
#
# Venv szukany tam, gdzie kładzie go instrukcja: piętro nad projektem, obok
# `.env` — czyli poza zasięgiem `rsync --delete`.
VENV_DIR = HERE.parent / "venv"
VENV_PYTHON = VENV_DIR / "bin" / "python"

# Rozpoznajemy „jestem już w tym venv" po `sys.prefix`, NIE po ścieżce do
# binarki. `Path(sys.executable).resolve()` rozwija dowiązanie `venv/bin/python`
# aż do interpretera bazowego (`/usr/local/bin/python3.x`) — czyli do tego
# samego pliku, którym woła nas Passenger. Porównanie zawsze wychodziło wtedy
# „to już ten sam python" i podmiana się nie odpalała. `sys.prefix` wskazuje
# katalog venv i nie da się go tak pomylić.
#
# `realpath` na KATALOGACH jest bezpieczny i potrzebny: na FreeBSD `/home` to
# dowiązanie do `/usr/home`, więc ta sama ścieżka ma dwa zapisy.
#
# Zmienna-bezpiecznik gwarantuje, że podmiana wykona się CO NAJWYŻEJ raz —
# pętla `execl` byłaby znacznie gorsza od czytelnego błędu importu.
if os.environ.get("TUNNEL_LAB_REEXEC") != "1" and VENV_PYTHON.is_file():
    if os.path.realpath(sys.prefix) != os.path.realpath(VENV_DIR):
        os.environ["TUNNEL_LAB_REEXEC"] = "1"
        os.execl(str(VENV_PYTHON), str(VENV_PYTHON), *sys.argv)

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
