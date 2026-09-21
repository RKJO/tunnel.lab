"""
Szkielety HTML zbudowanego frontu.

Na produkcji front leży w katalogu, który serwer WWW oddaje bez wchodzenia
w aplikację (`PUBLIC_DIR`): strona w korzeniu, studio w `lab/`. Zasoby z
hashem w nazwie i model GLB nigdy tu nie docierają — Passenger oddaje je
wcześniej. Te widoki łapią tylko to, co w pliki nie trafiło:

- `/lab/cokolwiek` → ten sam `lab/index.html`, czyli odpowiednik
  `try_files $uri /index.html` z `web/nginx.conf`. Aplikacja nie ma routera,
  więc głębokie adresy nie powstają same — ale zakładka z literówką ma
  dostać aplikację, a nie surowe 404 Django.
- `/` → strona, gdyby serwer nie oddawał `index.html` katalogu sam z siebie.

Plik czytamy wprost, bez silnika szablonów: to gotowy artefakt builda i nic
w nim nie ma prawa być interpretowane jako znacznik Django.
"""
from django.conf import settings
from django.http import Http404, HttpResponse


def _shell(relative_path):
    path = settings.PUBLIC_DIR / relative_path
    if not path.is_file():
        # Lokalnie i w CI zbudowanego frontu nie ma i być nie musi — brak pliku
        # to czytelne 404, nie wyjątek 500 w logu hostingu.
        raise Http404(f"Brak zbudowanego frontu: {path}")
    return HttpResponse(path.read_bytes(), content_type="text/html; charset=utf-8")


def lab(request):
    """Szkielet studia — `/lab/` i wszystko pod nim."""
    return _shell("lab/index.html")


def home(request):
    """Strona w korzeniu domeny."""
    return _shell("index.html")
