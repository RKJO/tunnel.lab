"""Zgłoszenia z formularza strony — `POST /api/inquiries/` (plan strony, Task 2)."""
from datetime import time, timedelta

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone

from www.models import Inquiry

URL = "/api/inquiries/"
FULL = {
    "name": "Jan",
    "phone": "+48 600 000 000",
    "level": "first",
    "offer": "aff",
    "slot_date": "2026-10-24",
    "slot_from": "17:30",
    "message": "  Hej  ",
    "utm_source": "ig",
    "referrer": "https://instagram.com/",
}


class InquiryApiTests(TestCase):
    def setUp(self):
        cache.clear()

    def post(self, body):
        return self.client.post(URL, body, content_type="application/json")

    def test_zapis_pelnego_zgloszenia(self):
        response = self.post(FULL)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json(), {"ok": True})
        inquiry = Inquiry.objects.get()
        self.assertEqual(inquiry.offer, "aff")
        self.assertEqual(inquiry.level, "first")
        self.assertEqual(inquiry.slot_from, time(17, 30))
        self.assertEqual(str(inquiry.slot_date), "2026-10-24")
        self.assertEqual(inquiry.message, "Hej")
        self.assertEqual(inquiry.source, {"utm_source": "ig", "referrer": "https://instagram.com/"})
        self.assertEqual(inquiry.status, "new")

    def test_brak_imienia_lub_telefonu_400(self):
        for missing in ("name", "phone"):
            with self.subTest(missing=missing):
                body = {k: v for k, v in FULL.items() if k != missing}
                self.assertEqual(self.post(body).status_code, 400)
                self.assertEqual(self.post({**body, missing: "   "}).status_code, 400)
        self.assertEqual(Inquiry.objects.count(), 0)

    def test_telefon_bez_cyfr_400(self):
        for phone in ("abc", "12345", "600 000 000; DROP"):
            with self.subTest(phone=phone):
                self.assertEqual(self.post({**FULL, "phone": phone}).status_code, 400)
        self.assertEqual(Inquiry.objects.count(), 0)

    def test_nieznana_oferta_i_poziom_400(self):
        self.assertEqual(self.post({**FULL, "offer": "tandem"}).status_code, 400)
        self.assertEqual(self.post({**FULL, "level": "pro"}).status_code, 400)
        self.assertEqual(Inquiry.objects.count(), 0)

    def test_minimalne_zgloszenie(self):
        response = self.post({"name": "Ola", "phone": "600000000", "preferred": "weekend rano"})
        self.assertEqual(response.status_code, 201)
        inquiry = Inquiry.objects.get()
        self.assertIsNone(inquiry.slot_date)
        self.assertEqual(inquiry.preferred, "weekend rano")
        self.assertEqual(inquiry.source, {})

    def test_honeypot_udaje_sukces_i_nie_zapisuje(self):
        response = self.post({**FULL, "website": "http://spam.example"})
        self.assertEqual(response.status_code, 201)
        self.assertEqual(Inquiry.objects.count(), 0)

    def test_szosty_w_godzine_429(self):
        for _ in range(5):
            self.assertEqual(self.post(FULL).status_code, 201)
        self.assertEqual(self.post(FULL).status_code, 429)
        self.assertEqual(Inquiry.objects.count(), 5)

    def test_bez_ciasteczek(self):
        self.assertFalse(self.post(FULL).cookies)

    def test_tylko_post(self):
        self.assertEqual(self.client.get(URL).status_code, 405)

    def test_stare_zgloszenia_znikaja(self):
        self.post(FULL)
        self.post(FULL)
        old, recent = Inquiry.objects.order_by("pk")
        now = timezone.now()
        Inquiry.objects.filter(pk=old.pk).update(created=now - timedelta(days=366))
        Inquiry.objects.filter(pk=recent.pk).update(created=now - timedelta(days=300))
        self.post(FULL)
        self.assertFalse(Inquiry.objects.filter(pk=old.pk).exists())
        self.assertTrue(Inquiry.objects.filter(pk=recent.pk).exists())
        self.assertEqual(Inquiry.objects.count(), 2)


class PurgeCommandTests(TestCase):
    def test_komenda_kasuje_tylko_starsze_niz_rok(self):
        from io import StringIO

        from django.core.management import call_command

        old = Inquiry.objects.create(name="A", phone="600000000")
        new = Inquiry.objects.create(name="B", phone="600000000")
        Inquiry.objects.filter(pk=old.pk).update(created=timezone.now() - timedelta(days=366))
        out = StringIO()
        call_command("purge_inquiries", stdout=out)
        self.assertEqual(list(Inquiry.objects.values_list("pk", flat=True)), [new.pk])
        self.assertIn("Usunięte zgłoszenia: 1", out.getvalue())
