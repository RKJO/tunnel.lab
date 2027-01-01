"""
Rysunki instruktora na zatrzymanej klatce lotu (1.01.2027): strzałki, obroty i linie od ręki.

`GET /api/drawings/<rodzaj>/<slug>/` oddaje moje rysunki tego rekordu, `PUT` zapisuje jeden moment.
PUT zamiast POST i id: zapis idzie sam po każdej kresce, więc powtórzony po zerwaniu sieci ma
trafić w ten sam rysunek. Puste `items` kasują. Cudzych rysunków nie widzi nikt, także admin,
a gość nie dostaje nic.

Miejsca są względem części ciała flyera (`src/scene/drawing.js`), więc poprawiony lot zabiera
strzałki ze sobą.
"""
import json
import math
import re

from django.contrib.contenttypes.models import ContentType
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import Drawing
from .notes import KINDS

MAX_ITEMS = 60
MAX_POINTS = 600
MAX_BYTES = 200_000
COLOR = re.compile(r"#[0-9a-f]{6}")
PART = re.compile(r"[a-z]{2,12}(_left|_right)?")
POINTS = {"arrow": ("a", "m", "b"), "turn": ("u",), "pen": ()}


def bad(detail):
    raise ValidationError({"detail": detail})


def number(value, low, high):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return False
    return math.isfinite(value) and low <= value <= high


def point(value):
    return isinstance(value, list) and len(value) == 3 and all(number(v, -100, 100) for v in value)


def clean_item(item):
    """Tylko znane pola i zakresy; reszta nie wchodzi do bazy."""
    kind = item.get("type") if isinstance(item, dict) else None
    if not isinstance(kind, str) or kind not in POINTS:
        bad("Nieznany rodzaj rysunku.")
    part, color, label = item.get("part"), item.get("color"), item.get("label") or ""
    flyer = item.get("flyer")
    if not isinstance(color, str) or not COLOR.fullmatch(color):
        bad("Zły kolor.")
    if not isinstance(label, str) or len(label) > 40:
        bad("Podpis ma najwyżej 40 znaków.")
    if part is not None and not (isinstance(part, str) and PART.fullmatch(part)):
        bad("Nieznana część ciała.")
    if not (number(flyer, 0, 7) and isinstance(flyer, int)) or not number(item.get("k", 0), 0, 1):
        bad("Zły flyer albo miejsce na ciele.")
    out = {"type": kind, "color": color, "label": label.strip(), "flyer": flyer,
           "part": part, "k": item.get("k", 0)}
    for key in POINTS[kind]:
        if not point(item.get(key)):
            bad("Zły punkt rysunku.")
        out[key] = item[key]
    if kind == "turn":
        if part is None or not number(item.get("deg"), -360, 360):
            bad("Obrót ma część ciała i kąt.")
        out["deg"] = item["deg"]
    if kind == "pen":
        pts = item.get("pts")
        if not isinstance(pts, list) or not 2 <= len(pts) <= MAX_POINTS or not all(map(point, pts)):
            bad("Zła linia pisaka.")
        out["pts"] = pts
    return out


def clean_camera(camera):
    if not isinstance(camera, dict) or not (
        point(camera.get("position")) and point(camera.get("target"))
        and number(camera.get("fov"), 1, 170) and number(camera.get("aspect"), 0.05, 20)
    ):
        bad("Zły kadr.")
    return {k: camera[k] for k in ("position", "target", "fov", "aspect")}


def drawing_json(drawing):
    return {"t": drawing.moment / 100, "camera": drawing.camera, "items": drawing.items}


@api_view(["GET", "PUT"])
@permission_classes([IsAuthenticated])
def drawings(request, kind, slug):
    if isinstance(request.auth, Token):
        raise PermissionDenied("Rysuje się w aplikacji.")
    model = KINDS.get(kind)
    if not model:
        bad("Nieznany rodzaj rekordu.")
    record = get_object_or_404(model, slug=slug)
    if request.method == "GET":
        return Response([drawing_json(d) for d in record.drawings.filter(author=request.user)])
    t, items = request.data.get("t"), request.data.get("items")
    if not number(t, 0, 3600):
        bad("Moment lotu to liczba sekund.")
    if not isinstance(items, list) or len(items) > MAX_ITEMS:
        bad(f"Na jednej klatce mieści się {MAX_ITEMS} rysunków.")
    key = {"content_type": ContentType.objects.get_for_model(model), "object_id": record.pk,
           "author": request.user, "moment": round(t * 100)}
    if not items:
        Drawing.objects.filter(**key).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    clean = {"camera": clean_camera(request.data.get("camera")),
             "items": [clean_item(i) for i in items]}
    if len(json.dumps(clean)) > MAX_BYTES:
        bad("Za dużo kresek na jednej klatce.")
    drawing, _ = Drawing.objects.update_or_create(**key, defaults=clean)
    return Response(drawing_json(drawing))
