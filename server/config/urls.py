"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.contrib.auth.views import LogoutView
from django.urls import include, path, re_path
from rest_framework.routers import DefaultRouter

from accounts.views import ThrottledLoginView, me
from config import views_static
from library.views import (
    ClipViewSet,
    DisciplineViewSet,
    FormationViewSet,
    PoolViewSet,
    PoseKindViewSet,
    PoseViewSet,
    SequenceViewSet,
)

router = DefaultRouter()
router.register("poses", PoseViewSet, basename="pose")
router.register("clips", ClipViewSet, basename="clip")
router.register("formations", FormationViewSet, basename="formation")
router.register("sequences", SequenceViewSet, basename="sequence")
router.register("disciplines", DisciplineViewSet, basename="discipline")
router.register("pose-kinds", PoseKindViewSet, basename="pose-kind")
router.register("pools", PoolViewSet, basename="pool")

urlpatterns = [
    # Przełącznik PL/EN pod /admin/: tylko tę ścieżkę przepuszczają proxy Vite i nginx.
    path("admin/i18n/", include("django.conf.urls.i18n")),
    path("admin/", admin.site.urls),
    path("api/", include(router.urls)),
    path("accounts/", include("allauth.urls")),
    path("api/me/", me),
    # Logowanie hasłem, obok Google. Celowo NIE przez allauth: jego formularz
    # logowania wchodzi do gry razem z rejestracją, a `SOCIALACCOUNT_ONLY`
    # trzyma tamto zamknięte. Widoki Django robią tylko to, o co prosimy —
    # sprawdzają hasło istniejącego konta i zakładają sesję. Konta nadal
    # powstają wyłącznie w /admin.
    path("login/", ThrottledLoginView.as_view(), name="login"),
    path("logout/", LogoutView.as_view(next_page="/login/"), name="logout"),
    # Zbudowany front — NA KOŃCU, żeby nie przykryć niczego powyżej.
    #
    # Negatywne wyprzedzenie na `assets/` i `models/`: pod tymi ścieżkami leżą
    # prawdziwe pliki, które serwer oddaje sam. Jeśli któregoś zabraknie (zły
    # `base` w buildzie, przerwany rsync), ma wyjść 404 — bez tego warunku
    # przeglądarka dostałaby w odpowiedzi na `.js` stronę HTML i wywaliła się
    # na `Unexpected token '<'`, czyli komunikat nieprowadzący donikąd.
    re_path(r"^lab/(?!assets/|models/).*$", views_static.lab, name="lab"),
    path("", views_static.home, name="home"),
]
