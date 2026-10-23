"""Okładka rekordu — `POST /api/<typ>/<slug>/cover/` (plan strony, Task 4)."""
import tempfile
from pathlib import Path

from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings

from library.models import Clip
from library.tests.test_validate import CLIP_DATA

WEBP = b"RIFF\x24\x00\x00\x00WEBPVP8 " + b"\x00" * 32
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 32
URL = "/api/clips/carving/cover/"


def image(content=WEBP, name="okladka.webp"):
    return SimpleUploadedFile(name, content, content_type="image/webp")


class CoverApiTests(TestCase):
    def setUp(self):
        media = tempfile.TemporaryDirectory()
        self.addCleanup(media.cleanup)
        self.media = Path(media.name)
        patcher = override_settings(MEDIA_ROOT=self.media, MEDIA_URL="/media/")
        patcher.enable()
        self.addCleanup(patcher.disable)
        self.author = User.objects.create_user("autor", password="x")
        self.clip = Clip.objects.create(
            slug="carving", label="Carving", data=CLIP_DATA, author=self.author
        )

    def upload(self, file):
        return self.client.post(URL, {"image": file})

    def test_autor_wgrywa_webp(self):
        self.client.force_login(self.author)
        response = self.upload(image())
        self.assertEqual(response.status_code, 200)
        cover = response.json()["cover"]
        self.assertTrue(cover.startswith("/media/covers/carving"), cover)
        self.assertTrue(cover.endswith(".webp"), cover)
        self.clip.refresh_from_db()
        self.assertTrue((self.media / self.clip.cover.name).is_file())

    def test_jpeg_tez_przechodzi(self):
        self.client.force_login(self.author)
        response = self.upload(image(JPEG, "kadr.jpg"))
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["cover"].endswith(".jpg"))

    def test_obcy_dostaje_403(self):
        self.client.force_login(User.objects.create_user("obcy", password="x"))
        self.assertEqual(self.upload(image()).status_code, 403)
        self.clip.refresh_from_db()
        self.assertFalse(self.clip.cover)

    def test_anonim_403(self):
        self.assertEqual(self.upload(image()).status_code, 403)

    def test_nie_obraz_400(self):
        self.client.force_login(self.author)
        self.assertEqual(self.upload(image(b"hello", "x.webp")).status_code, 400)
        self.assertEqual(self.client.post(URL, {}).status_code, 400)

    def test_za_duzy_400(self):
        self.client.force_login(self.author)
        big = WEBP + b"\x00" * (2 * 1024 * 1024 + 1 - len(WEBP))
        self.assertEqual(self.upload(image(big)).status_code, 400)

    def test_nowa_okladka_kasuje_stara(self):
        self.client.force_login(self.author)
        self.upload(image())
        self.clip.refresh_from_db()
        old = self.media / self.clip.cover.name
        self.upload(image())
        self.clip.refresh_from_db()
        self.assertFalse(old.exists())
        self.assertTrue((self.media / self.clip.cover.name).is_file())

    def test_lista_ma_pole_cover_null(self):
        self.client.force_login(self.author)
        self.assertIsNone(self.client.get("/api/clips/").json()[0]["cover"])

    def test_usuniecie_rekordu_kasuje_okladke(self):
        self.client.force_login(self.author)
        self.upload(image())
        self.clip.refresh_from_db()
        path = self.media / self.clip.cover.name
        self.assertEqual(self.client.delete(URL.replace("cover/", "")).status_code, 204)
        self.assertFalse(path.exists())
