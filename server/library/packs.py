"""
Paczka szkiców: jeden JSON z Pozycjami, Torami, Figurami i Sekwencjami → baza, bez wdrożenia.

Wchodzi trzema drogami do tego samego miejsca (`POST /api/drafts/`): kafel „Szkice i uwagi” na
telefonie, `npm run wgraj` z kluczem narzędzia i każdy inny program. Wszystko należy do konta
szkiców i jest nieopublikowane.

Paczka to lista rekordów w kształcie ze `schema/*.schema.json` (albo obiekt z takimi listami).
Rodzaj wynika z zawartości, kolejność nie ma znaczenia. Różnice wobec schematów:
- `id` to nazwa rekordu w paczkach. Drugi raz z tym samym `id` = nowa wersja tego samego rekordu:
  numer, nazwa i wszystko, co go używa, zostają.
- odniesienia (`poseId`, `clipId`, `figure`) to `id` z paczki, slug z biblioteki albo numer (T12).
- `replaces` (numer, slug albo `id`): podmień ten szkic, zamiast dodać nowy.
- `disciplines` przy Figurze i Sekwencji.
- `answers`: odpowiedzi na uwagi (`notes.py`), `{"12": "nogi niżej o 10°"}`; uwaga jest załatwiona.
"""
import re

from django.core.exceptions import ValidationError
from django.db import transaction

from .drafts import ROOM, drafts_author
from .models import (
    AddedDraft,
    Clip,
    Discipline,
    Formation,
    Note,
    Pose,
    Sequence,
    sequences_using,
    unique_slug,
)
from .notes import close

MOST = 300  # rekordów naraz: cała biblioteka mieści się w dwóch paczkach

# rodzaj: model, pole nazwy, po czym go poznać, co z niego zostaje, litera numeru, parametr linku
KINDS = {
    "pose": (Pose, "name", "joints", "category orientation body joints cues", "P", "pose"),
    "clip": (Clip, "label", "waypoints", "closed facing aimAt waypoints", "T", "track"),
    "figure": (Formation, "label", "flyers", "count code group flyers", "F", "figure"),
    "sequence": (Sequence, "label", "steps", "count steps", "SQ", "sequence"),
}
WORDS = {"pose": "Pozycji", "clip": "Toru", "figure": "Figury"}


class BadPack(ValueError):
    """Paczki nie da się przeczytać; treść to zdanie dla człowieka."""


class Skip(Exception):
    """Ten rekord nie wchodzi, reszta idzie dalej."""


def items_of(pack):
    """`[(rodzaj, rekord)]` w kolejności, w jakiej jedne mogą wskazywać na drugie."""
    marks = {kind: spec[2] for kind, spec in KINDS.items()}
    if isinstance(pack, dict) and not any(mark in pack for mark in marks.values()):
        pack = [item for part in pack.values() if isinstance(part, list) for item in part]
    elif isinstance(pack, dict):
        pack = [pack]
    if not isinstance(pack, list) or not pack:
        raise BadPack("To nie jest paczka szkiców: nie ma w niej żadnego rekordu.")
    if len(pack) > MOST:
        raise BadPack(f"W paczce jest {len(pack)} rekordów, a naraz wchodzi najwyżej {MOST}.")
    out = {kind: [] for kind in KINDS}
    for n, item in enumerate(pack, start=1):
        kind = next((k for k, mark in marks.items() if isinstance(item, dict) and mark in item), "")
        if not kind:
            raise BadPack(f"Rekord {n} nie jest Pozycją, Torem, Figurą ani Sekwencją.")
        name = item.get(KINDS[kind][1])
        if not isinstance(name, str) or not name.strip():
            raise BadPack(f"Rekord {n} nie ma nazwy.")
        if not isinstance(item.get("id", name), str):
            raise BadPack(f"Rekord {n} ({name}): `id` ma być tekstem.")
        out[kind].append(item)
    return [(kind, item) for kind, items in out.items() for item in items]


def find(kind, ref, own=False):
    """Rekord po `id` z paczki, slugu albo numerze (T12). `own`: tylko szkic."""
    if not isinstance(ref, str) or not ref:
        return None
    model, *_, letter, _param = KINDS[kind]
    drafts = model.objects.filter(author=drafts_author())
    records = drafts if own else model.objects.all()
    number = re.fullmatch(rf"{letter}(\d{{1,9}})", ref, re.IGNORECASE)
    return (
        drafts.filter(data__meta__draft=ref).first()
        or records.filter(slug=ref).first()
        or (number and records.filter(pk=int(number[1])).first())
        or None
    )


def point(kind, ref):
    if record := find(kind, ref):
        return record.slug
    raise Skip(f"nie ma {WORDS[kind]} „{ref}”")


def data_of(kind, item):
    """Dane rekordu ze slugami zamiast odniesień z paczki."""
    data = {key: item[key] for key in KINDS[kind][3].split() if key in item}
    meta = item["meta"] if isinstance(item.get("meta"), dict) else {}
    data["meta"] = {**meta, "draft": item["id"]}
    refer = {"clip": ("waypoints", "pose", "poseId"), "figure": ("flyers", "clip", "clipId"),
             "sequence": ("steps", "figure", "figure")}.get(kind)
    if refer:
        many, target, key = refer
        rows = data[many]
        if not isinstance(rows, list) or not all(isinstance(row, dict) for row in rows):
            raise Skip(f"`{many}` ma być listą")
        # W plikach z repo Figura wskazuje Tor polem `clip`.
        rows = [{("clipId" if kind == "figure" and k == "clip" else k): v for k, v in row.items()}
                for row in rows]
        data[many] = [{**r, key: point(target, r[key])} if r.get(key) else r for r in rows]
    return data


def same(record, data):
    """Czy to ten sam ruch; `id`, nazwę i orientację dopisuje serwer, a `meta` to pochodzenie."""
    own = {"id", "name", "label", "category", "orientation", "meta"}
    keys = (set(record.data) | set(data)) - own
    return all(record.data.get(key) == data.get(key) for key in keys)


def came_before(kind, item, name, data):
    """Szkic, który wszedł inną drogą, zanim były paczki: z repo (`add_drafts`) albo z „Wideo”."""
    model, name_field = KINDS[kind][:2]
    drafts = model.objects.filter(author=drafts_author())
    if AddedDraft.objects.filter(file_id=item["id"]).exists():
        if record := drafts.filter(**{name_field: name}).first():
            return record
    if kind == "clip":
        # ponytail: przegląd w Pythonie, jak w `add_draft`; przy setkach szkiców zapytanie po JSON.
        return next((c for c in drafts if c.data["waypoints"] == data["waypoints"]), None)
    return None


def store(kind, item):
    """Zapisuje jeden rekord. Zwraca `(rekord, "new" | "changed" | "same")`."""
    model, name_field = KINDS[kind][:2]
    author = drafts_author()
    name = item[name_field].strip()[:ROOM]
    item = {**item, "id": item.get("id") or name}
    data = data_of(kind, item)
    record = find(kind, item["id"], own=True) or came_before(kind, item, name, data)
    if not record and item.get("replaces"):
        record = find(kind, item["replaces"], own=True)
        if not record:
            raise Skip(f"nie ma szkicu „{item['replaces']}”, który ma podmienić")
    if kind == "sequence":
        used = Formation.objects.filter(slug__in=[s.get("figure") for s in data["steps"]])
        if any(f.data.get("count") != data.get("count") for f in used):
            raise Skip("jej Figury mają inną liczbę flyerów")
    if record:
        if same(record, data):
            if (record.data.get("meta") or {}).get("draft") != item["id"]:
                # Szkic sprzed paczek dostaje ich `id`, żeby następna wersja go znalazła.
                record.data = {**record.data, "meta": data["meta"]}
                model.objects.filter(pk=record.pk).update(data=record.data)
            return record, "same"
        if kind == "figure" and record.data.get("count") != data.get("count"):
            if sequences_using(record.slug):
                raise Skip("ma inną liczbę flyerów, a używa jej Sekwencja")
        record.data = data
        for field in ("approved", "needs_fix"):  # ocena była dla poprzedniej wersji
            if hasattr(record, field):
                setattr(record, field, model._meta.get_field(field).get_default())
        record.save()
        what = "changed"
    else:
        # Ta sama nazwa to nie ten sam rekord: nowy dostaje „ · 2”, „ · 3”…
        free, n = name, 1
        while model.objects.filter(author=author, **{name_field: free}).exists():
            n += 1
            free = f"{name} · {n}"
        slug = unique_slug(model, free, author, name_field=name_field)
        extra = {"category": item.get("category", "")} if kind == "pose" else {}
        record = model.objects.create(
            slug=slug, data=data, author=author, **{name_field: free}, **extra
        )
        what = "new"
    if "disciplines" in item and hasattr(record, "disciplines"):
        record.disciplines.set(Discipline.objects.filter(slug__in=item["disciplines"]))
    return record, what


def answer(answers):
    """Załatwia uwagi, na które odpowiada ten rekord; już załatwionych nie rusza."""
    answers = answers if isinstance(answers, dict) else {}
    ids = [int(key) for key in answers if str(key).isdecimal() and len(str(key)) < 10]
    for note in Note.objects.filter(pk__in=ids, done=None):
        close(note, reply=answers[str(note.pk)] or "")


def load_pack(pack, check=False):
    """
    Wgrywa paczkę i mówi o każdym rekordzie: `{ kind, name, what, why, number, link }`, `what` =
    new, changed, same albo skipped. `check`: to samo, ale baza zostaje, jaka była.
    """
    out = []
    items = items_of(pack)
    with transaction.atomic():
        for kind, item in items:
            _model, name_field, _mark, _keep, letter, param = KINDS[kind]
            row = {"kind": kind, "name": item[name_field], "why": "", "number": None, "link": None}
            try:
                with transaction.atomic():
                    record, row["what"] = store(kind, item)
                    answer(item.get("answers"))
                row["name"] = getattr(record, name_field)
                if not check or row["what"] != "new":
                    row |= {"number": f"{letter}{record.pk}", "link": f"?{param}={record.slug}"}
            except Skip as exc:
                row |= {"what": "skipped", "why": str(exc)}
            except ValidationError as exc:
                row |= {"what": "skipped", "why": "; ".join(exc.messages)[:300]}
            out.append(row)
        if check:
            transaction.set_rollback(True)
    return out
