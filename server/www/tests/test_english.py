"""The English pages of made4.pl: `/en/` (home with the contact form) and `/en/library/`."""
import re
from pathlib import Path
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth.models import User
from django.test import SimpleTestCase, TestCase, override_settings

from config.po import parse_po
from library.models import Pose
from www.models import Article

SITE = override_settings(ROOT_URLCONF="config.urls_site", STUDIO_URL="https://app.made4.pl/")
TEMPLATES = Path(settings.BASE_DIR) / "www/templates/www"
# Shown in English and also on the English pages.
SHARED = (
    "base.html", "home.html", "library.html", "_cta.html",
    "_timeline.html", "_dzieci.html", "_o_mnie.html",
)
NAMES = ("Rafał", "Jóźwiak", "Gdańsk")


def polish_left(html):
    """Lines of the visible text and attributes that still carry Polish letters."""
    html = re.sub(r"<script.*?</script>|<!--.*?-->", "", html, flags=re.S)
    attributes = r'(href|src|data-src|data-poster|poster|id|data-oferta)="[^"]*"'
    html = re.sub(attributes + '|aria-label="Polska wersja strony"', "", html)
    for name in NAMES:
        html = html.replace(name, "")
    return [
        line.strip() for line in html.split("\n")
        # Some Polish words have no Polish letters, so the usual ones are listed too.
        if re.search("[ąćęłńóśźż]", line, re.I)
        or re.search("\\b(w&nbsp;bibliotece|Zobacz|Oferta|Dzieci|Pytania|Tor)\\b", line)
    ]


class CatalogueTest(SimpleTestCase):
    def test_every_tagged_string_has_english(self):
        # A new or edited Polish text without an English entry would show in Polish on `/en/`.
        po = Path(settings.LOCALE_PATHS[0]) / "en/LC_MESSAGES/django.po"
        catalog = parse_po(po.read_text(encoding="utf-8"))
        missing = []
        for name in SHARED:
            text = (TEMPLATES / name).read_text(encoding="utf-8")
            found = re.findall(r'\{% translate "([^"]*)"(?: as \w+)? %\}', text)
            blocks = r"\{% blocktranslate trimmed %\}(.*?)\{% endblocktranslate %\}"
            found += [
                re.sub(r"\{\{\s*(\w+)\s*\}\}", r"%(\1)s", block.strip())
                for block in re.findall(blocks, text, re.S)
            ]
            missing += [f"{name}: {msgid}" for msgid in found if msgid not in catalog]
        self.assertEqual(missing, [])

    def test_text_drawn_by_css_has_english(self):
        css = (Path(settings.BASE_DIR) / "www/static/www/site.css").read_text(encoding="utf-8")
        polish = re.findall(r'^([^\n{]+)\{ content: "[^"]*[ąćęłńóśźż]', css, re.M)
        for selector in polish:
            self.assertIn(f":lang(en) {selector.strip()}", css)


@SITE
class EnglishPagesTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        author = User.objects.create(username="x")
        Pose.objects.bulk_create([Pose(
            author=author, name="Belly neutral", slug="belly-neutral", category="belly",
            orientation="belly", published=True, on_home=True, data={},
        )])
        Article.objects.create(title="Tekst", slug="tekst", offer="indywidualne", published=True)

    maxDiff = None

    def test_gift_message_on_whatsapp_is_english(self):
        self.assertContains(self.client.get("/en/"), "text=Hi%20Rafa%C5%82")

    def test_home_is_english(self):
        res = self.client.get("/en/")
        html = res.content.decode()
        self.assertEqual(res["Content-Language"], "en")
        self.assertIn('<html lang="en">', html)
        self.assertIn("<span>Learn to fly</span> <em>in the tunnel</em>", html)
        self.assertEqual(polish_left(html), [])
        self.assertFalse(res.cookies)

    def test_library_is_english(self):
        html = self.client.get("/en/library/").content.decode()
        self.assertIn("<h1>Library</h1>", html)
        self.assertEqual(polish_left(html), [])

    def test_polish_stays_the_default(self):
        res = self.client.get("/", HTTP_ACCEPT_LANGUAGE="en")
        self.assertEqual(res["Content-Language"], "pl")
        self.assertContains(res, '<html lang="pl">')
        self.assertContains(res, "Naucz się latać")

    def test_switch_and_hreflang_link_both_versions(self):
        for pl, en in (("/", "/en/"), ("/biblioteka/", "/en/library/")):
            for path, other in ((pl, en), (en, pl)):
                with self.subTest(path=path):
                    res = self.client.get(path)
                    self.assertContains(res, f'hreflang="pl" href="http://testserver{pl}"')
                    self.assertContains(res, f'hreflang="en" href="http://testserver{en}"')
                    self.assertContains(res, f'<a class="nav__lang" href="http://testserver{other}"')

    def test_page_without_english_version_has_no_switch(self):
        self.assertNotContains(self.client.get("/o-mnie/"), "nav__lang")

    def test_english_menu_stays_in_english_and_skips_the_polish_shop(self):
        open_shop = patch("www.context._shop_enabled", return_value=True)
        with open_shop:
            self.assertContains(self.client.get("/"), "/voucher/kup/")
            html = self.client.get("/en/").content.decode()
        self.assertIn('href="/en/#zgloszenie"', html)
        self.assertNotIn("/voucher/kup/", html)
        self.assertNotIn('href="/o-mnie/"', html)
        self.assertNotIn('href="/artykuly/', html)

    def test_sitemap_lists_english_pages(self):
        res = self.client.get("/sitemap.xml")
        self.assertContains(res, "http://testserver/en/</loc>")
        self.assertContains(res, "http://testserver/en/library/</loc>")

    def test_player_links_open_the_player_in_english(self):
        self.assertContains(self.client.get("/en/"), "player=1&amp;lang=en")
        self.assertNotContains(self.client.get("/"), "lang=en&")
        self.assertNotContains(self.client.get("/"), "&amp;lang=en")
