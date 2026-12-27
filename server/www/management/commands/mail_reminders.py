import logging
import smtplib
from datetime import timedelta

from django.conf import settings
from django.core.mail import EmailMessage
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from www.models import Voucher, VoucherShop
from www.sklep import fill

log = logging.getLogger(__name__)


class Command(BaseCommand):
    help = "Przypomnienie 30 dni przed końcem ważności vouchera; cron: docs/deploy-mydevil.md."

    def handle(self, *args, **options):
        if not settings.EMAIL_HOST:
            raise CommandError("Poczta nie jest ustawiona (EMAIL_HOST), maile nie wyszły.")
        today, text, sent, failed = timezone.localdate(), VoucherShop.load().reminder_mail, 0, 0
        waiting = Voucher.objects.filter(status=Voucher.Status.ACTIVE, reminded=None)
        for v in waiting.filter(
            # Zakres, nie jeden dzień: po przerwie w cronie nikt nie wypada.
            valid_until__range=(today, today + timedelta(days=Voucher.REMIND_DAYS)),
            sold__lte=today - timedelta(days=7),  # krótka ważność: nie zaraz po zakupie
        ).exclude(recipient_email="", buyer_email=""):
            # Najpierw znak w bazie, potem mail: dwa przebiegi naraz nie wyślą go dwa razy.
            if not waiting.filter(pk=v.pk).update(reminded=timezone.now()):
                continue
            body = fill(text, {"link": f"{settings.SITE_URL}/v/{v.code}", "kod": str(v),
                               "data": f"{v.valid_until:%d.%m.%Y}", "minuty": v.time_text})
            try:
                EmailMessage(f"Voucher Made4 jest ważny do {v.valid_until:%d.%m.%Y}", body,
                             to=[v.recipient_email or v.buyer_email]).send()
                sent += 1
                # Adres obdarowanej osoby był tylko do tego maila.
                Voucher.objects.filter(pk=v.pk).update(recipient_email="")
            except (OSError, smtplib.SMTPException, ValueError) as error:
                log.exception("Voucher %s: reminder failed", v.pk)
                again = {"reminded": None}  # jutro jeszcze raz
                if isinstance(error, smtplib.SMTPRecipientsRefused):
                    again["recipient_email"] = ""  # zły adres obdarowanej osoby: do kupującego
                Voucher.objects.filter(pk=v.pk).update(**again)
                failed += 1
        self.stdout.write(f"Przypomnienia o voucherach: wysłane {sent}, nieudane {failed}")
