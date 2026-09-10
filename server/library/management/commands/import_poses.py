"""
Wgranie katalogu pozycji z repo do bazy.

Po sprawdzeniu, że runda tam i z powrotem jest wierna, pliki
`src/poses/*/neutral.js` mogą zniknąć — baza staje się jedynym źródłem prawdy.
"""
import json
from pathlib import Path

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand

from library.models import Pose


class Command(BaseCommand):
    help = "Imports poses from a JSON dump (scripts/dump-poses.mjs)."

    def add_arguments(self, parser):
        parser.add_argument("plik", help="dump from npm run dump")
        parser.add_argument("--author", required=True, help="instructor username who owns the poses")

    def handle(self, *args, **options):
        author = User.objects.get(username=options["author"])
        items = json.loads(Path(options["plik"]).read_text(encoding="utf-8"))
        for item in items:
            Pose.objects.update_or_create(
                slug=item["id"],
                defaults={
                    "name": item["name"],
                    "category": item["category"],
                    "data": item,
                    "author": author,
                    # Katalog bazowy jest wspólny — każdy instruktor musi go widzieć.
                    "published": True,
                },
            )
        self.stdout.write(self.style.SUCCESS(f"Imported {len(items)} poses."))
