"""Ustawienia publicznego playera: jeden wiersz w adminie, odczyt dla każdego (właściciel 25.10)."""
from django.contrib.auth.models import User
from django.test import TestCase

from library.models import PlayerSettings


class PlayerSettingsTests(TestCase):
    def test_domyslnie_35_dla_niezalogowanego_i_bez_zapisu(self):
        self.assertEqual(self.client.get("/api/player-settings/").json(), {"wind": 35})
        self.assertEqual(PlayerSettings.objects.count(), 0)

    def test_personel_bez_uprawnien_nie_wchodzi(self):
        staff = User.objects.create_user("staff", password="x", is_staff=True)
        self.client.force_login(staff)
        self.assertEqual(self.client.get("/admin/library/playersettings/").status_code, 403)
        self.assertEqual(PlayerSettings.objects.count(), 0)

    def test_admin_zmienia_jeden_wiersz(self):
        boss = User.objects.create_superuser("boss", "boss@example.com", "x")
        self.client.force_login(boss)
        # Lista od razu prowadzi do formularza jedynego wiersza.
        res = self.client.get("/admin/library/playersettings/")
        self.assertRedirects(res, "/admin/library/playersettings/1/change/")
        self.client.post("/admin/library/playersettings/1/change/", {"wind": "50"})
        self.assertEqual(self.client.get("/api/player-settings/").json(), {"wind": 50})
        self.assertEqual(PlayerSettings.objects.count(), 1)

    def test_api_tylko_czyta(self):
        self.assertEqual(self.client.post("/api/player-settings/", {"wind": 0}).status_code, 405)
