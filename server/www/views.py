from django.shortcuts import get_object_or_404, render
from django.urls import reverse

from .home import cards
from .models import Article


def home(request):
    found = cards()
    return render(request, "www/home.html", {
        "cards": found,
        # Kadr na start: pierwsza karta z okładką; bez żadnej okładki plakat zostaje bez kadru.
        "cover": next((card["cover"] for card in found if card["cover"]), None),
        "more": Article.objects.filter(published=True, offer="indywidualne").first(),
    })


def articles(request):
    return render(request, "www/articles.html", {
        "articles": Article.objects.filter(published=True),
    })


def article(request, slug):
    return render(request, "www/article.html", {
        "article": get_object_or_404(Article, slug=slug, published=True),
    })


def page(template, offer=""):
    """Podstrona z treścią w szablonie; z `offer` dokłada opublikowane artykuły tej oferty."""

    def view(request):
        articles = Article.objects.filter(published=True, offer=offer) if offer else []
        return render(request, f"www/{template}.html", {"articles": articles})

    return view


# Strony do mapy strony — nazwy z `www/urls.py`.
PAGES = ("home", "indywidualne", "aff", "dzieci", "o_mnie", "articles", "privacy")


def sitemap(request):
    urls = [(request.build_absolute_uri(reverse(f"www:{name}")), None) for name in PAGES]
    urls += [
        (request.build_absolute_uri(a.get_absolute_url()), a.updated)
        for a in Article.objects.filter(published=True)
    ]
    return render(request, "www/sitemap.xml", {"urls": urls}, content_type="application/xml")
