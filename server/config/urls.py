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
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.contrib.auth.views import LogoutView
from django.urls import include, path, re_path
from rest_framework.routers import DefaultRouter

from accounts.social import social
from accounts.start import start
from accounts.szkice import upload_drafts
from accounts.views import ThrottledLoginView, me
from config import views_static
from library.drawings import drawings
from library.notes import note, note_done, notes, notes_pack
from library.views import (
    ClipViewSet,
    DisciplineViewSet,
    FormationViewSet,
    PoolViewSet,
    PoseKindViewSet,
    PoseViewSet,
    SequenceViewSet,
    draft_pack,
    player_settings,
)
from www.api import availability_days, availability_slots, inquiries, likes
from www.dokumentacja import dokumentacja
from www.dzis import today_view
from www.reels import reel_flight, reels
from www.views_wycena import wycena
from www.zdjecia import voucher_photos

router = DefaultRouter()
router.register("poses", PoseViewSet, basename="pose")
router.register("clips", ClipViewSet, basename="clip")
router.register("formations", FormationViewSet, basename="formation")
router.register("sequences", SequenceViewSet, basename="sequence")
router.register("disciplines", DisciplineViewSet, basename="discipline")
router.register("pose-kinds", PoseKindViewSet, basename="pose-kind")
router.register("pools", PoolViewSet, basename="pool")

# Ścieżki wspólne dla obu domen: `config.urls` (studio) dokłada do nich fallback
# na szkielet studia, `config.urls_site` (strona) — swoje strony.
shared = [
    # Przełącznik PL/EN pod /admin/: tylko tę ścieżkę przepuszczają proxy Vite i nginx.
    path("admin/i18n/", include("django.conf.urls.i18n")),
    path("admin/", admin.site.urls),
    # Przed routerem: `api/` z DefaultRouter przykryłby każdą ścieżkę pod sobą.
    path("api/inquiries/", inquiries),
    path("api/likes/", likes),
    path("api/player-settings/", player_settings),
    path("api/drafts/", draft_pack),
    path("api/reels/", reels),
    path("api/reels/<int:pk>/flight/", reel_flight),
    path("api/drawings/<str:kind>/<slug:slug>/", drawings),
    path("api/notes/", notes),
    path("api/notes/pack/", notes_pack),
    path("api/notes/<int:pk>/", note),
    path("api/notes/<int:pk>/done/", note_done),
    path("api/availability/days/", availability_days),
    path("api/availability/slots/", availability_slots),
    path("api/voucher-photos/", voucher_photos),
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
    path("start/", start, name="start"),
    path("start/dzis/", today_view, name="dzis"),
    path("start/social/", social, name="social"),
    path("start/szkice/", upload_drafts, name="szkice"),
    # Wgrane pliki (okładki, zdjęcia artykułów) tylko w devie — na hostingu oddaje
    # je serwer WWW z `MEDIA_ROOT`. `static()` samo zwraca [] przy DEBUG=0 i przy
    # MEDIA_URL z domeną (`https://made4.pl/media/`), więc nie trzeba tego powtarzać.
    *static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT),
]

urlpatterns = shared + [
    # Wycena lotów i dokumentacja tylko w studiu (made4.pl ma własny URLconf).
    path("wycena/", wycena, name="wycena"),
    path("dokumentacja/", dokumentacja, name="dokumentacja"),
    path("dokumentacja/<path:path>", dokumentacja, name="dokument"),
    # Szkielet studia — NA KOŃCU, żeby nie przykryć niczego powyżej (`config/views_static.py`).
    # Strona `made4.pl` i przekierowanie `/lab/` mają własny URLconf: `config/urls_site.py`.
    #
    # Ścieżki Django wyłączone już tutaj: przy studiu w korzeniu domeny `/admin`
    # bez ukośnika dostałby szkielet studia zamiast przekierowania APPEND_SLASH
    # na `/admin/`, a brakujący plik z `/static/` albo `/media/` — HTML zamiast 404.
    re_path(
        r"^(?!(?:api|admin|accounts|login|logout|start|static|media|wycena|dokumentacja)(?:/|$))"
        r"(?P<path>.*)$",
        views_static.front,
        name="front",
    ),
]
