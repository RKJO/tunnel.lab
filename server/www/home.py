"""Karuzela „Zobacz w 3D” na głównej: rekordy oznaczone w adminie jako „na głównej”."""
from django.conf import settings

from library.models import Clip, Formation, Pose, Sequence

from .models import Like

# Parametr adresu, z którym player otwiera rekord danego typu (src/ui/deepLink.js).
PARAMS = ((Pose, "pose"), (Clip, "track"), (Formation, "figure"), (Sequence, "sequence"))
# Rodzaj rekordu na karcie, po parametrze adresu.
TYPES = {"pose": "pozycja", "track": "tor", "figure": "figura", "sequence": "sekwencja"}


def _kind(record):
    if isinstance(record, Pose):
        # Jak kolumna „rodzaj” w adminie Pozycji: kategoria z panelu, bez niej orientacja.
        if record.kind:
            return record.kind.name
        return record.orientation.replace("-", " ").capitalize()
    if isinstance(record, Formation):
        return f"Figura · {record.code}" if record.code else "Figura"
    return "Tor" if isinstance(record, Clip) else "Sekwencja"


def _lines(name):
    """Nazwa w dwóch równych wierszach: łamanie tam, gdzie dłuższy wiersz wychodzi najkrótszy."""
    words = name.split()
    k = min(
        range(1, max(len(words), 2)),
        key=lambda i: max(len(" ".join(words[:i])), len(" ".join(words[i:]))),
    )
    return [line for line in (" ".join(words[:k]), " ".join(words[k:])) if line]


def cards(limit=6):
    """Karty z czterech typów, po `home_order`, potem po nazwie."""
    found = []
    for model, param in PARAMS:
        for record in model.objects.filter(published=True, on_home=True):
            name = getattr(record, "name", "") or getattr(record, "label", "") or record.slug
            kind, type_ = _kind(record), TYPES[param]
            lines = _lines(name)
            found.append((record.home_order, name, {
                "name": name,
                "lines": lines,
                # Najdłuższy wiersz: CSS zmniejsza nazwę, gdy ten wiersz nie mieści się w karcie.
                "len": max(map(len, lines), default=1),
                "kind": kind,
                # Bez powtórzenia rodzaju („Tor” + „tor”, „Figura · A” + „figura”).
                "type": "" if kind.lower().startswith(type_) else type_,
                "cover": record.cover.url if record.cover else None,
                "href": f"{settings.STUDIO_URL}?{param}={record.slug}",
                # Cel polubienia jak parametr adresu playera: `pose:<slug>`.
                "like": f"{param}:{record.slug}",
            }))
    found.sort(key=lambda item: item[:2])
    top = [card for *_, card in found[:limit]]
    targets = [card["like"] for card in top]
    counts = dict(Like.objects.filter(target__in=targets).values_list("target", "count"))
    return [{**card, "likes": counts.get(card["like"], 0)} for card in top]
