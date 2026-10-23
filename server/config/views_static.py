"""
Szkielety HTML zbudowanego frontu.

Na produkcji front leży w katalogu, który serwer WWW oddaje bez wchodzenia
w aplikację (`PUBLIC_DIR`). Zasoby z hashem w nazwie, modele GLB i niebo
nigdy tu nie docierają — Passenger oddaje je wcześniej. Ten widok łapie tylko
to, co w pliki nie trafiło. Dwa układy, wybierane z `.env`:

- **Domena studia** (`app.made4.pl`, lokalnie, docker; dawniej `made4.pl`
  z `APP_BASE=/lab/`): wszystko pod `APP_BASE` → ten sam `index.html` studia,
  czyli odpowiednik `try_files $uri /index.html` z `web/nginx.conf`. Aplikacja
  nie ma routera, więc głębokie adresy nie powstają same — ale zakładka
  z literówką ma dostać aplikację, a nie surowe 404 Django. Przy przedrostku
  innym niż `/` korzeń domeny to strona (`index.html`).
- **Domena strony po przeprowadzce studia** (`made4.pl` z `STUDIO_URL`):
  `/` → strona, stare zakładki `/lab/…` → ta sama ścieżka w studiu.

Plik czytamy wprost, bez silnika szablonów: to gotowy artefakt builda i nic
w nim nie ma prawa być interpretowane jako znacznik Django.
"""
from django.conf import settings
from django.http import Http404, HttpResponse
from django.shortcuts import redirect

# Katalogi studia z prawdziwymi plikami. Jeśli któregoś zabraknie (zły `base`
# w buildzie, przerwany rsync), ma wyjść 404 — bez tego przeglądarka dostałaby
# w odpowiedzi na `.js` stronę HTML i wywaliła się na `Unexpected token '<'`,
# czyli komunikat nieprowadzący donikąd.
ZASOBY = ("assets/", "models/", "sky/")


def _shell(relative_path):
    path = settings.PUBLIC_DIR / relative_path
    if not path.is_file():
        # Lokalnie i w CI zbudowanego frontu nie ma i być nie musi — brak pliku
        # to czytelne 404, nie wyjątek 500 w logu hostingu.
        raise Http404(f"Brak zbudowanego frontu: {path}")
    return HttpResponse(path.read_bytes(), content_type="text/html; charset=utf-8")


def front(request, path):
    if settings.STUDIO_URL:
        if path == "lab" or path.startswith("lab/"):
            return redirect(settings.STUDIO_URL.rstrip("/") + "/" + path[4:])
        if path:
            raise Http404(path)
        return _shell("index.html")

    prefix = settings.APP_BASE.strip("/")
    base = f"{prefix}/" if prefix else ""
    if path.startswith(base):
        if path[len(base):].startswith(ZASOBY):
            raise Http404(path)
        return _shell(f"{base}index.html")
    if path == prefix:
        return redirect(settings.APP_BASE)
    if not path:
        return _shell("index.html")
    raise Http404(path)
