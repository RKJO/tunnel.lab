"""Karty „Zobacz w 3D”: karuzela na głównej (rekordy „na głównej” z admina) i biblioteka."""
from django.conf import settings
from django.utils.text import slugify
from django.utils.translation import get_language, gettext, gettext_noop

from library.models import KIND_ORIENTATIONS, Clip, Formation, Pose, Sequence

from .models import Like

# Parametr adresu, z którym player otwiera rekord danego typu (src/ui/deepLink.js).
PARAMS = ((Pose, "pose"), (Clip, "track"), (Formation, "figure"), (Sequence, "sequence"))
# Rodzaj rekordu na karcie, po parametrze adresu.
TYPES = {
    "pose": gettext_noop("pozycja"), "track": gettext_noop("tor"),
    "figure": gettext_noop("figura"), "sequence": gettext_noop("sekwencja"),
}


def _kind(record):
    if isinstance(record, Pose):
        # Jak kolumna „rodzaj” w adminie Pozycji: kategoria z panelu, bez niej orientacja.
        if record.kind:
            return record.kind.name
        return record.orientation.replace("-", " ").capitalize()
    if isinstance(record, Formation):
        if record.code:
            return gettext("Figura · {code}").format(code=record.code)
        return gettext("Figura")
    return gettext("Tor") if isinstance(record, Clip) else gettext("Sekwencja")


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
    kind, type_ = _kind(record), gettext(TYPES[param])
    lang = "&lang=en" if get_language() == "en" else ""
    return {
        "name": name,
        "lines": _lines(name),
        "kind": kind,
        # Bez powtórzenia rodzaju („Tor” + „tor”, „Figura · A” + „figura”).
        "type": "" if kind.lower().startswith(type_) else type_,
        "cover": record.cover.url if record.cover else None,
        # `player=1`: ze strony zawsze widok oglądającego, też dla zalogowanego instruktora (25.10).
        # `lang=en`: z angielskich stron player otwiera się po angielsku (src/i18n.js).
        "href": f"{settings.STUDIO_URL}?{param}={record.slug}&player=1{lang}",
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


# Rozdziały biblioteki poza Pozycjami. Tory nie mają rozdziału: stoją pod swoją Pozycją.
SECTIONS = {"figure": gettext_noop("Figury"), "sequence": gettext_noop("Sekwencje")}
ORIENTATION_ORDER = {o: i for i, o in enumerate(KIND_ORIENTATIONS)}
# Belly, Back i Side: jeden rozdział z podrozdziałami, obok Head up i Head down (właściciel 25.10).
HORIZONTAL = {"belly", "back", "side"}


def _start_pose(clip):
    """Pozycja, od której Tor się zaczyna: pierwsze jawne `poseId` (zapis toru je stempluje)."""
    return next((w["poseId"] for w in clip.data.get("waypoints", []) if w.get("poseId")), None)


def _tracks(n):
    if n == 1:
        return gettext("1 tor")
    few = n % 10 in (2, 3, 4) and n % 100 not in (12, 13, 14)
    return gettext("{n} tory" if few else "{n} torów").format(n=n)


def library_groups():
    """
    Biblioteka (`/biblioteka/`): wszystko, co opublikowane, w rozdziałach. Najpierw Pozycje po
    kategorii (jak na karcie: z admina, bez niej orientacja) w kolejności orientacji ze studia
    i kolejności kategorii z admina; Belly, Back i Side jako podrozdziały „Horizontal”. Pod
    okładką Pozycji jej opublikowane Tory (te, które się od niej zaczynają) jako linki. Potem
    Figury i Sekwencje; w rozdziale po nazwie. Pustych rozdziałów nie ma.
    """
    chapters = {}

    def place(label, rank, sub_label, card):
        # Klucz = kotwica: „Back” z admina i „back” z orientacji to jeden rozdział, jedno `id`.
        key = slugify(label) or slugify(gettext("Inne"))
        chapter = chapters.setdefault(key, {"label": label, "id": key, "rank": rank, "subs": {}})
        # Najwcześniejsze miejsce wśród rekordów rozdziału — niezależnie od kolejności z bazy.
        chapter["rank"] = min(chapter["rank"], rank)
        sub = chapter["subs"].setdefault(
            slugify(sub_label), {"label": sub_label, "rank": rank, "cards": []}
        )
        sub["rank"] = min(sub["rank"], rank)
        sub["cards"].append(card)

    poses = {}
    for pose in Pose.objects.filter(published=True).defer("data").select_related("kind"):
        card = poses[pose.slug] = {**_card(pose, "pose"), "tracks": []}
        label = card["kind"] or gettext("Inne")
        order = pose.kind.order if pose.kind else 0
        rank = (0, ORIENTATION_ORDER.get(pose.orientation, 99), order)
        if pose.orientation in HORIZONTAL:
            place("Horizontal", rank, label, card)
        else:
            place(label, rank, "", card)
    for clip in Clip.objects.filter(published=True):
        # Tor bez opublikowanej Pozycji startowej nie ma gdzie stanąć (oglądający go nie odtworzy).
        if card := poses.get(_start_pose(clip)):
            card["tracks"].append(_card(clip, "track"))
    for i, (model, param) in enumerate(PARAMS):
        if param not in SECTIONS:
            continue
        for record in model.objects.filter(published=True).defer("data"):
            place(gettext(SECTIONS[param]), (i, 0, 0), "", {**_card(record, param), "tracks": []})

    groups = []
    for chapter in sorted(chapters.values(), key=lambda c: (c["rank"], c["id"])):
        subs = sorted(chapter["subs"].values(), key=lambda s: (s["rank"], s["label"]))
        for sub in subs:
            sub["cards"].sort(key=lambda card: card["name"].lower())
            for card in sub["cards"]:
                card["tracks"].sort(key=lambda track: track["name"].lower())
                card["badge"] = _tracks(len(card["tracks"]))
            sub["count"] = sum(1 + len(card["tracks"]) for card in sub["cards"])
        groups.append({**chapter, "subs": subs, "count": sum(sub["count"] for sub in subs)})
    return groups
