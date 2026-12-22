"""Jedno przypomnienie przed końcem ważności: komu, kiedy i raz na voucher (`mail_reminders`)."""
import smtplib
from datetime import timedelta
from io import StringIO
from unittest import mock

from django.core import mail
from django.core.cache import cache
from django.core.management import CommandError, call_command
from django.test import TestCase, override_settings
from django.utils import timezone

from www.models import Voucher, VoucherShop

from .test_voucher import SITE


@SITE
@override_settings(EMAIL_HOST="smtp.example.com", SITE_URL="https://made4.pl")
class ReminderTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.today = timezone.localdate()

    def make(self, days=30, **extra):
        return Voucher.objects.create(**{
            "minutes": 10, "buyer_email": "kupuje@example.com", "price": 676,
            "valid_until": self.today + timedelta(days=days),
            "sold": self.today - timedelta(days=300), **extra})

    def run_command(self):
        out = StringIO()
        call_command("mail_reminders", stdout=out)
        return out.getvalue()

    def test_dwa_uruchomienia_jeden_mail(self):
        voucher = self.make()
        self.run_command()
        self.run_command()
        [message] = mail.outbox
        self.assertEqual(message.to, ["kupuje@example.com"])
        self.assertIn(f"https://made4.pl/v/{voucher.code}\n", message.body)
        self.assertIn(f"{voucher.valid_until:%d.%m.%Y}", message.subject + message.body)
        # Dostaje go też osoba obdarowana: bez ceny, linku kupującego i pustych znaczników.
        for wrong in ("676", "zamowienie", "{", "kupuje@"):
            self.assertNotIn(wrong, message.body)

    def test_tylko_aktywne_nieumowione_i_w_terminie(self):
        for extra in ({"days": 31}, {"days": -1}, {"status": "booked"}, {"status": "used"},
                      {"status": "cancelled"}, {"status": "unpaid"}, {"buyer_email": ""},
                      {"sold": self.today}):
            self.make(**extra)
        self.assertIn("wysłane 0", self.run_command())
        self.make(days=0)  # ostatni dzień po przerwie w cronie
        self.assertIn("wysłane 1", self.run_command())

    def test_tresc_z_panelu(self):
        VoucherShop.objects.create(reminder_mail="Kod {kod}, {minuty}")
        voucher = self.make()
        self.run_command()
        self.assertEqual(mail.outbox[0].body, f"Kod {voucher}, 10 minut")

    def test_nieudany_mail_idzie_nastepnym_razem_i_nie_zatrzymuje_reszty(self):
        self.make()
        self.make()
        send = "django.core.mail.EmailMessage.send"
        with mock.patch(send, side_effect=[smtplib.SMTPException, 1]), self.assertLogs("www"):
            self.assertIn("wysłane 1, nieudane 1", self.run_command())
        self.assertIn("wysłane 1", self.run_command())

    def test_bez_poczty_nic_nie_oznacza(self):
        voucher = self.make()
        with override_settings(EMAIL_HOST=""), self.assertRaises(CommandError):
            self.run_command()
        voucher.refresh_from_db()
        self.assertIsNone(voucher.reminded)

    def test_adres_obdarowanego_ze_strony_ma_pierwszenstwo(self):
        voucher = self.make(days=60)
        url = f"/v/{voucher.code}"
        self.assertContains(self.client.get(url), "Przypomnij mi")
        self.assertContains(self.client.post(url, {"email": "zly"}), "errorlist")
        self.assertContains(self.client.post(url, {"email": "ola@example.com"}), "Zapisane.")
        self.assertNotContains(self.client.get(url), "ola@example.com")
        Voucher.objects.update(valid_until=self.today + timedelta(days=20))
        self.run_command()
        self.assertEqual(mail.outbox[0].to, ["ola@example.com"])
        voucher.refresh_from_db()
        self.assertEqual(voucher.recipient_email, "")

    def test_odrzucony_adres_obdarowanego_potem_do_kupujacego(self):
        self.make(recipient_email="ola@gmial.example")
        refused = smtplib.SMTPRecipientsRefused({})
        with mock.patch("django.core.mail.EmailMessage.send", side_effect=refused), \
                self.assertLogs("www"):
            self.run_command()
        self.run_command()
        self.assertEqual(mail.outbox[0].to, ["kupuje@example.com"])

    def test_po_locie_adres_obdarowanego_znika(self):
        voucher = self.make(recipient_email="ola@example.com", status="booked")
        self.assertEqual(voucher.recipient_email, "ola@example.com")
        voucher.status = "used"
        voucher.save()
        self.assertEqual(voucher.recipient_email, "")

    def test_adres_tylko_gdy_przypomnienie_jest_jeszcze_przed_nim(self):
        for extra in ({"days": 30}, {"days": 60, "status": "booked"},
                      {"days": 60, "status": "unpaid"}, {"days": 60, "reminded": timezone.now()}):
            voucher = self.make(**extra)
            res = self.client.post(f"/v/{voucher.code}", {"email": "ola@example.com"})
            self.assertNotContains(res, "Przypomnij mi", status_code=res.status_code)
            voucher.refresh_from_db()
            self.assertEqual(voucher.recipient_email, "")
