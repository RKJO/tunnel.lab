"""Strony `made4.pl` (plan strony, Taski 6 i 10)."""
from django.contrib.staticfiles import finders
from django.test import TestCase, override_settings

SITE = override_settings(ROOT_URLCONF="config.urls_site", STUDIO_URL="https://app.made4.pl/")


@SITE
class HomeTests(TestCase):
    def setUp(self):
        self.response = self.client.get("/")
        self.html = self.response.content.decode()

    def test_glowna_200_z_h1(self):
        self.assertEqual(self.response.status_code, 200)
        self.assertIn("<h1>Naucz się latać <em>w&nbsp;tunelu</em></h1>", self.html)

    def test_glowna_bez_ciasteczek(self):
        self.assertFalse(self.response.cookies)

    def test_bez_plex_mono_i_google_fonts(self):
        css = open(finders.find("www/site.css"), encoding="utf-8").read()
        for text in (self.html, css):
            self.assertNotIn("Plex", text)
            self.assertNotIn("fonts.googleapis", text)
        self.assertIn("fonts/syne-latin.woff2", css)

    def test_og_i_canonical(self):
        self.assertIn('<link rel="canonical" href="http://testserver/">', self.html)
        self.assertRegex(self.html, r'<meta property="og:image" content="http://testserver/static/www/img/og\.jpg">')

    def test_bez_iba(self):
        self.assertNotIn("IBA", self.html)

    def test_link_do_studia(self):
        self.assertIn('href="https://app.made4.pl/">tunnel.lab</a>', self.html)

    def test_pliki_statyczne_istnieja(self):
        for name in (
            "www/site.css", "www/site.js", "www/img/og.jpg", "www/img/poster_mobile.jpg",
            "www/video/hero_desktop.mp4", "www/video/hero_mobile.mp4",
        ):
            with self.subTest(name=name):
                self.assertIsNotNone(finders.find(name))
