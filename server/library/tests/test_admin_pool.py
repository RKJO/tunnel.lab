"""Pula w adminie (spec 2026-10-02, D16): JSON walidowany schematem, błąd zostaje w formularzu."""
from django.contrib.auth.models import User
from django.test import TestCase

from library.models import Pool

GROUPS = '{"snake": ["S-1"], "vertical": ["V-1"], "mixer": ["M-1"]}'


class PoolAdminTest(TestCase):
    def setUp(self):
        boss = User.objects.create_superuser("boss", "boss@example.com", "haslo")
        self.client.force_login(boss)

    def add(self, groups):
        return self.client.post(
            "/admin/library/pool/add/",
            {"slug": "klub", "name": "Klub", "order": 3, "counts": "[2]", "groups": groups},
        )

    def test_valid_pool_is_saved(self):
        self.assertEqual(self.add(GROUPS).status_code, 302)
        self.assertEqual(Pool.objects.get(slug="klub").groups["snake"], ["S-1"])

    def test_unknown_code_stays_in_the_form(self):
        res = self.add(GROUPS.replace("S-1", "S-9"))
        self.assertEqual(res.status_code, 200)  # formularz z błędem, bez przekierowania
        self.assertTrue(res.context["adminform"].form.errors)
        self.assertFalse(Pool.objects.filter(slug="klub").exists())
