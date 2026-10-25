"""Strony publiczne `made4.pl` — montowane tylko w `config.urls_site`."""
from django.urls import path

from . import views

app_name = "www"

urlpatterns = [
    path("", views.home, name="home"),
    path("biblioteka/", views.library, name="library"),
    path("artykuly/", views.articles, name="articles"),
    path("artykuly/<slug:slug>/", views.article, name="article"),
    path("zajecia-indywidualne/", views.page("indywidualne", "indywidualne"), name="indywidualne"),
    path("przygotowanie-do-aff/", views.page("aff", "aff"), name="aff"),
    path("dzieci/", views.page("dzieci", "dzieci"), name="dzieci"),
    path("o-mnie/", views.page("o_mnie"), name="o_mnie"),
    path("polityka-prywatnosci/", views.page("privacy"), name="privacy"),
    path("sitemap.xml", views.sitemap, name="sitemap"),
]
