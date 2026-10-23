from django.shortcuts import get_object_or_404, render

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
