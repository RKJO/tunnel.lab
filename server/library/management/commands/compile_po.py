from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand

from config.po import mo_bytes, parse_po


class Command(BaseCommand):
    help = "Compiles LOCALE_PATHS/*/LC_MESSAGES/*.po to .mo without GNU gettext."

    def handle(self, *args, **options):
        for root in settings.LOCALE_PATHS:
            for po in sorted(Path(root).glob("*/LC_MESSAGES/*.po")):
                catalog = parse_po(po.read_text(encoding="utf-8"))
                po.with_suffix(".mo").write_bytes(mo_bytes(catalog))
                self.stdout.write(f"{po.with_suffix('.mo')}: {len(catalog) - 1} tłumaczeń")
