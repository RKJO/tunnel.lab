import json

from django.http import Http404
from django.shortcuts import get_object_or_404, render
from django.templatetags.static import static
from django.urls import reverse
from django.utils import timezone
from django.utils.safestring import mark_safe
from django.views.decorators.cache import never_cache

from .home import PARAMS, cards, library_groups
from .models import Article, Voucher, normalize_code

# Usługi do danych strukturalnych głównej: nazwa strony z `www/urls.py` → nazwa usługi.
SERVICES = (
    ("indywidualne", "Zajęcia indywidualne w tunelu aerodynamicznym"),
    ("aff", "Przygotowanie do kursu AFF w tunelu aerodynamicznym"),
    ("dzieci", "Pierwszy lot dziecka w tunelu aerodynamicznym"),
)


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
        "jobTitle": "Instruktor latania w tunelu aerodynamicznym",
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
    person = rafal(request) | {"makesOffer": [
        {"@type": "Offer", "itemOffered": {
            "@type": "Service", "name": name, "url": url(reverse(f"www:{page}")),
            "areaServed": "Warszawa",
        }}
        for page, name in SERVICES
    ]}
    return render(request, "www/home.html", {
        "cards": found,
        # Czerwona karta na końcu karuzeli (jest tylko z kartami): ile jest w bibliotece.
        "total": found and sum(model.objects.filter(published=True).count() for model, _ in PARAMS),
        "more": Article.objects.filter(published=True, offer="indywidualne").first(),
        "ld": ld({"@graph": [
            {"@type": "WebSite", "name": "Made4", "url": url("/"),
             "inLanguage": "pl"},
            person,
        ]}),
    })


def library(request):
    return render(request, "www/library.html", {"groups": library_groups()})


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


@never_cache  # status się zmienia (umówiony, wykorzystany): żaden cache nie trzyma tej strony
def voucher(request, code):
    """Cel QR z vouchera: ważność i status kodu, kontakt do umówienia lotu, regulamin."""
    code = normalize_code(code)
    # Nieopłacony kod zna tylko baza: na stronie wygląda jak nieznany.
    found = Voucher.objects.filter(code=code).exclude(status=Voucher.Status.UNPAID).first()
    pretty = str(found) if found else code
    return render(request, "www/voucher.html", {
        "voucher": found,
        "code": pretty,
        # Umówiony lot może wypaść po dacie ważności: wtedy voucher nie „minął”.
        "expired": bool(found) and found.status == Voucher.Status.ACTIVE
        and found.valid_until < timezone.localdate(),
        "wa_text": f"Dzień dobry, mam voucher Made4 {pretty}. Chcę umówić lot.",
    }, status=200 if found else 404)


@never_cache
def voucher_print(request, code):
    """Voucher na A4 do druku w domu: link z maila do kupującego. Kod jest na okaziciela, jak QR."""
    found = Voucher.objects.filter(code=normalize_code(code)).first()
    # Wykorzystany albo anulowany nie wraca na papier; po terminie tak (przedłużenie jest możliwe).
    if not found or found.status not in (Voucher.Status.ACTIVE, Voucher.Status.BOOKED):
        raise Http404
    return render(request, "www/voucher_druk.html", {
        "vouchers": [found], "festive": found.festive,
        "back_url": reverse("www:voucher", args=[found.code]),
    })


# Strony do mapy strony — nazwy z `www/urls.py`.
PAGES = ("home", "indywidualne", "aff", "dzieci", "o_mnie", "articles", "privacy", "library")


def sitemap(request):
    published = list(Article.objects.filter(published=True))
    # Pusta lista artykułów to strona bez treści: do mapy wchodzi dopiero z pierwszym artykułem.
    urls = [
        (request.build_absolute_uri(reverse(f"www:{name}")), None)
        for name in PAGES if published or name != "articles"
    ]
    urls += [(request.build_absolute_uri(a.get_absolute_url()), a.updated) for a in published]
    return render(request, "www/sitemap.xml", {"urls": urls}, content_type="application/xml")
