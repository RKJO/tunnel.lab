import json
import re
from datetime import UTC, timedelta
from functools import wraps

from django import forms
from django.core.cache import cache
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404, render
from django.templatetags.static import static
from django.urls import reverse
from django.utils import timezone, translation
from django.utils.safestring import mark_safe
from django.utils.translation import get_language, gettext, gettext_noop
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_exempt

from accounts.views import client_ip

from .home import PARAMS, cards, library_groups
from .models import Article, Voucher, VoucherShop, normalize_code

# Usługi do danych strukturalnych głównej: nazwa strony z `www/urls.py` → nazwa usługi.
SERVICES = (
    ("indywidualne", gettext_noop("Zajęcia indywidualne w tunelu aerodynamicznym")),
    ("aff", gettext_noop("Przygotowanie do kursu AFF w tunelu aerodynamicznym")),
    ("dzieci", gettext_noop("Pierwszy lot dziecka w tunelu aerodynamicznym")),
)


def english(view):
    """The page at `/en/…`: the address alone picks the language, whatever the cookie says."""

    @wraps(view)
    def wrapped(request, *args, **kwargs):
        with translation.override("en"):
            response = view(request, *args, **kwargs)
        response["Content-Language"] = "en"
        return response

    return wrapped


def versions(request, name):
    """Absolute addresses of both language versions of a page, for `hreflang` and the PL/EN link."""
    return {
        "pl": request.build_absolute_uri(reverse(f"www:{name}")),
        "en": request.build_absolute_uri(reverse(f"www:{name}_en")),
    }


def ld(data):
    """JSON-LD do `<head>`; `<` jako \\u003c, żeby tekst z admina nie zamknął `<script>`."""
    text = json.dumps({"@context": "https://schema.org", **data}, ensure_ascii=False)
    return mark_safe(text.replace("<", "\\u003c"))  # noqa: S308


def rafal(request):
    """Instruktor jako autor i usługodawca; te same dane co w stopce i na „O mnie”."""
    url = request.build_absolute_uri
    return {
        "@type": "Person",
        "name": "Rafał Jóźwiak",
        "jobTitle": gettext("Instruktor latania w tunelu aerodynamicznym"),
        "url": url(reverse("www:o_mnie")),
        "image": url(static("www/img/figa.webp")),
        "telephone": "+48531356412",
        "sameAs": ["https://instagram.com/rafal__jozwiak"],
        "worksFor": {"@type": "Organization", "name": "FlySpot", "url": "https://www.flyspot.com/"},
        "workLocation": {
            "@type": "Place",
            "name": "FlySpot Warszawa",
            "address": {
                "@type": "PostalAddress", "addressLocality": "Warszawa", "addressCountry": "PL",
            },
        },
    }


def home(request):
    found = cards()
    url = request.build_absolute_uri
    lang = get_language()
    # The offer subpages are Polish only, so in English each service points at the offer section.
    address = (lambda page: url(reverse("www:home_en") + "#oferta")) if lang == "en" else (
        lambda page: url(reverse(f"www:{page}")))
    person = rafal(request) | {"makesOffer": [
        {"@type": "Offer", "itemOffered": {
            "@type": "Service", "name": gettext(name), "url": address(page),
            "areaServed": "Warszawa",
        }}
        for page, name in SERVICES
    ]}
    return render(request, "www/home.html", {
        "cards": found,
        # Czerwona karta na końcu karuzeli (jest tylko z kartami): ile jest w bibliotece.
        "total": found and sum(model.objects.filter(published=True).count() for model, _ in PARAMS),
        "voucher_price": VoucherShop.load().prices()[10],
        "more": Article.objects.filter(published=True, offer="indywidualne").first(),
        "versions": versions(request, "home"),
        "ld": ld({"@graph": [
            {"@type": "WebSite", "name": "Made4", "url": url("/"), "inLanguage": lang},
            person,
        ]}),
    })


def library(request):
    return render(request, "www/library.html", {
        "groups": library_groups(), "versions": versions(request, "library"),
    })


def articles(request):
    return render(request, "www/articles.html", {
        "articles": Article.objects.filter(published=True),
    })


def article(request, slug):
    found = get_object_or_404(Article, slug=slug, published=True)
    data = {
        "@type": "Article",
        "headline": found.title,
        "description": found.lead or found.title,  # jak `<meta name="description">`
        "dateModified": found.updated.isoformat(),
        "inLanguage": "pl",
        "author": rafal(request),
        "mainEntityOfPage": request.build_absolute_uri(request.path),
    }
    if found.cover:
        data["image"] = request.build_absolute_uri(found.cover.url)
    return render(request, "www/article.html", {"article": found, "ld": ld(data)})


def page(template, offer=""):
    """Podstrona z treścią w szablonie; z `offer` dokłada opublikowane artykuły tej oferty."""

    def view(request):
        articles = Article.objects.filter(published=True, offer=offer) if offer else []
        return render(request, f"www/{template}.html", {"articles": articles})

    return view


# Nieznane kody z jednego adresu IP na godzinę. Kto ma dobry kod (QR), limitu nie zobaczy.
MISS_LIMIT, MISS_WINDOW = 20, 60 * 60


def find_voucher(request, code):
    """(voucher albo None, czy limit pomyłek wyczerpany); po limicie dobry kod też nie działa."""
    key = f"voucher-misses:{client_ip(request)}"
    misses = cache.get(key, 0)
    if misses >= MISS_LIMIT:
        return None, True
    # Nieopłacony kod zna tylko baza: na stronie wygląda jak nieznany.
    found = Voucher.objects.filter(code=normalize_code(code)).exclude(
        status=Voucher.Status.UNPAID).first()
    if not found:
        cache.set(key, misses + 1, MISS_WINDOW)
    return found, False


class ReminderForm(forms.Form):
    email = forms.EmailField(label="Twój e-mail", max_length=254)


@csrf_exempt  # strona nie używa ciasteczek (jak sklep.buy); bez kodu nie da się nic zapisać
@never_cache  # status się zmienia (umówiony, wykorzystany): żaden cache nie trzyma tej strony
def voucher(request, code):
    """Cel QR z vouchera, strona obdarowanej osoby: karta, życzenia, prośba o termin, a po
    umówieniu data i plik do kalendarza. Nic o kupującym, cenie ani o linku do zmiany karty."""
    found, blocked = find_voucher(request, code)
    pretty = str(found) if found else normalize_code(code)
    booked = found and found.status == Voucher.Status.BOOKED
    form = found and found.reminds and ReminderForm(request.POST or None)
    saved = form and form.is_valid()
    if saved:  # zapisanego adresu strona nigdy nie pokazuje: kod mógł przejść w inne ręce
        Voucher.objects.filter(pk=found.pk).update(recipient_email=form.cleaned_data["email"])
    page = render(request, "www/voucher.html", {
        "voucher": found, "blocked": blocked, "code": pretty,
        "name": found and not found.bearer and found.recipient.strip(),  # jak na karcie
        "live": found and (booked or found.status == Voucher.Status.ACTIVE and not found.expired),
        "places": Voucher.Place.choices, "times": ("rano", "po południu", "wieczorem"),
        "today": timezone.localdate(), "form": form, "saved": saved,
        "wa_text": f"Dzień dobry, mam voucher Made4 {pretty}. "
                   + ("Piszę w sprawie umówionego lotu." if booked else "Chcę umówić lot."),
    }, status=429 if blocked else 200 if found else 404)
    page["Referrer-Policy"] = "no-referrer"  # kod z adresu nie idzie na następną stronę
    return page


@never_cache
def voucher_print(request, code):
    """Voucher na A4 do druku w domu: link z maila do kupującego. Kod jest na okaziciela, jak QR."""
    found, blocked = find_voucher(request, code)
    if blocked:
        return voucher(request, code)  # „za dużo prób” zamiast „nie ma takiej strony”
    # Wykorzystany albo anulowany nie wraca na papier; po terminie tak (przedłużenie jest możliwe).
    if not found or found.status not in (Voucher.Status.ACTIVE, Voucher.Status.BOOKED):
        raise Http404
    return render(request, "www/voucher_druk.html", {
        "vouchers": [found], "festive": found.festive,
        "back_url": reverse("www:voucher", args=[found.code]),
    })


@never_cache
def voucher_ics(request, code):
    """Umówiony lot do kalendarza. Godziny w UTC („Z”): kalendarz sam przelicza je na swoją strefę,
    więc plik nie musi nieść definicji strefy."""
    v, blocked = find_voucher(request, code)
    if blocked:
        return voucher(request, code)
    if not v or not v.flight:
        raise Http404

    def utc(moment):
        return f"{moment.astimezone(UTC):%Y%m%dT%H%M%SZ}"

    # Przecinek w wartości ma w iCalendar ukośnik; innych znaków specjalnych te teksty nie mają.
    place = f"{v.get_flight_place_display()}, {v.address}".replace(",", "\\,")
    lines = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Made4//voucher//PL", "BEGIN:VEVENT",
        # Stały UID: plik pobrany po zmianie terminu poprawia wpis, nie dodaje drugiego.
        f"UID:voucher-{v.code}@made4.pl", f"DTSTAMP:{utc(timezone.now())}",
        f"DTSTART:{utc(v.meeting)}", f"DTEND:{utc(v.flight + timedelta(hours=1))}",
        f"SUMMARY:Lot w tunelu Made4 o {v.flight:%H:%M}", f"LOCATION:{place}",
        f"DESCRIPTION:Spotykamy się o {v.meeting:%H:%M}. Weź strój sportowy i buty sznurowane. "
        f"Kod vouchera: {v}. Kontakt z Rafałem: +48 531 356 412",
        "END:VEVENT", "END:VCALENDAR", "",
    ]
    # Linia ma najwyżej 75 bajtów, dalszy ciąg po spacji; 37 znaków to najwyżej 74 bajty.
    body = "\r\n".join(re.sub(r"(.{36})(?=.)", r"\1\r\n ", line) for line in lines)
    return HttpResponse(body, content_type="text/calendar; charset=utf-8", headers={
        "Content-Disposition": 'inline; filename="lot-made4.ics"', "X-Robots-Tag": "noindex"})


# Strony do mapy strony — nazwy z `www/urls.py`.
PAGES = (
    "home", "indywidualne", "aff", "dzieci", "o_mnie", "skok", "articles", "privacy", "library",
    "home_en", "library_en",
)


def sitemap(request):
    published = list(Article.objects.filter(published=True))
    # Pusta lista artykułów to strona bez treści: do mapy wchodzi dopiero z pierwszym artykułem.
    urls = [
        (request.build_absolute_uri(reverse(f"www:{name}")), None)
        for name in PAGES if published or name != "articles"
    ]
    urls += [(request.build_absolute_uri(a.get_absolute_url()), a.updated) for a in published]
    return render(request, "www/sitemap.xml", {"urls": urls}, content_type="application/xml")
