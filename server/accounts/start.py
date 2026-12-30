"""Ekran po zalogowaniu: „Dziś” dla tych, którzy prowadzą vouchery albo zgłoszenia, dla pozostałych
kafle (Lab, panel). Kto ma tylko Lab, idzie od razu."""
from django.conf import settings
from django.contrib.auth.decorators import login_required
from django.shortcuts import redirect, render
from django.urls import reverse

from www.dzis import can_open, today_view


@login_required(login_url="login")  # nasze logowanie hasłem, nie bramka allauth
def start(request):
    # Studio, wycena i dokumentacja mieszkają na app.made4.pl; logowanie bywa też na made4.pl.
    studio = settings.STUDIO_URL.rstrip("/")
    tiles = [{"href": settings.STUDIO_URL or settings.APP_BASE, "title": "Lab",
              "text": "Studio: tory, figury, sekwencje i biblioteka lotów."}]
    if request.user.has_perm("www.add_voucher"):
        tiles.append({"href": reverse("admin:www_voucher_generate"), "title": "Nowy voucher",
                      "text": "Generator voucherów: kody, druk i PDF, wysyłka mailem."})
    if request.user.has_perm("www.view_socialpost"):
        tiles.append({"href": reverse("social"), "title": "Social media",
                      "text": "Rozpiska rolek i postów: zaplanowane, gotowe, opublikowane."})
    if request.user.is_superuser:
        for name, title, text in (
            ("wycena", "Wycena", "Kalkulacja oferty lotów z coachingiem."),
            ("dokumentacja", "Dokumentacja", "Wiedza o lataniu ze źródłami i opis aplikacji."),
        ):
            tiles.append({"href": studio + reverse(name, urlconf="config.urls"),
                          "title": title, "text": text})
    if request.user.is_staff:
        tiles.append({"href": reverse("admin:index"), "title": "Panel admina",
                      "text": "Lista voucherów, sklep, zgłoszenia, biblioteka i konta."})
    if can_open(request):
        return today_view(request, tiles)
    if len(tiles) == 1:
        return redirect(tiles[0]["href"])
    return render(request, "accounts/start.html", {"tiles": tiles})
