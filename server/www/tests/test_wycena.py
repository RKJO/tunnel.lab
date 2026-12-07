"""Wycena lotów (`/wycena/`): cennik w adminie i strona tylko dla admina."""

from django.contrib.auth.models import User
from django.test import TestCase

from www.models import QuoteSettings


class QuoteSettingsTests(TestCase):
    def test_load_daje_wartosci_startowe(self):
        d = QuoteSettings.load().as_dict()
        self.assertEqual(
            (d["coachHour"], d["time10"], d["coached10"], d["costMin"], d["vat"]),
            (800, 450, 550, 39, 23),
        )
        self.assertEqual((d["taxMode"], d["taxRate"]), ("ryczalt", 8.5))

    def test_jeden_wiersz(self):
        QuoteSettings.load()
        QuoteSettings(coaching_hour=900).save()
        self.assertEqual(QuoteSettings.objects.count(), 1)
        self.assertEqual(QuoteSettings.load().coaching_hour, 900)

    def test_admin_lista_otwiera_formularz(self):
        self.client.force_login(User.objects.create_superuser("a", password="x"))
        r = self.client.get("/admin/www/quotesettings/")
        self.assertRedirects(r, "/admin/www/quotesettings/1/change/")
