"""
Wgranie torów z pliku JSON (np. scripts/solo-speed.mjs) do bazy.

Lustro `import_poses`, z tą samą zasadą własności: `author` siedzi
w WARUNKU wyszukania, więc slug zajęty przez cudzy rekord kończy się
głośnym IntegrityError, a nie cichą zmianą właściciela.
"""
import json
from pathlib import Path

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from library.management.commands.import_poses import check_drafts
from library.models import Clip, Pose


class Command(BaseCommand):
    help = "Imports clips from a JSON dump (e.g. scripts/solo-speed.mjs)."

    def add_arguments(self, parser):
        parser.add_argument("file", help="JSON list of clips")
        parser.add_argument(
            "--author", required=True, help="instructor username who owns the clips"
        )
        parser.add_argument(
            "--draft", action="store_true", help="unpublished sketches under new -wideo- slugs"
        )

    def handle(self, *args, **options):
        try:
            author = User.objects.get(username=options["author"])
        except User.DoesNotExist as exc:
            raise CommandError(
                f"Nie ma użytkownika {options['author']!r} — konto zakłada się w /admin."
            ) from exc
        items = json.loads(Path(options["file"]).read_text(encoding="utf-8"))
        if options["draft"]:
            check_drafts(Clip, items)

        # FK-check jak w ClipSerializer: tor wskazujący nieistniejącą pozycję
        # wywalałby się dopiero u tego, kto go wczyta w przeglądarce.
        wanted = {
            waypoint["poseId"]
            for item in items
            for waypoint in item.get("waypoints", [])
            if waypoint.get("poseId")
        }
        known = set(Pose.objects.filter(slug__in=wanted).values_list("slug", flat=True))
        if wanted - known:
            missing = ", ".join(sorted(wanted - known))
            raise CommandError(f"Tory wskazują pozycje, których nie ma w bazie: {missing}")

        with transaction.atomic():
            for item in items:
                Clip.objects.update_or_create(
                    slug=item["id"],
                    author=author,
                    defaults={
                        "label": item["label"],
                        "data": item,
                        # Jak katalog pozycji: figury zawodnicze są wspólne, szkic z filmu nie.
                        "published": not options["draft"],
                    },
                )
        self.stdout.write(self.style.SUCCESS(f"Imported {len(items)} clips."))
