"""
Szkice z filmu z repo → baza, przy każdym wdrożeniu (deploy/remote-deploy.sh), jak `add_articles`.

Pliki `library/film-drafts/<film>/*.clips.json` to wprost to, co zapisuje `npm run wideo:stala`.
Każdy wchodzi raz: skasowany albo przemianowany w aplikacji nie wraca przy następnym wdrożeniu.
"""
import json
from pathlib import Path

from django.core.management.base import BaseCommand
from django.db import transaction

from library.drafts import add_draft
from library.models import AddedDraft, Pose, _pose_slugs

FILES = Path(__file__).resolve().parents[2] / "film-drafts"


class Command(BaseCommand):
    help = "Adds film drafts from library/film-drafts, each once, as unpublished tracks."

    def handle(self, *args, **options):
        before = set(AddedDraft.objects.values_list("file_id", flat=True))
        poses = set(Pose.objects.values_list("slug", flat=True))
        for path in sorted(FILES.rglob("*.clips.json")):
            for item in json.loads(path.read_text(encoding="utf-8")):
                if item["id"] in before:
                    continue
                # Pozycja skasowana w aplikacji: Tor bez niej nie zagra. Wdrożenie idzie dalej,
                # a szkic spróbuje wejść następnym razem.
                if missing := _pose_slugs(item) - poses:
                    names = ", ".join(sorted(missing))
                    self.stderr.write(f"POMINIĘTE: {item['label']}: nie ma Pozycji {names}")
                    continue
                # Kamera filmu (`eye`) nie jest częścią Toru; zostaje w pliku.
                data = {key: value for key, value in item.items() if key != "eye"}
                with transaction.atomic():
                    clip, _new = add_draft(item["label"], data)
                    AddedDraft.objects.create(file_id=item["id"])
                self.stdout.write(f"{clip.label}: dodany jako szkic")
