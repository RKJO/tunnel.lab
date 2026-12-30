"""
Szkice z filmu na półce „Szkice z filmu” (studio, zakładka Tory).

Szkic to zwykły, nieopublikowany Tor, tylko należący do osobnego konta. Własność chroni oryginał:
zapis z edytora robi z cudzego szkicu własny Tor (`unique_slug`), więc poprawki stają obok, a to,
co odczytano z filmu, zostaje. Usunąć szkic może admin.
"""
from django.contrib.auth.hashers import make_password
from django.contrib.auth.models import User

from .models import Clip, unique_slug

DRAFTS_USER = "szkice-z-filmu"
ROOM = 100  # znaków nazwy: razem z „ · 2”, „ · 3”… mieści się w etykiecie i w slugu


def drafts_author():
    """Konto szkiców. Bez hasła: nikt się na nie nie zaloguje, dopóki admin mu go nie ustawi."""
    return User.objects.get_or_create(
        username=DRAFTS_USER,
        defaults={"first_name": "Szkice z filmu", "password": make_password(None)},
    )[0]


def add_draft(label, data, author=None):
    """
    `(szkic, nowy)`. Drugi raz ten sam lot to ten sam rekord, a inny pod zajętą nazwą dostaje
    „ · 2”, „ · 3”…: szkicu nic nie nadpisuje.
    """
    author = author or drafts_author()
    # ponytail: przegląd w Pythonie, jak w widokach; zapytanie po JSON-ie przy setkach szkiców.
    saved = list(Clip.objects.filter(author=author))
    for clip in saved:
        if clip.data["waypoints"] == data["waypoints"]:
            return clip, False
    own = {clip.slug for clip in saved}
    name, n = label[:ROOM], 1
    while (slug := unique_slug(Clip, name, author, name_field="label")) in own:
        n += 1
        name = f"{label[:ROOM]} · {n}"
    return Clip.objects.create(slug=slug, label=name, data=data, author=author), True
