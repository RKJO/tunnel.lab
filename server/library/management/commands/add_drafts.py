"""
Szkice z filmu z repo → baza, przy każdym wdrożeniu (deploy/remote-deploy.sh), jak `add_articles`.

Pliki `library/film-drafts/<film>/*.clips.json` to wprost to, co zapisuje `npm run wideo:stala`.
Obok mogą stać Figury (`*.figures.json`) i Sekwencje (`*.sequences.json`) z
`scripts/szkice-katalogu.mjs`:
wskazują Tory i Figury po `id` z plików, a slug znajduje się tutaj.
Tor albo Figura z `replaces` (`id` starszego pliku) podmienia tamten szkic, zamiast stanąć obok;
gdy tamten skasowano, nie wchodzi wcale.
Pozycje, z których szkic korzysta (`*.poses.json`, `npm run wideo:wejscia`), wchodzą przed Torami.
Każdy wchodzi raz: skasowany albo przemianowany w aplikacji nie wraca przy następnym wdrożeniu.
"""
import json
from pathlib import Path

from django.core.management.base import BaseCommand
from django.db import transaction

from library.drafts import add_draft, drafts_author
from library.models import (
    AddedDraft,
    Clip,
    Discipline,
    Formation,
    Pose,
    Sequence,
    _pose_slugs,
    unique_slug,
)

FILES = Path(__file__).resolve().parents[2] / "film-drafts"


def read(kind):
    for path in sorted(FILES.rglob(f"*.{kind}.json")):
        yield from json.loads(path.read_text(encoding="utf-8"))


class Command(BaseCommand):
    help = "Adds film drafts from library/film-drafts, each once, as unpublished tracks."

    def handle(self, *args, **options):
        before = set(AddedDraft.objects.values_list("file_id", flat=True))
        self.add_poses(before)
        poses = set(Pose.objects.values_list("slug", flat=True))
        for item in read("clips"):
            if item["id"] in before:
                continue
            # Pozycja skasowana w aplikacji: Tor bez niej nie zagra. Wdrożenie idzie dalej,
            # a szkic spróbuje wejść następnym razem.
            if missing := _pose_slugs(item) - poses:
                names = ", ".join(sorted(missing))
                self.stderr.write(f"POMINIĘTE: {item['label']}: nie ma Pozycji {names}")
                continue
            # Kamera filmu (`eye`) nie jest częścią Toru; zostaje w pliku.
            data = {key: value for key, value in item.items() if key not in ("eye", "replaces")}
            if item.get("replaces") in before:
                self.replace(Clip, item, data)
                continue
            with transaction.atomic():
                clip, _new = add_draft(item["label"], data)
                AddedDraft.objects.create(file_id=item["id"])
            self.stdout.write(f"{clip.label}: dodany jako szkic")
        self.add_figures(before)
        self.add_sequences(before)

    def add_poses(self, before):
        for item in read("poses"):
            slug = item["id"]
            if slug in before:
                continue
            # Slug jak w pliku: po nim znajdzie ją Tor. Zajęty zostaje przy swojej Pozycji.
            if Pose.objects.filter(slug=slug).exists():
                self.stderr.write(f"POMINIĘTE: {item['name']}: jest już Pozycja {slug}")
                continue
            with transaction.atomic():
                Pose.objects.create(
                    slug=slug, name=item["name"], category=item.get("category", ""),
                    data=item, author=drafts_author(),
                )
                AddedDraft.objects.create(file_id=slug)
            self.stdout.write(f"{item['name']}: dodana jako szkic Pozycji")

    def add_figures(self, before):
        items = [item for item in read("figures") if item["id"] not in before]
        if not items:
            return
        # Tor poznaje się po locie, nie po nazwie: tę można w aplikacji zmienić.
        flights = {item["id"]: item["waypoints"] for item in read("clips")}
        saved = list(Clip.objects.filter(author=drafts_author()))
        for item in items:
            slots = []
            for slot in item["flyers"]:
                lot = flights.get(slot["clip"])
                clip = next((c for c in saved if c.data["waypoints"] == lot), None)
                if clip is None:
                    self.stderr.write(f"POMINIĘTE: {item['label']}: nie ma Toru {slot['clip']}")
                    break
                slots.append({"clipId": clip.slug, "offset": slot["offset"], "dt": slot["dt"]})
            else:
                keep = ("count", "group", "code", "meta")
                data = {**{k: item[k] for k in keep if k in item}, "flyers": slots}
                if item.get("replaces") in before:
                    self.replace(Formation, item, data)
                else:
                    self.save(Formation, item, data)

    def add_sequences(self, before):
        items = [item for item in read("sequences") if item["id"] not in before]
        if not items:
            return
        labels = {item["id"]: item["label"] for item in read("figures")}
        for item in items:
            steps = []
            for step in item["steps"]:
                own = Formation.objects.filter(author=drafts_author(), label=labels[step["figure"]])
                if not (figure := own.first()):
                    self.stderr.write(f"POMINIĘTE: {item['label']}: nie ma {step['figure']}")
                    break
                steps.append({**step, "figure": figure.slug})
            else:
                self.save(Sequence, item, {"count": item["count"], "steps": steps})

    def replace(self, model, item, data):
        """Ten sam rekord z nowym lotem: slug i numer zostają, więc nie gubi go nic, co wskazuje."""
        # Figura i Tor mogą mieć tę samą nazwę u różnych autorów; podmienia się tylko szkic konta.
        record = model.objects.filter(author=drafts_author(), label=item["label"]).first()
        with transaction.atomic():
            if record:
                record.data = data
                if model is Clip:
                    record.approved = None  # zatwierdzony był tamten lot
                record.save()
            AddedDraft.objects.create(file_id=item["id"])
        done = "podmieniony" if record else "nie podmieniam, skasowany albo ma inną nazwę"
        self.stdout.write(f"{item['label']}: {done}")

    def save(self, model, item, data):
        author = drafts_author()
        # Ta sama nazwa w Solo, 2-way i 4-way to trzy rekordy, a slug po nazwie dałby jeden.
        name, n = item["label"], 1
        while model.objects.filter(author=author, label=name).exists():
            n += 1
            name = f"{item['label']} · {n}"
        with transaction.atomic():
            slug = unique_slug(model, name, author, name_field="label")
            record = model.objects.create(slug=slug, label=name, data=data, author=author)
            record.disciplines.set(Discipline.objects.filter(slug__in=item["disciplines"]))
            AddedDraft.objects.create(file_id=item["id"])
        self.stdout.write(f"{record.label}: dodana jako szkic")
