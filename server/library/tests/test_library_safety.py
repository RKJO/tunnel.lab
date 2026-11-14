"""Biblioteka przed treścią: konto ze szkicami, slug w adminie, `meta`, kompresja."""
import gzip

from django.contrib.auth.models import User
from django.db.models import ProtectedError
from django.test import TestCase

from library.models import Clip, Formation, Sequence
from library.tests.test_validate import CLIP_DATA, FORMATION_DATA

META = {"source": {"video": "lot.mp4", "t": [1.5, 4.0]}}


class AuthorProtectTests(TestCase):
    def setUp(self):
        self.boss = User.objects.create_superuser("boss", "boss@example.com", "x")
        self.drafts = User.objects.create_user("szkice", password="x")
        Clip.objects.create(slug="carving", label="Carving", data=CLIP_DATA, author=self.drafts)

    def test_konto_z_rekordami_nie_znika(self):
        with self.assertRaises(ProtectedError):
            self.drafts.delete()
        self.assertTrue(Clip.objects.filter(slug="carving").exists())

    def test_admin_mowi_co_blokuje_i_nic_nie_usuwa(self):
        self.client.force_login(self.boss)
        url = f"/admin/auth/user/{self.drafts.pk}/delete/"
        res = self.client.post(url, {"post": "yes"})
        self.assertContains(res, "carving")
        self.assertTrue(User.objects.filter(pk=self.drafts.pk).exists())

    def test_konto_bez_rekordow_da_sie_usunac(self):
        empty = User.objects.create_user("pusty", password="x")
        empty.delete()
        self.assertFalse(User.objects.filter(username="pusty").exists())


class SlugReadOnlyInAdminTests(TestCase):
    def setUp(self):
        self.boss = User.objects.create_superuser("boss", "boss@example.com", "x")
        self.client.force_login(self.boss)
        self.clip = Clip.objects.create(
            slug="carving", label="Carving", data=CLIP_DATA, author=self.boss
        )

    def test_zmiana_sluga_w_formularzu_nie_przechodzi(self):
        res = self.client.get(f"/admin/library/clip/{self.clip.pk}/change/")
        self.assertNotContains(res, 'name="slug"')

    def test_dodawanie_dalej_pyta_o_slug(self):
        for model in ("pose", "clip", "formation", "sequence"):
            with self.subTest(model=model):
                self.assertContains(self.client.get(f"/admin/library/{model}/add/"), 'name="slug"')


class MetaTests(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", password="x")
        self.client.force_login(self.alice)
        Clip.objects.create(slug="carving", label="Carving", data=CLIP_DATA, author=self.alice)

    def post(self, path, data):
        return self.client.post(
            path, {"label": "Duo", "data": data}, content_type="application/json"
        )

    def test_figura_i_sekwencja_przyjmuja_meta(self):
        res = self.post("/api/formations/", {**FORMATION_DATA, "meta": META})
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(Formation.objects.get().data["meta"], META)
        steps = [{"figure": "duo"}]
        res = self.post("/api/sequences/", {"count": 2, "steps": steps, "meta": META})
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(Sequence.objects.get().data["meta"], META)

    def test_meta_musi_byc_obiektem(self):
        res = self.post("/api/formations/", {**FORMATION_DATA, "meta": "film"})
        self.assertEqual(res.status_code, 400)


    def test_za_duze_meta_odrzucone(self):
        big = {"source": "x" * 20_000}
        res = self.post("/api/formations/", {**FORMATION_DATA, "meta": big})
        self.assertEqual(res.status_code, 400)
        steps = [{"figure": "duo"}]
        res = self.post("/api/sequences/", {"count": 2, "steps": steps, "meta": big})
        self.assertEqual(res.status_code, 400)


class GzipTests(TestCase):
    def test_api_odpowiada_gzipem(self):
        user = User.objects.create_user("alice", password="x")
        for n in range(30):
            Clip.objects.create(
                slug=f"tor-{n}", label=f"Tor {n}", data=CLIP_DATA, author=user, published=True
            )
        res = self.client.get("/api/clips/", headers={"accept-encoding": "gzip"})
        self.assertEqual(res["Content-Encoding"], "gzip")
        self.assertIn(b"tor-29", gzip.decompress(res.content))


class SuperuserTrashTests(TestCase):
    """Kosz w studiu u superusera przy cudzych rekordach: rola z `/api/me/` i DELETE w API."""

    def setUp(self):
        self.drafts = User.objects.create_user("szkice", password="x")
        Clip.objects.create(slug="carving", label="Carving", data=CLIP_DATA, author=self.drafts)
        Formation.objects.create(slug="duo", label="Duo", data=FORMATION_DATA, author=self.drafts)
        Sequence.objects.create(
            slug="speed", label="Speed", author=self.drafts,
            data={"id": "speed", "count": 2, "steps": [{"figure": "duo"}]},
        )

    def test_superuser_usuwa_cudze_szkice(self):
        self.client.force_login(User.objects.create_superuser("boss", "boss@example.com", "x"))
        self.assertEqual(self.client.get("/api/me/").json()["role"], "admin")
        for path in ("sequences/speed", "formations/duo", "clips/carving"):
            with self.subTest(path=path):
                self.assertEqual(self.client.delete(f"/api/{path}/").status_code, 204)

    def test_instruktor_nie_usuwa_cudzych(self):
        self.client.force_login(User.objects.create_user("alice", password="x"))
        self.assertEqual(self.client.get("/api/me/").json()["role"], "instructor")
        self.assertEqual(self.client.delete("/api/sequences/speed/").status_code, 403)
