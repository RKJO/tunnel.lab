from django.shortcuts import get_object_or_404, render

from .models import Article


def home(request):
    return render(request, "www/home.html", {"cards": []})


def articles(request):
    return render(request, "www/articles.html", {
        "articles": Article.objects.filter(published=True),
    })


def article(request, slug):
    return render(request, "www/article.html", {
        "article": get_object_or_404(Article, slug=slug, published=True),
    })
