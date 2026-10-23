"""
Szkielety HTML zbudowanego frontu.

Na produkcji front leży w katalogu, który serwer WWW oddaje bez wchodzenia
w aplikację (`PUBLIC_DIR`). Istniejące pliki (zasoby z hashem w nazwie, modele
GLB, niebo) nigdy tu nie docierają — Passenger oddaje je wcześniej. Ten widok łapie tylko
to, co w pliki nie trafiło. Dwa układy, wybierane z `.env`:

- **Domena studia** (`app.made4.pl`, lokalnie): studio w korzeniu, każda
  ścieżka → ten sam `index.html`, czyli odpowiednik `try_files $uri /index.html`
  z `web/nginx.conf`. Aplikacja nie ma routera, więc głębokie adresy nie
  powstają same — ale zakładka z literówką ma dostać aplikację, a nie surowe
  404 Django.
- **Domena strony** (`made4.pl` z `STUDIO_URL`): ma własny URLconf
  (`config/urls_site.py`) i tego widoku nie używa; stąd tylko `lab_redirect` —
  stare zakładki `/lab/…` (studio stało tam do 2026-10) → ta sama ścieżka
  w studiu.

Plik czytamy wprost, bez silnika szablonów: to gotowy artefakt builda i nic
w nim nie ma prawa być interpretowane jako znacznik Django.
"""
from django.conf import settings
from django.http import Http404, HttpResponse
from django.shortcuts import redirect
from django.utils.html import escape

from www.home import PARAMS


def _og(request):
    """
    Podgląd linku do rekordu w publicznym playerze (`?pose=<slug>` itd. — `src/ui/deepLink.js`):
    WhatsApp i Messenger czytają tylko HTML, więc znaczniki og muszą przyjść z serwera.
    """
    for model, param in PARAMS:
        slug = request.GET.get(param)
        if slug:
            record = model.objects.filter(slug=slug, published=True).first()
            break
    else:
        return ""
    if record is None:
        return ""
    name = getattr(record, "name", "") or getattr(record, "label", "") or record.slug
    tags = [
        ("og:title", f"{name} · tunnel.lab"),
        ("og:description", "Zobacz w 3D, jak lecieć tę pozycję."),
        ("og:url", request.build_absolute_uri()),
    ]
    if record.cover:
        tags.append(("og:image", request.build_absolute_uri(record.cover.url)))
    return "".join(f'<meta property="{p}" content="{escape(v)}">' for p, v in tags)


def _shell(request):
    path = settings.PUBLIC_DIR / "index.html"
    if not path.is_file():
        # Lokalnie i w CI zbudowanego frontu nie ma i być nie musi — brak pliku
        # to czytelne 404, nie wyjątek 500 w logu hostingu.
        raise Http404(f"Brak zbudowanego frontu: {path}")
    html = path.read_bytes()
    og = _og(request)
    if og:
        html = html.replace(b"</head>", og.encode() + b"</head>", 1)
    return HttpResponse(html, content_type="text/html; charset=utf-8")


def front(request, path):
    # Plik, którego nie ma (zły `base` w buildzie, przerwany rsync), ma dać 404 —
    # bez tego przeglądarka dostałaby w odpowiedzi na `.js` stronę HTML i wywaliła
    # się na `Unexpected token '<'`, czyli komunikat nieprowadzący donikąd. Plik
    # poznajemy po kropce w ostatnim członie; adresy studia jej nie mają.
    if "." in path.rsplit("/", 1)[-1]:
        raise Http404(path)
    return _shell(request)


def lab_redirect(request, rest=""):
    url = settings.STUDIO_URL.rstrip("/") + "/" + rest
    query = request.META.get("QUERY_STRING")
    return redirect(f"{url}?{query}" if query else url)
