"""Strona obdarowanej osoby (`/v/KOD`): powitanie, umówiony lot, kalendarz i limit zgadywania."""
import re
from datetime import date, time, timedelta

from django.contrib.auth.models import User
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.test import TestCase
from django.utils import timezone

from www.models import Voucher
from www.views import MISS_LIMIT

from .test_voucher import SITE

BUYER = {"buyer_name": "Zenon Kupiec", "buyer_email": "zenon@example.com", "price": "676.50",
         "invoice": True, "invoice_name": "Kupiec sp. z o.o.", "invoice_address": "ul. Tajna 7",
         "invoice_nip": "5342345041", "note": "notatka Rafała"}
FLIGHT = {"flight_date": date(2027, 7, 17), "flight_time": time(12, 30), "flight_place": "katowice"}


def make(**extra):
    return Voucher.objects.create(**{
        "code": "TEST2345", "minutes": 10, "design": "kadr", "occasion": "birthday",
        "recipient": "Ola", "wishes": "Sto lat!", **BUYER, **extra})


class RecipientPage(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)  # limit pomyłek nie przechodzi na inne testy


@SITE
class PageTests(RecipientPage):
    def page(self, **extra):
        Voucher.objects.all().delete()
        make(**extra)
        return self.client.get("/v/TEST2345")

    def test_wita_po_imieniu_i_nie_zdradza_kupujacego(self):
        for extra in ({}, {"status": "booked", **FLIGHT}, {"design": "f"}, {"design": "choinka"}):
            res = self.page(**extra)
            self.assertContains(res, "<h1>Ola, ")
            self.assertContains(res, '<p class="zyczenia">Sto lat!</p>')
            for secret in ("Zenon", "zenon", "Kupiec", "Tajna", "5342345041", "676", "notatka",
                           "zamowienie/", "umami"):
                self.assertNotContains(res, secret)
            self.assertEqual(res["Referrer-Policy"], "no-referrer")
            self.assertContains(res, 'content="noindex"')

    def test_bez_imienia_i_na_okaziciela(self):
        self.assertContains(self.page(recipient="", design="b"), "<h1>Ten lot jest Twój</h1>")
        res = self.page(bearer=True, status="booked")
        self.assertContains(res, "<h1>Do zobaczenia w tunelu</h1>")
        self.assertNotContains(res, "Ola")
        self.assertContains(self.page(occasion="pair", minutes=20), "Ola, ten lot jest Wasz")

    def test_imie_i_zyczenia_to_tekst(self):
        res = self.page(recipient="<b>Ola</b>", wishes="<script>x</script>")
        self.assertNotContains(res, "<b>Ola")
        self.assertNotContains(res, "<script>x")

    def test_prosba_nie_rezerwacja(self):
        res = self.page()
        self.assertContains(res, "To prośba o termin, nie rezerwacja.")
        for place in Voucher.Place.labels:
            self.assertContains(res, f'value="{place}"')
        self.assertNotContains(self.page(status="booked"), "data-termin")

    def test_nieaktywny_wyglada_jak_nieznany(self):
        unpaid = self.page(status="unpaid")
        Voucher.objects.all().delete()
        unknown = self.client.get("/v/TEST2345")
        self.assertEqual((unpaid.status_code, unpaid.content),
                         (unknown.status_code, unknown.content))

    def test_zakonczone_bez_imienia_i_zyczen(self):
        past = timezone.localdate() - timedelta(days=1)
        for extra in ({"status": "used"}, {"status": "cancelled"}, {"valid_until": past}):
            res = self.page(**extra)
            self.assertNotContains(res, "Ola")
            self.assertNotContains(res, "Sto lat")

    def test_umowiony_z_terminem_i_bez(self):
        res = self.page(status="booked", **FLIGHT)
        self.assertContains(res, "Sobota, 17 lipca 2027, 12:30")
        self.assertContains(res, "o <b>12:00</b>")
        self.assertContains(res, "/v/TEST2345/lot.ics")
        res = self.page(status="booked")
        self.assertContains(res, "już umówiony")
        self.assertNotContains(res, "lot.ics")

    def test_kalendarz(self):
        make(status="booked", **FLIGHT)
        res = self.client.get("/v/TEST2345/lot.ics")
        self.assertEqual(res["Content-Type"], "text/calendar; charset=utf-8")
        self.assertTrue(all(len(line) <= 75 for line in res.content.split(b"\r\n")))
        text = re.sub("\r\n ", "", res.content.decode())
        # Lato: Warszawa to UTC+2, spotkanie pół godziny przed lotem.
        self.assertIn("\r\nDTSTART:20270717T100000Z\r\nDTEND:20270717T113000Z\r\n", text)
        self.assertIn(
            "LOCATION:FlySpot Katowice\\, ul. Chorzowska 100\\, 40-101 Katowice\r\n", text)
        # Zima: UTC+1.
        Voucher.objects.update(flight_date=date(2027, 1, 17))
        self.assertContains(self.client.get("/v/TEST2345/lot.ics"), "DTSTART:20270117T110000Z")
        # Odwołany lot: pliku nie ma, a stara data nie wraca przy następnym umówieniu.
        for status in ("active", "booked"):
            voucher = Voucher.objects.get()
            voucher.status = status
            voucher.save()
            self.assertEqual(self.client.get("/v/TEST2345/lot.ics").status_code, 404)
        self.assertIsNone(voucher.flight_date)

    def test_zgadywanie_kodow_ma_limit(self):
        make()
        for i in range(MISS_LIMIT):
            self.assertEqual(self.client.get(f"/v/ZZZZ{i:04}").status_code, 404)
        self.assertContains(self.client.get("/v/TEST2345"), "Za dużo prób", status_code=429)
        for page in ("druk/", "lot.ics"):
            self.assertEqual(self.client.get(f"/v/TEST2345/{page}").status_code, 429)
        self.assertEqual(self.client.get("/v/TEST2345", REMOTE_ADDR="10.0.0.9").status_code, 200)

    def test_dobry_kod_nie_zuzywa_limitu(self):
        make()
        for _ in range(MISS_LIMIT + 1):
            self.assertEqual(self.client.get("/v/TEST2345").status_code, 200)


class FlightAdminTests(RecipientPage):
    """Termin lotu na ekranie „Sprawdź voucher”."""

    URL = "/admin/www/voucher/check/"

    def setUp(self):
        super().setUp()
        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))
        self.day = timezone.localdate() + timedelta(days=30)
        self.flight = {"flight_date": f"{self.day}", "flight_time": "12:30",
                       "flight_place": "warszawa"}

    def post(self, **data):
        res = self.client.post(self.URL, {"code": "TEST-2345", **data})
        self.v = Voucher.objects.get()
        return res

    def test_umowienie_z_terminem_poprawka_i_lot(self):
        make(invoice_address="")  # brak w danych do faktury nie blokuje umówienia
        self.assertContains(self.client.get(self.URL + "?code=TEST2345"), 'type="date"')
        self.post(status="booked", **self.flight)
        self.assertEqual((self.v.status, self.v.flight_date, self.v.flight_time),
                         ("booked", self.day, time(12, 30)))
        self.post(status="booked", **{**self.flight, "flight_time": "14:00"})
        self.assertEqual((self.v.status, self.v.flight_time), ("booked", time(14)))
        self.post(status="used")
        self.assertEqual((self.v.status, self.v.flight_time), ("used", time(14)))
        self.post(status="booked", **self.flight)  # po locie nic się już nie zmienia
        self.assertEqual(self.v.flight_time, time(14))

    def test_termin_jest_nieobowiazkowy(self):
        make()
        self.post(status="booked", flight_date="", flight_time="", flight_place="")
        self.assertEqual((self.v.status, self.v.flight_date), ("booked", None))

    def test_niepelny_albo_miniony_termin_nie_umawia(self):
        make()
        for wrong in ({"flight_time": ""}, {"flight_place": ""}, {"flight_date": "2020-01-01"}):
            res = self.post(status="booked", **{**self.flight, **wrong})
            self.assertContains(res, "errorlist")
            self.assertEqual((self.v.status, self.v.flight_date), ("active", None))
        self.v.flight_place = "katowice"
        self.assertRaises(ValidationError, self.v.clean)
