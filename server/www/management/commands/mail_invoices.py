from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from www.faktury import mail_invoices


class Command(BaseCommand):
    help = "Mail z listą faktur do wystawienia; cron: docs/deploy-mydevil.md."

    def handle(self, *args, **options):
        if not settings.EMAIL_HOST:
            raise CommandError("Poczta nie jest ustawiona (EMAIL_HOST), mail nie wyszedł.")
        n = mail_invoices()
        self.stdout.write(f"Faktury do wystawienia: {n}, mail do {settings.VOUCHER_ORDERS_EMAIL}")
