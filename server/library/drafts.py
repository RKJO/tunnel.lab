"""
Szkice z filmu na półce „Szkice z filmu” (studio, zakładka Tory).

Szkic to zwykły, nieopublikowany Tor, tylko należący do osobnego konta. Własność chroni oryginał:
zapis z edytora robi z cudzego szkicu własny Tor (`unique_slug`), więc poprawki stają obok, a to,
co odczytano z filmu, zostaje. Usunąć szkic może admin.
"""
from django.contrib.auth.hashers import make_password
from django.contrib.auth.models import User

from .models import Clip, Formation, Pose, Sequence, substance, unique_slug

DRAFTS_USER = "szkice-z-filmu"
ROOM = 100  # znaków nazwy: razem z „ · 2”, „ · 3”… mieści się w etykiecie i w slugu


def drafts_author():
    """Konto szkiców. Bez hasła: nikt się na nie nie zaloguje, dopóki admin mu go nie ustawi."""
    return User.objects.get_or_create(
        username=DRAFTS_USER,
        defaults={"first_name": "Szkice z filmu", "password": make_password(None)},
    )[0]


def add_draft(label, data):
    """
    `(szkic, nowy)`. Drugi raz ten sam lot to ten sam rekord, a inny pod zajętą nazwą dostaje
    „ · 2”, „ · 3”…: szkicu nic nie nadpisuje.
    """
    author = drafts_author()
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


def own_copy(record, user):
    """
    Zatwierdzony szkic staje się własnym rekordem (właściciel 30.12.2026), a oryginał zostaje.
    Idzie z nim wszystko ze szkiców, z czego się składa: Figura leci wtedy na własnych Torach, a nie
    na szkicach. Części dostają tę samą ocenę, chyba że czekają na poprawkę. Drugie zatwierdzenie
    trafia w tę samą kopię, a własny rekord o tej samej nazwie nie jest nadpisywany.
    """
    if record.author.username != DRAFTS_USER or record.author_id == user.pk:
        return record
    model = type(record)
    data = _on_own_parts(record, user)
    # ponytail: przegląd w Pythonie, jak wyżej.
    mine = list(model.objects.filter(author=user))
    if same := next((r for r in mine if substance(r.data) == substance(data)), None):
        return same
    field = "name" if model is Pose else "label"
    taken, label = {r.slug for r in mine}, getattr(record, field)
    name, n = label[:ROOM], 1
    while (slug := unique_slug(model, name, user, name_field=field)) in taken:
        n += 1
        name = f"{label[:ROOM]} · {n}"
    extra = {"category": record.category, "kind": record.kind} if model is Pose else {}
    copy = model.objects.create(
        slug=slug, data=data, author=user, approved=record.approved, needs_fix=record.needs_fix,
        **{field: name}, **extra,
    )
    if hasattr(record, "disciplines"):
        copy.disciplines.set(record.disciplines.all())
    return copy


def _on_own_parts(record, user):
    """Dane rekordu z odniesieniami przestawionymi ze szkiców na własne kopie."""
    def part(model, slug):
        found = model.objects.filter(slug=slug, author__username=DRAFTS_USER).first()
        if not found:
            return slug
        if record.approved and not found.approved and not found.needs_fix:
            found.approved = record.approved
            found.save(update_fields=["approved"])
        return own_copy(found, user).slug

    def flight(data):
        return {**data, "waypoints": [
            {**w, "poseId": part(Pose, w["poseId"])} if w.get("poseId") else w
            for w in data["waypoints"]]}

    data = record.data
    if isinstance(record, Clip):
        return flight(data)
    if isinstance(record, Formation):
        return {**data, "flyers": [
            {**s, "clipId": part(Clip, s["clipId"])} for s in data["flyers"]]}
    if isinstance(record, Sequence):
        steps = [{**s, "figure": part(Formation, s["figure"])} for s in data["steps"]]
        for step in steps:
            if step.get("local"):
                step["local"] = {k: flight(v) for k, v in step["local"].items()}
        return {**data, "steps": steps}
    return data
