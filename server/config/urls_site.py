"""
URLconf domeny strony (`made4.pl`): wybierany w `settings.py`, gdy ustawiony
jest `STUDIO_URL`. Studio tu nie mieszka, więc nie ma fallbacku na szkielet
studia — są wspólne ścieżki Django, strony z aplikacji `www` i przekierowanie
starych zakładek `/lab/…` do studia.
"""
from django.urls import include, path, re_path

from config.urls import shared
from config.views_static import lab_redirect

urlpatterns = shared + [
    path("", include("www.urls")),
    re_path(r"^lab(?:/(?P<rest>.*))?$", lab_redirect),
]
