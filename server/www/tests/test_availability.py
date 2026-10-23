"""Wolne terminy FlySpot — `www/flyspot.py` i `/api/availability/*` (plan strony, Task 3)."""
import io
from datetime import date
from unittest import mock

from django.conf import settings
from django.core.cache import cache
from django.test import SimpleTestCase, override_settings

DAYS = "/api/availability/days/"
SLOTS = "/api/availability/slots/"


def slot(start, end, available=True, minutes=30, event="None"):
    return {
        "isAvailable": available, "date": "2026-10-24", "from": start, "to": end,
        "originalPrice": 299, "actualPrice": 299, "availableMinutes": minutes,
        "availableEntries": None, "isNightHours": False, "restrictedDivingKind": None,
        "eventKind": event, "productPromotionIds": [],
    }


@override_settings(CACHES={"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}})
class AvailabilityTests(SimpleTestCase):
    def setUp(self):
        cache.clear()
        patcher = mock.patch("www.flyspot._post")
        self.post = patcher.start()
        self.addCleanup(patcher.stop)
        # „Dziś” w Warszawie stałe: okno terminów liczy serwer (D9, 14 dni).
        today = mock.patch("www.api._today", return_value=date(2026, 10, 23))
        today.start()
        self.addCleanup(today.stop)

    def test_dni_upraszcza_status(self):
        self.post.return_value = {"minutesAmount": 2.0, "days": [
            {"date": "2026-10-23", "status": "Available", "actualPrice": 299},
            {"date": "2026-10-22", "status": "Unavailable", "actualPrice": 299},
        ]}
        response = self.client.get(DAYS)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [
            {"date": "2026-10-23", "available": True},
            {"date": "2026-10-22", "available": False},
        ])
        path, payload = self.post.call_args.args
        self.assertEqual(path, "/calendars/days")
        self.assertEqual((payload["startDate"], payload["endDate"]), ("2026-10-23", "2026-11-05"))

    def test_sloty_tylko_wolne_i_ostatnie_miejsca(self):
        self.post.return_value = [
            slot("08:00:00", "08:30:00"),
            slot("08:30:00", "09:00:00", minutes=4, event="Halloween"),
            slot("09:00:00", "09:30:00", available=False),
        ]
        response = self.client.get(SLOTS, {"date": "2026-10-24"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [
            {"from": "08:00", "to": "08:30", "freeMinutes": 30, "almostFull": False, "event": None},
            {"from": "08:30", "to": "09:00", "freeMinutes": 4, "almostFull": True,
             "event": "Halloween"},
        ])

    def test_bez_cen_w_odpowiedzi(self):
        self.post.return_value = [slot("08:00:00", "08:30:00")]
        self.assertNotIn("Price", self.client.get(SLOTS, {"date": "2026-10-24"}).content.decode())

    def test_wyjatek_sieci_daje_503(self):
        self.post.side_effect = OSError("timeout")
        with self.assertLogs("www.flyspot", "WARNING"):
            response = self.client.get(SLOTS, {"date": "2026-10-24"})
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"detail": "FlySpot niedostępny"})

    def test_zly_ksztalt_daje_503(self):
        for bad in ({"x": 1}, [{"isAvailable": True}], None):
            with self.subTest(bad=bad):
                cache.clear()
                self.post.return_value = bad
                with self.assertLogs("www.flyspot", "WARNING"):
                    response = self.client.get(SLOTS, {"date": "2026-10-24"})
                self.assertEqual(response.status_code, 503)
        self.post.return_value = {"x": 1}
        with self.assertLogs("www.flyspot", "WARNING"):
            response = self.client.get(DAYS)
        self.assertEqual(response.status_code, 503)

    def test_cache_drugie_wolanie_bez_sieci(self):
        self.post.return_value = [slot("08:00:00", "08:30:00")]
        self.client.get(SLOTS, {"date": "2026-10-24"})
        self.client.get(SLOTS, {"date": "2026-10-24"})
        self.assertEqual(self.post.call_count, 1)

    def test_awaria_zapamietana_na_minute(self):
        self.post.side_effect = [OSError("timeout"), [slot("08:00:00", "08:30:00")]]
        with self.assertLogs("www.flyspot", "WARNING"):
            self.client.get(SLOTS, {"date": "2026-10-24"})
        # Drugie wejście w czasie awarii nie czeka na FlySpot.
        self.assertEqual(self.client.get(SLOTS, {"date": "2026-10-24"}).status_code, 503)
        self.assertEqual(self.post.call_count, 1)
        cache.delete(f"flyspot:{settings.FLYSPOT_OFFER_ID}:slots:2026-10-24:error")
        self.assertEqual(self.client.get(SLOTS, {"date": "2026-10-24"}).status_code, 200)

    def test_zle_parametry_400(self):
        # Poza oknem 14 dni: wczoraj i 15. dzień — dowolne daty omijałyby cache.
        for params in ({}, {"date": "jutro"}, {"date": "2026-10-22"}, {"date": "2026-11-06"}):
            with self.subTest(params=params):
                self.assertEqual(self.client.get(SLOTS, params).status_code, 400)
        self.post.assert_not_called()
        # Ostatni dzień okna przechodzi.
        self.post.return_value = []
        self.assertEqual(self.client.get(SLOTS, {"date": "2026-11-05"}).status_code, 200)

    @override_settings(
        FLYSPOT_OFFER_ID="o", FLYSPOT_OFFER_VARIANT_ID="v",
        FLYSPOT_PRODUCT_ID="p", FLYSPOT_LOCATION_ID="l",
    )
    def test_payload_ma_id_z_ustawien(self):
        from www import flyspot

        self.post.return_value = []
        flyspot.slots(date(2026, 10, 24))
        path, payload = self.post.call_args.args
        self.assertEqual(path, "/calendars/days/slots")
        self.assertEqual(payload, {
            "offerId": "o", "offerVariantId": "v", "locationId": "l", "date": "2026-10-24",
            "basketItemId": None, "offerVariantProducts": [{"id": "p", "quantity": 1}],
        })

    def test_bez_ciasteczek(self):
        self.post.return_value = []
        self.assertFalse(self.client.get(SLOTS, {"date": "2026-10-24"}).cookies)


class RequestTests(SimpleTestCase):
    """`_post` — jedyne miejsce z siecią; tu bez łatki na nim samym."""

    def test_naglowki_zapytania(self):
        from www import flyspot

        with mock.patch("www.flyspot.urlopen") as urlopen:
            urlopen.return_value.__enter__.return_value = io.BytesIO(b"[]")
            self.assertEqual(flyspot._post("/calendars/days/slots", {"date": "2026-10-24"}), [])
        request = urlopen.call_args.args[0]
        self.assertEqual(request.full_url, "https://be.flyspot.com/api/calendars/days/slots")
        self.assertEqual(request.get_method(), "POST")
        self.assertEqual(request.get_header("X-format"), "Flyspot")
        # Domyślny `Python-urllib` Cloudflare odrzuca (403, błąd 1010).
        self.assertEqual(request.get_header("User-agent"), flyspot.USER_AGENT)
        self.assertEqual(urlopen.call_args.kwargs["timeout"], 5)
