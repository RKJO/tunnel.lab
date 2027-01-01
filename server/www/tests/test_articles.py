"""Artykuły edytowane w adminie (plan strony, Task 8)."""
import json
import tempfile
from io import StringIO

from django.contrib import admin
from django.contrib.staticfiles import finders
from django.core.files.base import ContentFile
from django.core.management import call_command
from django.test import TestCase, override_settings

from www.models import Article, ArticleImage

SITE = override_settings(ROOT_URLCONF="config.urls_site", STUDIO_URL="https://app.made4.pl/")


@SITE
class ArticleTests(TestCase):
    def setUp(self):
        self.article = Article.objects.create(
            title="Wymagania do kursu AFF", slug="wymagania-aff", lead="Co trzeba umieć.",
            body="## Wiek\n\nOd 16 lat.\n\n- jeden\n- dwa", offer="aff", published=True,
        )
        self.draft = Article.objects.create(title="Szkic", slug="szkic", body="x")

    def test_opublikowany_200_z_tytulem_i_html(self):
        response = self.client.get("/artykuly/wymagania-aff/")
        self.assertEqual(response.status_code, 200)
        html = response.content.decode()
        self.assertTrue("<h1>Wymagania do kursu AFF</h1>" in html)
        self.assertTrue("<h2>Wiek</h2>" in html)
        self.assertTrue("<li>dwa</li>" in html)
        self.assertTrue("<title>Wymagania do kursu AFF · Made4</title>" in html)
        self.assertFalse(response.cookies)

    def test_dane_strukturalne_artykulu(self):
        self.article.title = "AFF </script><b>"
        self.article.save()
        html = self.client.get("/artykuly/wymagania-aff/").content.decode()
        raw = html.split('<script type="application/ld+json">')[1].split("</script>")[0]
        data = json.loads(raw)
        self.assertEqual(data["@type"], "Article")
        self.assertEqual(data["headline"], "AFF </script><b>")
        self.assertEqual(data["author"]["name"], "Rafał Jóźwiak")
        self.assertEqual(data["mainEntityOfPage"], "http://testserver/artykuly/wymagania-aff/")

    def test_nieopublikowany_404(self):
        self.assertEqual(self.client.get("/artykuly/szkic/").status_code, 404)

    def test_lista_tylko_opublikowane(self):
        html = self.client.get("/artykuly/").content.decode()
        self.assertTrue('href="/artykuly/wymagania-aff/"' in html)
        self.assertFalse("/artykuly/szkic/" in html)


class ArticleImageTests(TestCase):
    def test_snippet_zdjecia_w_adminie(self):
        with tempfile.TemporaryDirectory() as media, override_settings(
            MEDIA_ROOT=media, MEDIA_URL="https://made4.pl/media/"
        ):
            article = Article.objects.create(title="A", slug="a", body="")
            image = ArticleImage(article=article, alt="Odprawa")
            image.file.save("odprawa.webp", ContentFile(b"x"))
            inline = admin.site._registry[Article].inlines[0](Article, admin.site)
            self.assertEqual(
                inline.snippet(image), "![Odprawa](https://made4.pl/media/articles/odprawa.webp)"
            )
            self.assertEqual(inline.snippet(ArticleImage(article=article)), "")


@SITE
class AddArticlesTests(TestCase):
    """Artykuły z repo wchodzą przy wdrożeniu jako szkice; potem rządzi admin."""

    def add(self):
        call_command("add_articles", stdout=StringIO())

    def test_wymagania_aff_na_stronie(self):
        self.add()
        self.assertEqual(self.client.get("/artykuly/wymagania-do-kursu-aff/").status_code, 404)
        Article.objects.update(published=True)
        html = self.client.get("/artykuly/wymagania-do-kursu-aff/").content.decode()
        self.assertIn(
            'alt="Lot w tunelu z instruktorem" src="/static/www/img/oferta-aff.webp"', html
        )
        self.assertIsNotNone(finders.find("www/img/oferta-aff.webp"))
        self.assertIn('href="/?oferta=aff#zgloszenie"', html)
        for page in ("/przygotowanie-do-aff/", "/artykuly/"):
            self.assertIn("Wymagania do kursu AFF", self.client.get(page).content.decode())

    def test_drugi_raz_nie_nadpisuje_poprawek_z_admina(self):
        self.add()
        Article.objects.update(body="Poprawione", published=True)
        self.add()
        found = Article.objects.get(slug="wymagania-do-kursu-aff")
        self.assertEqual((found.body, found.published), ("Poprawione", True))

    def test_droga_w_tunelu_na_stronie(self):
        self.add()
        self.assertEqual(self.client.get("/artykuly/droga-w-tunelu/").status_code, 404)
        Article.objects.filter(slug="droga-w-tunelu").update(published=True)
        html = self.client.get("/artykuly/droga-w-tunelu/").content.decode()
        self.assertIn("<h1>Droga w tunelu: od pierwszego lotu do zawodów</h1>", html)
        self.assertIn("<pre><code>START", html)
        self.assertIn('href="/?oferta=indywidualne#zgloszenie"', html)


@SITE
class ArticlesMenuTests(TestCase):
    """Link „Artykuły” w menu: tylko po polsku i dopiero z pierwszym opublikowanym artykułem."""

    LINK = '<a href="/artykuly/">Artykuły</a>'

    def test_link_dopiero_z_opublikowanym(self):
        article = Article.objects.create(title="A", slug="a", body="x")
        self.assertNotIn(self.LINK, self.client.get("/").content.decode())
        article.published = True
        article.save()
        self.assertEqual(self.client.get("/").content.decode().count(self.LINK), 2)
        self.assertNotIn(self.LINK, self.client.get("/en/").content.decode())
