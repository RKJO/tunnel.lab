"""Szkielety HTML zbudowanego frontu — patrz `config/views_static.py`."""
import tempfile
from pathlib import Path

from django.test import SimpleTestCase, TestCase, override_settings


def _public(test, html, name="app.html"):
    """Katalog `public/` jak na hostingu, z samym szkieletem studia."""
    tmp = tempfile.TemporaryDirectory()
    test.addCleanup(tmp.cleanup)
    public = Path(tmp.name)
    (public / name).write_text(html, encoding="utf-8")
    patcher = override_settings(PUBLIC_DIR=public)
    patcher.enable()
    test.addCleanup(patcher.disable)


@override_settings(STUDIO_URL="", ROOT_URLCONF="config.urls")
class BezZbudowanegoFrontuTests(SimpleTestCase):
    """Lokalnie i w CI katalogu `public/` nie ma — ma wyjść 404, nie 500."""

    def test_korzen_oddaje_404(self):
        self.assertEqual(self.client.get("/").status_code, 404)


@override_settings(STUDIO_URL="", ROOT_URLCONF="config.urls")
class StudioTests(SimpleTestCase):
    """`app.made4.pl`: studio zajmuje całą domenę."""

    def setUp(self):
        _public(self, "<!doctype html>studio")

    def test_front_sprzed_zmiany_nazwy_dalej_dziala(self):
        _public(self, "<!doctype html>stary", name="index.html")
        self.assertEqual(self.client.get("/").content, b"<!doctype html>stary")

    def test_korzen_i_glebokie_sciezki_to_studio(self):
        # Odpowiednik `try_files $uri /index.html` z web/nginx.conf.
        for url in ("/", "/index.html", "/cokolwiek/glebokiego"):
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


@override_settings(STUDIO_URL="https://app.made4.pl/", ROOT_URLCONF="config.urls_site")
class StronaTests(SimpleTestCase):
    """`made4.pl`: własny URLconf, stare zakładki studia przekierowane do `app.`."""

    def test_lab_przekierowuje_z_zapytaniem(self):
        for url, cel in (("/lab/x?a=1", "https://app.made4.pl/x?a=1"),
                         ("/lab/", "https://app.made4.pl/"),
                         ("/lab/cokolwiek/glebokiego", "https://app.made4.pl/cokolwiek/glebokiego"),
                         ("/lab/?x=1", "https://app.made4.pl/?x=1")):
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertEqual(response.status_code, 302)
                self.assertEqual(response["Location"], cel)

    def test_samo_lab(self):
        response = self.client.get("/lab")
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response["Location"], "https://app.made4.pl/")

    def test_laboratorium_to_nie_lab(self):
        self.assertEqual(self.client.get("/laboratorium").status_code, 404)

    def test_api_i_admin_dalej_dzialaja(self):
        self.assertEqual(self.client.get("/api/me/").status_code, 200)
        response = self.client.get("/admin")
        self.assertEqual(response.status_code, 301)
        self.assertEqual(response["Location"], "/admin/")


@override_settings(STUDIO_URL="", ROOT_URLCONF="config.urls")
class StudioOgTests(TestCase):
    """Link do rekordu w publicznym playerze ma podgląd w WhatsAppie (plan strony, Task 11)."""

    def setUp(self):
        _public(self, "<!doctype html><html><head><title>t</title></head><body></body></html>")
        from django.contrib.auth.models import User

        from library.models import Pose
        from library.tests.test_validate import POSE_DATA

        self.pose = Pose.objects.create(
            slug="sit-fly", name="Sit <b>fly</b>", category="sit", data=POSE_DATA,
            author=User.objects.create_user("a", password="x"), published=True,
            cover="covers/sit.webp",
        )

    def head(self, url):
        return self.client.get(url).content.decode().split("</head>")[0]

    def test_og_dla_opublikowanego_z_okladka(self):
        head = self.head("/?pose=sit-fly")
        image = "http://testserver/media/covers/sit.webp"
        self.assertTrue(f'<meta property="og:image" content="{image}">' in head)
        url = "http://testserver/?pose=sit-fly"
        self.assertTrue(f'<meta property="og:url" content="{url}">' in head)

    def test_escape_nazwy(self):
        head = self.head("/?pose=sit-fly")
        self.assertTrue('content="Sit &lt;b&gt;fly&lt;/b&gt; · Made4"' in head)

    def test_ogolny_podglad_dla_nieopublikowanego_i_bez_parametru(self):
        type(self.pose).objects.filter(pk=self.pose.pk).update(published=False)
        for url in ("/?pose=sit-fly", "/", "/?pose=nie-ma"):
            with self.subTest(url=url):
                head = self.head(url)
                self.assertTrue('content="Zobacz w 3D · Made4"' in head)
                self.assertTrue("/static/www/img/og" in head)
                self.assertFalse("fly&lt;" in head)
