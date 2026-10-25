"""Karty „Zobacz w 3D”: karuzela na głównej (rekordy „na głównej” z admina) i biblioteka."""
from django.conf import settings
from django.utils.text import slugify

from library.models import KIND_ORIENTATIONS, Clip, Formation, Pose, Sequence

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


def _card(record, param):
    name = getattr(record, "name", "") or getattr(record, "label", "") or record.slug
    kind, type_ = _kind(record), TYPES[param]
    lines = _lines(name)
    return {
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
    }


def cards(limit=6):
    """Karty z czterech typów, po `home_order`, potem po nazwie."""
    found = []
    for model, param in PARAMS:
        for record in model.objects.filter(published=True, on_home=True):
            card = _card(record, param)
            found.append((record.home_order, card["name"], card))
    found.sort(key=lambda item: item[:2])
    top = [card for *_, card in found[:limit]]
    targets = [card["like"] for card in top]
    counts = dict(Like.objects.filter(target__in=targets).values_list("target", "count"))
    return [{**card, "likes": counts.get(card["like"], 0)} for card in top]


# Rozdziały biblioteki poza Pozycjami (te idą po kategorii, w kolejności orientacji ze studia).
SECTIONS = {"track": "Tory", "figure": "Figury", "sequence": "Sekwencje"}
ORIENTATION_ORDER = {o: i for i, o in enumerate(KIND_ORIENTATIONS)}


def library_groups():
    """
    Biblioteka (`/biblioteka/`): wszystko, co opublikowane, w rozdziałach. Najpierw Pozycje po
    kategorii (jak na karcie: z admina, bez niej orientacja) w kolejności orientacji ze studia
    i kolejności kategorii z admina, potem Tory, Figury i Sekwencje; w rozdziale po nazwie.
    Pustych rozdziałów nie ma.
    """
    groups = {}
    for i, (model, param) in enumerate(PARAMS):
        records = model.objects.filter(published=True).defer("data")
        if model is Pose:
            records = records.select_related("kind")
        for record in records:
            card = _card(record, param)
            if param == "pose":
                order = record.kind.order if record.kind else 0
                label = card["kind"] or "Inne"
                rank = (0, ORIENTATION_ORDER.get(record.orientation, 99), order)
            else:
                label, rank = SECTIONS[param], (i, 0, 0)
            # Klucz = kotwica: „Back” z admina i „back” z orientacji to jeden rozdział, jedno `id`.
            key = slugify(label) or "inne"
            group = groups.setdefault(key, {"label": label, "id": key, "rank": rank, "cards": []})
            # Najwcześniejsze miejsce wśród rekordów rozdziału — niezależnie od kolejności z bazy.
            group["rank"] = min(group["rank"], rank)
            group["cards"].append(card)
    for group in groups.values():
        group["cards"].sort(key=lambda card: card["name"].lower())
    return sorted(groups.values(), key=lambda group: (group["rank"], group["id"]))
