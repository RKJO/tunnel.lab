"""
Wgranie katalogu pozycji z repo do bazy.

Po sprawdzeniu, że runda tam i z powrotem jest wierna, pliki
`src/poses/*/neutral.js` mogą zniknąć — baza staje się jedynym źródłem prawdy.
"""
import json
import re
from pathlib import Path

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from library.models import Pose

DRAFT_SLUG = re.compile(r"^[-\w]+-wideo-[-\w]+$")


def check_drafts(model, items):
    """`--draft` adds only new `<slug>-wideo-<id>` records, never over the catalog."""
    max_length = model._meta.get_field("slug").max_length
    slugs = [item.get("id", "") for item in items]
    for slug in slugs:
        if not DRAFT_SLUG.match(slug) or len(slug) > max_length:
            raise CommandError(
                f"draft slug must look like <slug>-wideo-<id>, at most {max_length} characters: "
                f"{slug!r}"
            )
    if len(set(slugs)) < len(slugs):
        raise CommandError("the same draft id twice in one file")
    taken = sorted(model.objects.filter(slug__in=slugs).values_list("slug", flat=True))
    if taken:
        raise CommandError(f"draft exists: {', '.join(taken)}")


class Command(BaseCommand):
    help = "Imports poses from a JSON dump (scripts/dump-poses.mjs)."

    def add_arguments(self, parser):
        parser.add_argument("file", help="dump from npm run dump")
        parser.add_argument(
            "--author", required=True, help="instructor username who owns the poses"
        )
        # Wdrożenie importuje przy każdym deployu: bez tej flagi Pozycja usunięta w aplikacji
        # wracałaby z katalogu, a poprawiona — traciłaby poprawki (baza to źródło prawdy).
        parser.add_argument(
            "--if-empty", action="store_true", help="skip when the library already has poses"
        )
        parser.add_argument(
            "--draft", action="store_true", help="unpublished sketches under new -wideo- slugs"
        )

    def handle(self, *args, **options):
        if options["if_empty"] and Pose.objects.exists():
            self.stdout.write("Pominięte: biblioteka ma już Pozycje (--if-empty).")
            return
        try:
            author = User.objects.get(username=options["author"])
        except User.DoesNotExist as exc:
            raise CommandError(
                f"Nie ma użytkownika {options['author']!r} — konto zakłada się w /admin."
            ) from exc
        items = json.loads(Path(options["file"]).read_text(encoding="utf-8"))
        if options["draft"]:
            check_drafts(Pose, items)
        # Zrzut wchodzi w całości albo wcale. Połowicznie zmigrowana biblioteka
        # jest gorsza niż brak migracji — zamiast debugować stan pośredni.
        with transaction.atomic():
            for item in items:
                # `author` w WARUNKU wyszukania, nie w `defaults` — ten sam powód
                # co w PoseSerializer.create: slug zajęty przez CUDZY rekord ma
                # rzucić IntegrityError, a nie po cichu przepisać go na --author.
                Pose.objects.update_or_create(
                    slug=item["id"],
                    author=author,
                    defaults={
                        "name": item["name"],
                        # Zrzut z Taska 12 niesie `orientation`; `category` liczy Pose.clean().
                        "category": item.get("category", ""),
                        "data": item,
                        # Katalog bazowy jest wspólny — każdy instruktor musi go widzieć;
                        # szkic z filmu czeka na przegląd właściciela.
                        "published": not options["draft"],
                    },
                )
        self.stdout.write(self.style.SUCCESS(f"Imported {len(items)} poses."))
