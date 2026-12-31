"""Ekran po zalogowaniu: kafle, z których wchodzi się dalej, każdy według roli. Kto ma tylko Lab,
idzie od razu."""
from django.conf import settings
from django.contrib.auth.decorators import login_required
from django.shortcuts import redirect, render
from django.urls import reverse

from www.dzis import can_open, open_cases, summary
from www.models import VoucherShop


@login_required(login_url="login")  # nasze logowanie hasłem, nie bramka allauth
def start(request):
    if "co" in request.GET:  # sprawa z „Dziś”, które stało tu do 30.12.2026 (zakładki, stare karty)
        return redirect(f"{reverse('dzis')}?{request.GET.urlencode()}")
    # Studio, wycena i dokumentacja mieszkają na app.made4.pl; logowanie bywa też na made4.pl.
    studio = settings.STUDIO_URL.rstrip("/")
    # Na telefonie Lab to przeglądanie, więc `?biblioteka` od razu otwiera tam listę (`App.jsx`).
    # Komputer ten dopisek pomija.
    tiles = [{"href": (settings.STUDIO_URL or settings.APP_BASE).rstrip("/") + "/?biblioteka",
              "title": "Lab", "text": "Studio: Pozycje, Tory, Figury i Sekwencje.",
              "phone": ("Biblioteka", "Pozycje, Tory, Figury i Sekwencje do obejrzenia.")}]
    if request.user.has_perm("www.view_socialpost"):
        tiles.append({"href": reverse("social"), "title": "Rolki",
                      "text": "Rolki i posty: do wrzucenia, zaplanowane i opublikowane."})
    if request.user.is_superuser:
        tiles.append({"href": studio + reverse("dokumentacja", urlconf="config.urls"),
                      "title": "Dokumentacja",
                      "text": "Wiedza o lataniu ze źródłami i opis aplikacji."})
    more = []
    if can_open(request):
        waiting = len(open_cases(request, VoucherShop.load())[0])
        more.append({"href": reverse("dzis"), "title": "Dziś",
                     "text": summary(waiting) or "Nic nie czeka", "waiting": waiting})
    if request.user.has_perm("www.add_voucher"):
        more.append({"href": reverse("admin:www_voucher_generate"), "title": "Nowy voucher",
                     "text": "Kody, druk i wysyłka mailem"})
    if request.user.is_superuser:
        more.append({"href": reverse("szkice"), "title": "Szkice i uwagi",
                     "text": "Wymiana z Claude: uwagi do pobrania, poprawione szkice do wgrania"})
        more.append({"href": studio + reverse("wycena", urlconf="config.urls"), "title": "Wycena",
                     "text": "Oferta lotów z coachingiem"})
    if request.user.is_staff:
        more.append({"href": reverse("admin:index"), "title": "Panel admina",
                     "text": "Vouchery, sklep, biblioteka i konta"})
    if len(tiles + more) == 1:
        return redirect(settings.STUDIO_URL or settings.APP_BASE)
    return render(request, "accounts/start.html", {"tiles": tiles, "more": more})
