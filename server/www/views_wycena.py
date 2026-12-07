"""Wycena lotów z coachingiem (`/wycena/`, studio): narzędzie admina, PDF przez druk."""
from urllib.parse import quote

from django.core.exceptions import PermissionDenied
from django.shortcuts import redirect, render

from .models import QuoteSettings


def wycena(request):
    if not request.user.is_authenticated:
        return redirect(f"/login/?next={quote(request.get_full_path())}")
    # Koszt i marża są na ekranie: tylko admin, nie instruktor ani redaktor.
    if not request.user.is_superuser:
        raise PermissionDenied
    return render(request, "www/wycena.html", {"rates": QuoteSettings.load().as_dict()})
