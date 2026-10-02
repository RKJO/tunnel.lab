"""Pula (spec 2026-10-02, D2, D3, D16): słownik jak Discipline — seed, odczyt, schemat."""
from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from django.test import SimpleTestCase, TestCase

from library.models import Pool

OK = {"snake": ["S-1"], "vertical": ["V-1"], "mixer": ["M-1"]}


class PoolApiTest(TestCase):
    def test_seeded_pools_in_order_for_anyone(self):
        res = self.client.get("/api/pools/")
        self.assertEqual(res.status_code, 200)
        pools = res.json()
        self.assertEqual([p["slug"] for p in pools], ["d2w-d4w", "d2w-d4w-intermediate"])
        self.assertEqual(pools[0]["name"], "D2W & D4W")
        self.assertEqual(pools[0]["counts"], [2, 4])
        self.assertEqual(len(pools[0]["groups"]["snake"]), 6)
        self.assertEqual(len(pools[0]["groups"]["vertical"]), 8)
        self.assertEqual(len(pools[0]["groups"]["mixer"]), 9)
        self.assertEqual(
            pools[1]["groups"],
            {
                "snake": ["S-1", "S-3", "S-5"],
                "vertical": ["V-1", "V-3", "V-5", "V-7"],
                "mixer": ["M-1", "M-2", "M-6", "M-9"],
            },
        )

    def test_pools_are_read_only(self):
        User.objects.create_user("alice", "a@example.com", "haslo")
        self.client.login(username="alice", password="haslo")
        res = self.client.post(
            "/api/pools/", {"slug": "x", "name": "X"}, content_type="application/json"
        )
        self.assertEqual(res.status_code, 405)


class PoolCleanTest(SimpleTestCase):
    def pool(self, counts=(2,), **groups):
        return Pool(slug="p", name="P", counts=list(counts), groups={**OK, **groups})

    def test_valid_pool_passes(self):
        self.pool().clean()

    def test_solo_pool_is_not_blocked(self):
        # D1: Solo poza etapem B, ale model go nie blokuje.
        self.pool(counts=(1,), snake=["S-7", "S-8"]).clean()

    def test_unknown_code_is_rejected(self):
        with self.assertRaises(ValidationError):
            self.pool(vertical=["V-9"]).clean()

    def test_code_from_another_group_is_rejected(self):
        with self.assertRaises(ValidationError):
            self.pool(snake=["V-1"]).clean()

    def test_empty_or_missing_group_is_rejected(self):
        with self.assertRaises(ValidationError):
            self.pool(mixer=[]).clean()
        with self.assertRaises(ValidationError):
            Pool(slug="p", name="P", counts=[2], groups={"snake": ["S-1"]}).clean()

    def test_bad_counts_are_rejected(self):
        for counts in ([3], [], [2, 2]):
            with self.subTest(counts=counts), self.assertRaises(ValidationError):
                Pool(slug="p", name="P", counts=counts, groups=OK).clean()
