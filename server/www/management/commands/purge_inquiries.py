from django.core.management.base import BaseCommand

from www.models import Inquiry


class Command(BaseCommand):
    help = "Usuwa zgłoszenia starsze niż 12 miesięcy (polityka prywatności, plan strony D13)."

    def handle(self, *args, **options):
        self.stdout.write(f"Usunięte zgłoszenia: {Inquiry.purge()}")
