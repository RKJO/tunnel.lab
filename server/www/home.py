"""Plakat „Zobacz w 3D” na głównej: rekordy oznaczone w adminie jako „na głównej”."""
from django.conf import settings

from library.models import Clip, Formation, Pose, Sequence

# Parametr adresu, z którym player otwiera rekord danego typu (src/ui/deepLink.js).
PARAMS = ((Pose, "pose"), (Clip, "track"), (Formation, "figure"), (Sequence, "sequence"))


def _kind(record):
    if isinstance(record, Pose):
        # Jak kolumna „rodzaj” w adminie Pozycji: kategoria z panelu, bez niej orientacja.
        if record.kind:
            return record.kind.name
        return record.orientation.replace("-", " ").capitalize()
    if isinstance(record, Formation):
        return f"Figura · {record.code}" if record.code else "Figura"
    return "Tor" if isinstance(record, Clip) else "Sekwencja"


def cards(limit=6):
    """Karty `{name, kind, cover, href}` z czterech typów, po `home_order`, potem po nazwie."""
    found = []
    for model, param in PARAMS:
        for record in model.objects.filter(published=True, on_home=True):
            name = getattr(record, "name", "") or getattr(record, "label", "") or record.slug
            found.append((record.home_order, name, {
                "name": name,
                "kind": _kind(record),
                "cover": record.cover.url if record.cover else None,
                "href": f"{settings.STUDIO_URL}?{param}={record.slug}",
            }))
    found.sort(key=lambda item: item[:2])
    return [card for *_, card in found[:limit]]
