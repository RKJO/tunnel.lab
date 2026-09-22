"""Szkielety HTML zbudowanego frontu — patrz `config/views_static.py`."""
import tempfile
from pathlib import Path

from django.test import SimpleTestCase, override_settings


class BezZbudowanegoFrontuTests(SimpleTestCase):
    """Lokalnie i w CI katalogu `public/` nie ma — ma wyjść 404, nie 500."""

    def test_lab_oddaje_404(self):
        self.assertEqual(self.client.get("/lab/").status_code, 404)

    def test_korzen_oddaje_404(self):
        self.assertEqual(self.client.get("/").status_code, 404)


class ZeZbudowanymFrontemTests(SimpleTestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        public = Path(self.tmp.name)
        (public / "lab").mkdir()
        (public / "lab" / "index.html").write_text("<!doctype html>studio", encoding="utf-8")
        (public / "index.html").write_text("<!doctype html>strona", encoding="utf-8")
        patcher = override_settings(PUBLIC_DIR=public)
        patcher.enable()
        self.addCleanup(patcher.disable)

    def test_lab_oddaje_szkielet_studia(self):
        response = self.client.get("/lab/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.content, b"<!doctype html>studio")
        self.assertEqual(response["Content-Type"], "text/html; charset=utf-8")

    def test_nieznana_sciezka_pod_lab_tez_dostaje_szkielet(self):
        # Odpowiednik `try_files $uri /index.html` z web/nginx.conf.
        response = self.client.get("/lab/cokolwiek/glebokiego")
        self.assertEqual(response.content, b"<!doctype html>studio")

    def test_korzen_oddaje_strone(self):
        self.assertEqual(self.client.get("/").content, b"<!doctype html>strona")

    def test_brakujacy_zasob_to_404_a_nie_html(self):
        # Gdyby build poszedł ze złym `base`, przeglądarka dostałaby stronę HTML
        # w odpowiedzi na `.js` i wywaliła się na "Unexpected token '<'".
        self.assertEqual(self.client.get("/lab/assets/index-abc123.js").status_code, 404)
        self.assertEqual(self.client.get("/lab/models/xbot.glb").status_code, 404)

    def test_api_nie_jest_przykryte_przez_fallback(self):
        self.assertEqual(self.client.get("/api/me/").status_code, 200)
