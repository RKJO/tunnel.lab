from pathlib import Path

from django.core.management.base import BaseCommand

from www.models import Article

CONTENT = Path(__file__).resolve().parents[2] / "content"
ARTICLES = {
    "wymagania-do-kursu-aff": {
        "title": "Wymagania do kursu AFF",
        "lead": "Wiek, waga, badania i ubezpieczenie: co musisz mieć, zanim zapiszesz się na kurs "
                "spadochronowy AFF.",
        "offer": "aff",
    },
    "droga-w-tunelu": {
        "title": "Droga w tunelu: od pierwszego lotu do zawodów",
        "lead": "Mapa latania w tunelu: pozycje, tory, tranzycje i figury po kolei, a potem "
                "gałęzie, które wybierasz sam, aż do FS, VFS i Dynamicu.",
        "offer": "indywidualne",
    },
}


class Command(BaseCommand):
    help = (
        "Dodaje artykuły z www/content, których nie ma jeszcze w bazie, jako ukryte szkice. "
        "Istniejących nie rusza: publikuje się je i poprawia w adminie."
    )

    def handle(self, *args, **options):
        for slug, fields in ARTICLES.items():
            body = (CONTENT / f"{slug}.md").read_text(encoding="utf-8")
            _, added = Article.objects.get_or_create(
                slug=slug, defaults={**fields, "body": body}
            )
            self.stdout.write(f"{slug}: {'dodany jako szkic' if added else 'już jest'}")
