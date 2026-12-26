"""Strony `made4.pl` (plan strony, Taski 6 i 10)."""
import json

from django.contrib.staticfiles import finders
from django.test import TestCase, override_settings

from www.models import VoucherShop
from www.tests.test_voucher_sklep import seller

SITE = override_settings(ROOT_URLCONF="config.urls_site", STUDIO_URL="https://app.made4.pl/")


@SITE
class HomeTests(TestCase):
    def setUp(self):
        self.response = self.client.get("/")
        self.html = self.response.content.decode()

    def test_glowna_200_z_h1(self):
        self.assertEqual(self.response.status_code, 200)
        self.assertTrue("<h1><span>Naucz się latać</span> <em>w&nbsp;tunelu</em></h1>" in self.html)

    def test_glowna_bez_ciasteczek(self):
        self.assertFalse(self.response.cookies)

    def test_bez_plex_mono_i_google_fonts(self):
        css = open(finders.find("www/site.css"), encoding="utf-8").read()
        for text in (self.html, css):
            self.assertFalse("Plex" in text)
            self.assertFalse("fonts.googleapis" in text)
        self.assertTrue("fonts/syne-latin.woff2" in css)

    def test_og_i_canonical(self):
        self.assertTrue('<link rel="canonical" href="http://testserver/">' in self.html)
        self.assertRegex(self.html, r'<meta property="og:image" content="http://testserver/static/www/img/og\.jpg">')

    def test_dane_strukturalne_instruktora_i_uslug(self):
        raw = self.html.split('<script type="application/ld+json">')[1].split("</script>")[0]
        data = json.loads(raw)
        site, person = data["@graph"]
        self.assertEqual(site["url"], "http://testserver/")
        self.assertEqual(person["name"], "Rafał Jóźwiak")
        self.assertEqual(
            [offer["itemOffered"]["url"] for offer in person["makesOffer"]],
            ["http://testserver/zajecia-indywidualne/", "http://testserver/przygotowanie-do-aff/", "http://testserver/dzieci/"],
        )

    def test_ikonka(self):
        icon = '<link rel="icon" href="/static/www/img/icon-192.png" sizes="192x192"'
        self.assertIn(icon, self.html)
        for name in ("www/img/icon-192.png", "www/img/apple-touch-icon.png"):
            self.assertIsNotNone(finders.find(name))

    def test_bez_iba(self):
        self.assertFalse("IBA" in self.html)

    def test_link_do_studia(self):
        # Duży napis w stopce prowadzi do logowania w studiu.
        footer = '<a class="footer__name" href="https://app.made4.pl/login/"'
        self.assertIn(footer, self.html)

    def test_pliki_statyczne_istnieja(self):
        for name in (
            "www/site.css", "www/site.js", "www/img/og.jpg",
            "www/video/hero-indywidualne.mp4", "www/img/hero-indywidualne.webp",
            "www/video/hero-dzieci.mp4", "www/img/hero-dzieci.webp",
            "www/video/hero-zawody.mp4", "www/img/hero-zawody.webp",
        ):
            with self.subTest(name=name):
                self.assertIsNotNone(finders.find(name))


PAGES = (
    "/", "/zajecia-indywidualne/", "/przygotowanie-do-aff/", "/dzieci/", "/o-mnie/",
    "/polityka-prywatnosci/", "/artykuly/", "/biblioteka/", "/skok/",
)


@SITE
class SubpageTests(TestCase):
    def test_kazda_strona_200_bez_ciasteczek_z_wlasnym_tytulem(self):
        titles = set()
        for url in PAGES:
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertEqual(response.status_code, 200)
                self.assertFalse(response.cookies)
                html = response.content.decode()
                self.assertTrue(f'<link rel="canonical" href="http://testserver{url}">' in html)
                self.assertFalse("IBA" in html)
                # Working notes ("to dictate") must never reach visitors.
                self.assertNotIn('class="todo', html)
                titles.add(html.split("<title>")[1].split("</title>")[0])
        self.assertEqual(len(titles), len(PAGES))

    def test_cta_z_oferta(self):
        html = self.client.get("/przygotowanie-do-aff/").content.decode()
        self.assertTrue('href="/?oferta=aff#zgloszenie"' in html)

    def test_glowna_linkuje_podstrony(self):
        html = self.client.get("/").content.decode()
        for url in PAGES[1:6]:
            with self.subTest(url=url):
                self.assertTrue(f'href="{url}"' in html)

    def test_artykuly_oferty_na_podstronie(self):
        from www.models import Article

        Article.objects.create(title="Wymagania AFF", slug="aff-wym", offer="aff", published=True)
        Article.objects.create(title="Inny", slug="inny", offer="dzieci", published=True)
        html = self.client.get("/przygotowanie-do-aff/").content.decode()
        self.assertTrue('href="/artykuly/aff-wym/"' in html)
        self.assertFalse('href="/artykuly/inny/"' in html)

    def test_sitemap_ma_strony_i_tylko_opublikowane_artykuly(self):
        from www.models import Article

        Article.objects.create(title="A", slug="jest", published=True)
        Article.objects.create(title="B", slug="szkic")
        response = self.client.get("/sitemap.xml")
        self.assertEqual(response["Content-Type"], "application/xml")
        xml = response.content.decode()
        for url in PAGES:
            self.assertTrue(f"<loc>http://testserver{url}</loc>" in xml, url)
        self.assertTrue("<loc>http://testserver/artykuly/jest/</loc><lastmod>" in xml)
        self.assertFalse("szkic" in xml)

    def test_sitemap_bez_pustej_listy_artykulow(self):
        xml = self.client.get("/sitemap.xml").content.decode()
        self.assertIn("<loc>http://testserver/dzieci/</loc>", xml)
        self.assertNotIn("/artykuly/", xml)

    @override_settings(ALLOWED_HOSTS=["made4.pl", "www.made4.pl"])
    def test_www_przekierowuje_na_domene_ze_sciezka(self):
        response = self.client.get("/dzieci/?utm_source=instagram", HTTP_HOST="www.made4.pl")
        self.assertEqual(response.status_code, 301)
        self.assertEqual(response["Location"], "http://made4.pl/dzieci/?utm_source=instagram")
        self.assertEqual(self.client.get("/dzieci/", HTTP_HOST="made4.pl").status_code, 200)

    def test_polityka_wspomina_whatsapp_i_brak_ciasteczek(self):
        html = self.client.get("/polityka-prywatnosci/").content.decode()
        self.assertTrue("WhatsApp" in html)
        self.assertTrue("nie używa ciasteczek" in html)
        self.assertIn("Umami", html)

    def test_licznik_umami_tylko_dla_made4(self):
        html = self.client.get("/").content.decode()
        self.assertIn('src="https://cloud.umami.is/script.js"', html)
        self.assertIn('data-domains="made4.pl"', html)

    def test_email_w_stopce_i_polityce(self):
        for url in ("/", "/polityka-prywatnosci/"):
            html = self.client.get(url).content.decode()
            self.assertIn('<a href="mailto:lecimy@made4.pl">lecimy@made4.pl</a>', html)
            self.assertNotIn("wkrótce)", html)

    def test_polityka_wspomina_polubienia(self):
        html = self.client.get("/polityka-prywatnosci/").content.decode()
        self.assertIn("anonimowy licznik", html)
        self.assertIn("pamięta tylko Twoja przeglądarka", html)


@SITE
class GiftSectionTests(TestCase):
    """„Podaruj lot” na głównej: cena ze sklepu, a link nigdy nie prowadzi do 404."""

    def section(self):
        html = self.client.get("/").content.decode()
        return html.split('id="podaruj"')[1].split("</section>")[0]

    def test_sklep_wylaczony_prowadzi_na_whatsapp(self):
        html = self.section()
        self.assertIn('href="https://wa.me/48531356412?text=Cze', html)
        self.assertNotIn("/voucher/kup/", html)
        self.assertIn("676,50&nbsp;zł", html)

    def test_sklep_wlaczony_prowadzi_do_zakupu(self):
        VoucherShop.objects.create(enabled=True, seller=seller())
        html = self.section()
        self.assertIn('href="/voucher/kup/"', html)
        self.assertNotIn("wa.me", html)
        self.assertEqual(self.client.get("/voucher/kup/").status_code, 200)
