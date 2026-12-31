"""
Uwagi właściciela do rekordów (30.12.2026): co poprawić i w której sekundzie lotu.

Piszą je ludzie w aplikacji. Czyta je też Claude: kluczem konta szkiców (`npm run uwagi`) albo z
pliku `GET /api/notes/pack/`, w którym są od razu rekordy w kształcie paczki szkiców (`packs.py`).
Odpowiedź wraca w paczce (`answers`) albo przez `POST /api/notes/<id>/done/`.
"""
import math

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .drafts import DRAFTS_USER
from .models import Clip, Formation, Note, Pose, Sequence

KINDS = {"poses": Pose, "clips": Clip, "formations": Formation, "sequences": Sequence}
LETTERS = {"poses": "P", "clips": "T", "formations": "F", "sequences": "SQ"}
KIND_OF = {model: kind for kind, model in KINDS.items()}
LINKS = {"poses": "pose", "clips": "track", "formations": "figure", "sequences": "sequence"}


def name_of(record):
    return record.name if isinstance(record, Pose) else record.label


def note_json(note):
    record = note.target
    kind = KIND_OF[type(record)]
    return {
        "id": note.pk, "kind": kind, "slug": record.slug, "number": f"{LETTERS[kind]}{record.pk}",
        "name": name_of(record), "t": note.t, "text": note.text, "view": note.view,
        "created": note.created, "done": note.done, "reply": note.reply,
    }


def sees_all(user):
    return user.is_superuser or user.username == DRAFTS_USER


def visible(user, **filters):
    """Uwagi do moich rekordów i moje własne; admin i konto szkiców widzą wszystkie."""
    notes = Note.objects.filter(**filters).select_related("content_type").prefetch_related("target")
    return [n for n in notes if n.target and (
        sees_all(user) or user.pk in (n.author_id, n.target.author_id))]


def close(note, done=True, reply=""):
    """Załatwia uwagę albo otwiera ją z powrotem. Bez otwartych uwag rekord wraca do przejrzenia."""
    note.done = timezone.now() if done else None
    note.reply = str(reply)[:1000] if done else ""
    note.save(update_fields=["done", "reply"])
    record = note.target
    waits = record.notes.filter(done=None).exists()
    if record.needs_fix != waits:
        mark(record, waits)


def mark(record, needs_fix):
    """Ocena bez przepisywania rekordu: jego danych uwaga nie dotyka."""
    fields = {"needs_fix": needs_fix, **({"approved": None} if needs_fix else {})}
    type(record).objects.filter(pk=record.pk).update(**fields)


def _people_only(request):
    if isinstance(request.auth, Token):
        raise PermissionDenied("Uwagi pisze się w aplikacji.")


def _may_change(user, record):
    if not (record.author_id == user.pk or user.is_superuser):
        raise PermissionDenied("Uwagi pisze autor rekordu albo administrator.")


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def notes(request):
    if request.method == "GET":
        return Response([note_json(n) for n in visible(request.user)])
    _people_only(request)
    model = KINDS.get(request.data.get("kind"))
    if not model:
        raise ValidationError({"detail": "Nieznany rodzaj rekordu."})
    record = get_object_or_404(model, slug=str(request.data.get("slug")))
    _may_change(request.user, record)
    text, t = request.data.get("text"), request.data.get("t")
    if not isinstance(text, str) or not text.strip() or len(text) > 1000:
        raise ValidationError({"detail": "Uwaga ma mieć od 1 do 1000 znaków."})
    number = isinstance(t, (int, float)) and not isinstance(t, bool)
    if t is not None and not (number and math.isfinite(t) and 0 <= t <= 3600):
        raise ValidationError({"detail": "Moment lotu to liczba sekund."})
    with transaction.atomic():
        note = Note.objects.create(
            target=record, text=text.strip(), t=t, author=request.user,
            view=str(request.data.get("view") or "")[:40],
        )
        mark(record, True)
    return Response(note_json(note), status=status.HTTP_201_CREATED)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def note(request, pk):
    _people_only(request)
    found = get_object_or_404(Note, pk=pk)
    _may_change(request.user, found.target)
    with transaction.atomic():
        if not found.done:
            close(found)
        found.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def note_done(request, pk):
    """`{done, reply}`: autor rekordu, admin albo konto szkiców swoim kluczem."""
    found = get_object_or_404(Note, pk=pk)
    if request.user.username != DRAFTS_USER:
        _may_change(request.user, found.target)
    with transaction.atomic():
        close(found, request.data.get("done", True) is not False, request.data.get("reply") or "")
    return Response(note_json(found))


def _parts(record):
    """Slugi rekordów, z których ten się składa: `[(model, slug)]`."""
    data = record.data
    if isinstance(record, Clip):
        return [(Pose, w["poseId"]) for w in data["waypoints"] if w.get("poseId")]
    if isinstance(record, Formation):
        return [(Clip, s["clipId"]) for s in data["flyers"]]
    if isinstance(record, Sequence):
        local = [w for s in data["steps"] for c in (s.get("local") or {}).values()
                 for w in c["waypoints"]]
        return [(Formation, s["figure"]) for s in data["steps"]] + [
            (Pose, w["poseId"]) for w in local if w.get("poseId")]
    return []


def pack_id(record):
    """`id`, pod którym paczka znajdzie ten rekord: własne z paczki albo slug."""
    return (record.data.get("meta") or {}).get("draft") or record.slug


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def notes_pack(request):
    """Otwarte uwagi i komplet rekordów, których dotyczą, razem z częściami. Dla Claude."""
    opened = visible(request.user, done=None)
    records, queue = {}, [n.target for n in opened]
    while queue:
        record = queue.pop()
        key = (type(record), record.slug)
        if key in records:
            continue
        records[key] = record
        for model, slug in set(_parts(record)) - set(records):
            queue += model.objects.filter(slug=slug)
    res = Response({
        "notes": [{**note_json(n), "record": pack_id(n.target),
                   "link": f"?{LINKS[KIND_OF[type(n.target)]]}={n.target.slug}"} for n in opened],
        "records": [
            {**r.data, "id": pack_id(r), "slug": r.slug,
             "number": f"{LETTERS[KIND_OF[type(r)]]}{r.pk}"} for r in records.values()],
    })
    res["Content-Disposition"] = 'attachment; filename="uwagi.json"'
    return res
