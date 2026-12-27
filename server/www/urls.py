"""Strony publiczne `made4.pl` — montowane tylko w `config.urls_site`."""
from django.urls import path, re_path

from . import sklep, views

app_name = "www"

urlpatterns = [
    path("", views.home, name="home"),
    path("biblioteka/", views.library, name="library"),
    # English versions of the home page (with the contact form) and the library.
    path("en/", views.english(views.home), name="home_en"),
    path("en/library/", views.english(views.library), name="library_en"),
    path("artykuly/", views.articles, name="articles"),
    path("artykuly/<slug:slug>/", views.article, name="article"),
    path("zajecia-indywidualne/", views.page("indywidualne", "indywidualne"), name="indywidualne"),
    path("przygotowanie-do-aff/", views.page("aff", "aff"), name="aff"),
    path("dzieci/", views.page("dzieci", "dzieci"), name="dzieci"),
    path("o-mnie/", views.page("o_mnie"), name="o_mnie"),
    path("skok/", views.page("skok"), name="skok"),
    path("polityka-prywatnosci/", views.page("privacy"), name="privacy"),
    # QR na voucherze koduje adres bez ukośnika na końcu: oba warianty, bez przekierowania.
    re_path(r"^v/(?P<code>[A-Za-z0-9-]{1,12})/?$", views.voucher, name="voucher"),
    re_path(r"^v/(?P<code>[A-Za-z0-9-]{1,12})/druk/?$", views.voucher_print, name="voucher_print"),
    re_path(r"^v/(?P<code>[A-Za-z0-9-]{1,12})/lot\.ics$", views.voucher_ics, name="voucher_ics"),
    path("voucher/regulamin/", views.page("voucher_regulamin"), name="voucher_terms"),
    path("voucher/kup/", sklep.buy, name="voucher_buy"),
    path("voucher/zamowienie/<str:token>/", sklep.order, name="voucher_order"),
    path("sitemap.xml", views.sitemap, name="sitemap"),
]
