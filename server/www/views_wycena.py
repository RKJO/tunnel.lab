"""Wycena lotów z coachingiem (`/wycena/`, studio): narzędzie admina, PDF przez druk."""
from pathlib import Path
from urllib.parse import quote

from django.contrib.staticfiles import finders
from django.core.exceptions import PermissionDenied
from django.shortcuts import redirect, render

from .models import QuoteSettings


def wycena(request):
    if not request.user.is_authenticated:
        return redirect(f"/login/?next={quote(request.get_full_path())}")
    # Koszt i marża są na ekranie: tylko admin, nie instruktor ani redaktor.
    if not request.user.is_superuser:
        raise PermissionDenied
    # Wersja plików z daty zmiany: przeglądarka nie trzyma starego skryptu po wdrożeniu.
    files = ("www/wycena/wycena.js", "www/wycena/calc.js", "www/wycena/wycena.css")
    version = max(int(Path(finders.find(f)).stat().st_mtime) for f in files)
    context = {"rates": QuoteSettings.load().as_dict(), "v": version}
    return render(request, "www/wycena.html", context)
