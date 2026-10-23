"""Szkielety HTML zbudowanego frontu — patrz `config/views_static.py`."""
import tempfile
from pathlib import Path

from django.test import SimpleTestCase, override_settings


@override_settings(APP_BASE="/lab/", STUDIO_URL="")
class BezZbudowanegoFrontuTests(SimpleTestCase):
    """Lokalnie i w CI katalogu `public/` nie ma — ma wyjść 404, nie 500."""

    def test_lab_oddaje_404(self):
        self.assertEqual(self.client.get("/lab/").status_code, 404)

    def test_korzen_oddaje_404(self):
        self.assertEqual(self.client.get("/").status_code, 404)


class ZbudowanyFront(SimpleTestCase):
    """Katalog `public/` jak na hostingu: strona w korzeniu, studio w `lab/`."""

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


@override_settings(APP_BASE="/lab/", STUDIO_URL="")
class StudioPodLabTests(ZbudowanyFront):
    """Układ do przeprowadzki: studio i strona na jednej domenie."""

    def test_lab_oddaje_szkielet_studia(self):
        response = self.client.get("/lab/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.content, b"<!doctype html>studio")
        self.assertEqual(response["Content-Type"], "text/html; charset=utf-8")

    def test_nieznana_sciezka_pod_lab_tez_dostaje_szkielet(self):
        # Odpowiednik `try_files $uri /index.html` z web/nginx.conf.
        response = self.client.get("/lab/cokolwiek/glebokiego")
        self.assertEqual(response.content, b"<!doctype html>studio")

    def test_lab_bez_ukosnika_przekierowuje(self):
        response = self.client.get("/lab")
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response["Location"], "/lab/")

    def test_korzen_oddaje_strone(self):
        self.assertEqual(self.client.get("/").content, b"<!doctype html>strona")

    def test_obca_sciezka_to_404(self):
        self.assertEqual(self.client.get("/laboratorium").status_code, 404)

    def test_brakujacy_zasob_to_404_a_nie_html(self):
        # Gdyby build poszedł ze złym `base`, przeglądarka dostałaby stronę HTML
        # w odpowiedzi na `.js` i wywaliła się na "Unexpected token '<'".
        self.assertEqual(self.client.get("/lab/assets/index-abc123.js").status_code, 404)
        self.assertEqual(self.client.get("/lab/models/xbot.glb").status_code, 404)
        self.assertEqual(self.client.get("/lab/sky/podhale/teren.glb").status_code, 404)

    def test_api_nie_jest_przykryte_przez_fallback(self):
        self.assertEqual(self.client.get("/api/me/").status_code, 200)


@override_settings(APP_BASE="/", STUDIO_URL="")
class StudioWKorzeniuTests(SimpleTestCase):
    """`app.made4.pl`: studio zajmuje całą domenę."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        public = Path(self.tmp.name)
        (public / "index.html").write_text("<!doctype html>studio", encoding="utf-8")
        patcher = override_settings(PUBLIC_DIR=public)
        patcher.enable()
        self.addCleanup(patcher.disable)

    def test_korzen_i_glebokie_sciezki_to_studio(self):
        for url in ("/", "/cokolwiek/glebokiego"):
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).content, b"<!doctype html>studio")

    def test_brakujacy_zasob_to_404_a_nie_html(self):
        for url in ("/assets/index-abc123.js", "/models/xbot.glb", "/sky/podhale/teren.glb",
                    "/static/admin/css/brak.css"):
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


@override_settings(APP_BASE="/", STUDIO_URL="https://app.made4.pl/")
class StronaPoPrzeprowadzceTests(ZbudowanyFront):
    """`made4.pl` po przeniesieniu studia: strona i przekierowania starych zakładek."""

    def test_korzen_oddaje_strone(self):
        self.assertEqual(self.client.get("/").content, b"<!doctype html>strona")

    def test_lab_przekierowuje_do_studia(self):
        for url, cel in (("/lab/", "https://app.made4.pl/"),
                         ("/lab", "https://app.made4.pl/"),
                         ("/lab/cokolwiek/glebokiego", "https://app.made4.pl/cokolwiek/glebokiego")):
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertEqual(response.status_code, 302)
                self.assertEqual(response["Location"], cel)

    def test_nieznana_sciezka_to_404(self):
        for url in ("/laboratorium", "/cokolwiek"):
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, 404)
