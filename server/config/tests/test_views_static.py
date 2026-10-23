"""Szkielety HTML zbudowanego frontu — patrz `config/views_static.py`."""
import tempfile
from pathlib import Path

from django.test import SimpleTestCase, override_settings


def _public(test, html):
    """Katalog `public/` jak na hostingu, z samym `index.html`."""
    tmp = tempfile.TemporaryDirectory()
    test.addCleanup(tmp.cleanup)
    public = Path(tmp.name)
    (public / "index.html").write_text(html, encoding="utf-8")
    patcher = override_settings(PUBLIC_DIR=public)
    patcher.enable()
    test.addCleanup(patcher.disable)


@override_settings(STUDIO_URL="")
class BezZbudowanegoFrontuTests(SimpleTestCase):
    """Lokalnie i w CI katalogu `public/` nie ma — ma wyjść 404, nie 500."""

    def test_korzen_oddaje_404(self):
        self.assertEqual(self.client.get("/").status_code, 404)


@override_settings(STUDIO_URL="")
class StudioTests(SimpleTestCase):
    """`app.made4.pl`: studio zajmuje całą domenę."""

    def setUp(self):
        _public(self, "<!doctype html>studio")

    def test_korzen_i_glebokie_sciezki_to_studio(self):
        # Odpowiednik `try_files $uri /index.html` z web/nginx.conf.
        for url in ("/", "/cokolwiek/glebokiego"):
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertEqual(response.content, b"<!doctype html>studio")
                self.assertEqual(response["Content-Type"], "text/html; charset=utf-8")

    def test_brakujacy_zasob_to_404_a_nie_html(self):
        # Gdyby build poszedł ze złym `base`, przeglądarka dostałaby stronę HTML
        # w odpowiedzi na `.js` i wywaliła się na "Unexpected token '<'".
        for url in ("/assets/index-abc123.js", "/models/xbot.glb", "/sky/podhale/teren.glb",
                    "/static/admin/css/brak.css", "/favicon.ico", "/robots.txt"):
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, 404)

    def test_sciezki_django_bez_ukosnika_nadal_przekierowuja(self):
        # APPEND_SLASH działa tylko dla adresów, których nic nie łapie.
        for url, cel in (("/admin", "/admin/"), ("/login", "/login/")):
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertEqual(response.status_code, 301)
                self.assertEqual(response["Location"], cel)

    def test_api_nie_jest_przykryte_przez_fallback(self):
        self.assertEqual(self.client.get("/api/me/").status_code, 200)


@override_settings(STUDIO_URL="https://app.made4.pl/")
class StronaTests(SimpleTestCase):
    """`made4.pl`: strona w korzeniu, stare zakładki studia przekierowane."""

    def setUp(self):
        _public(self, "<!doctype html>strona")

    def test_korzen_oddaje_strone(self):
        self.assertEqual(self.client.get("/").content, b"<!doctype html>strona")

    def test_lab_przekierowuje_do_studia(self):
        for url, cel in (("/lab/", "https://app.made4.pl/"),
                         ("/lab", "https://app.made4.pl/"),
                         ("/lab/cokolwiek/glebokiego", "https://app.made4.pl/cokolwiek/glebokiego"),
                         ("/lab/?x=1", "https://app.made4.pl/?x=1")):
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertEqual(response.status_code, 302)
                self.assertEqual(response["Location"], cel)

    def test_nieznana_sciezka_to_404(self):
        for url in ("/laboratorium", "/cokolwiek"):
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, 404)
