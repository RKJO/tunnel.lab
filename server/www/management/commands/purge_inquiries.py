from django.core.management.base import BaseCommand

from www.models import Inquiry, Voucher


class Command(BaseCommand):
    help = (
        "Usuwa zgłoszenia starsze niż 12 miesięcy (polityka prywatności, plan strony D13) "
        "i nieopłacone zamówienia voucherów starsze niż 60 dni."
    )

    def handle(self, *args, **options):
        self.stdout.write(f"Usunięte zgłoszenia: {Inquiry.purge()}")
        self.stdout.write(f"Usunięte nieopłacone zamówienia voucherów: {Voucher.purge_unpaid()}")
