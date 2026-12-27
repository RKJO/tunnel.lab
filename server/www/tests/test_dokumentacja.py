"""Dokumentacja (`/dokumentacja/`): kto wchodzi, co się pokazuje i czy linki dokądś prowadzą."""
import re
from pathlib import Path
from posixpath import dirname, normpath
from tempfile import TemporaryDirectory
from urllib.parse import unquote

from django.conf import settings
from django.contrib.auth.models import User
from django.test import TestCase, override_settings

from www.dokumentacja import CONTENTS, contents, page

FILES = {
    CONTENTS: "# Spis\n\nWstęp z [linkiem](loty/snake.md).\n\n## Latanie\n\n"
              "- [Snake](loty/snake.md): trzy łuki\n- [Loty](loty): folder\n\n"
              "## Technika\n\n- [Projekt](../README.md): jak uruchomić\n",
    "README.md": "# Projekt\n\nTreść.\n",
    "docs/loty/snake.md": (
        "# Snake\n\nWstęp.\n\n## Bust\n\nCiało przechodzi <całe> za Sideline.\n\n"
        "## Róg\n\n| Kod | Nazwa |\n| --- | --- |\n| S-1 | Żółw |\n\n"
        "## Lista\n\n- [ ] do zrobienia\n"),
    "docs/loty/obraz.png": "png",
    "docs/spoza.md": "# Spoza spisu\n\nBust też tu jest.\n",
    "server/tajne.md": "# Tajne\n",
    ".env": "SECRET=1\n",
}


def write(folder):
    for name, text in FILES.items():
        path = Path(folder) / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")


class DokumentacjaTests(TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        write(folder.name)
        docs = override_settings(DOCS_DIR=Path(folder.name))
        docs.enable()
        self.addCleanup(docs.disable)
        self.client.force_login(User.objects.create_superuser("szef", password="x"))

    def get(self, path=""):
        return self.client.get(f"/dokumentacja/{path}")

    def test_tylko_admin(self):
        self.client.logout()
        res = self.get("docs/loty/snake.md")
        self.assertRedirects(res, "/login/?next=/dokumentacja/docs/loty/snake.md",
                             fetch_redirect_response=False)
        self.client.force_login(User.objects.create_user("ola", password="x", is_staff=True))
        for path in ("", "docs/loty/snake.md", "docs/loty/obraz.png"):
            self.assertEqual(self.get(path).status_code, 403, path)

    def test_kafel_na_ekranie_po_zalogowaniu(self):
        self.assertContains(self.client.get("/start/"), "/dokumentacja/")
        self.client.force_login(User.objects.create_user("ed", password="x", is_staff=True))
        self.assertNotContains(self.client.get("/start/", follow=True), "/dokumentacja/")

    def test_spis_tresci(self):
        res = self.get()
        self.assertContains(res, "<h2>Latanie</h2>")
        self.assertContains(res, 'href="/dokumentacja/docs/loty/snake.md"')
        self.assertContains(res, "trzy łuki")
        # Link ze wstępu liczy się od `docs/`, a strona stoi piętro wyżej.
        self.assertContains(res, 'href="docs/loty/snake.md"')

    def test_dokument(self):
        res = self.get("docs/loty/snake.md")
        self.assertContains(res, '<h2 id="róg">Róg</h2>', html=True)
        self.assertContains(res, 'href="#bust"')
        self.assertContains(res, "&lt;całe&gt;")  # znaczniki z treści to tekst
        self.assertContains(res, '<div class="tab"><table>')
        self.assertContains(res, "☐ do zrobienia")
        self.assertContains(res, "github.com/RKJO/tunnel.lab/blob/main/docs/loty/snake.md")
        self.assertContains(res, 'rel="next"')
        self.assertNotContains(res, 'rel="prev"')

    def test_folder_plik_spoza_docs_i_obraz(self):
        self.assertContains(self.get("docs/loty"), "Snake")
        self.assertContains(self.get("README.md"), "Treść.")
        self.assertEqual(self.get("docs/loty/obraz.png").status_code, 200)
        self.assertContains(self.get("docs/spoza.md"), "Spoza spisu")

    def test_poza_dokumentacje_nie_wychodzi(self):
        # Kod i pliki obok `docs/` odsyłają na GitHuba, a sekrety i wyjście w górę nie istnieją.
        self.assertRedirects(self.get("server/tajne.md"),
                             "https://github.com/RKJO/tunnel.lab/blob/main/server/tajne.md",
                             fetch_redirect_response=False)
        for path in (".env", "docs/../.env", "../.env", "docs/../../x.md"):
            self.assertEqual(self.get(path).status_code, 404, path)
        self.assertEqual(self.get("docs/nie-ma.md").status_code, 302)

    def test_szukanie(self):
        res = self.get("?q=ZOLW")  # wielkie litery i ogonki nie mają znaczenia
        self.assertContains(res, "<mark>Żółw</mark>")
        self.assertContains(res, 'href="/dokumentacja/docs/loty/snake.md#róg"')
        # Najpierw rozdział, który ma to słowo w nagłówku.
        hits = self.get("?q=bust").context["hits"]
        self.assertEqual([(h["path"], h["title"]) for h in hits],
                         [("docs/loty/snake.md", "Bust"), ("docs/spoza.md", "Spoza spisu")])
        self.assertContains(self.get("?q=całe"), "<mark>całe</mark>")
        # Cytat to sama treść: bez nagłówka, kresek tabeli i znaczników listy.
        self.assertEqual(self.get("?q=róg").context["hits"][0]["snippet"], "Kod Nazwa S-1 Żółw")
        self.assertContains(self.get("?q=<script>"), "&lt;script&gt;")
        self.assertContains(self.get("?q=nic-takiego"), "Nic nie ma o tym")

    def test_brak_plikow_to_404(self):
        with TemporaryDirectory() as empty, override_settings(DOCS_DIR=Path(empty)):
            self.assertEqual(self.get().status_code, 404)


class NaszeDokumentyTests(TestCase):
    """Prawdziwe pliki z repo: spis się otwiera, a rozdziały linkują do tego, co jest."""

    def test_wszystko_ze_spisu_sie_otwiera(self):
        self.client.force_login(User.objects.create_superuser("szef", password="x"))
        items = [i for s in contents() for i in s["items"]]
        self.assertGreater(len(items), 40)
        self.assertEqual(len({i["path"] for i in items}), len(items))
        for item in items:
            self.assertEqual(
                self.client.get(f"/dokumentacja/{item['path']}").status_code, 200, item["path"])

    def test_linki_w_rozdzialach_prowadza_do_pliku_i_naglowka(self):
        docs = settings.DOCS_DIR
        ours = [CONTENTS]
        for folder in ("indoor-skydiving", "aplikacja"):
            files = (docs / "docs" / folder).glob("*.md")
            ours += [p.relative_to(docs).as_posix() for p in files]
        broken = []
        for path in ours:
            text = (docs / path).read_text(encoding="utf-8")
            for href in re.findall(r"\]\((?!\w+:)([^)\s]+)\)", text):
                name, _, anchor = unquote(href).partition("#")
                target = normpath(f"{dirname(path)}/{name}") if name else path
                if not (docs / target).exists():
                    broken.append(f"{path} → {href}")
                elif anchor and anchor not in {p["id"] for p in page(target)["parts"]}:
                    broken.append(f"{path} → {href} (nagłówek)")
        self.assertEqual(broken, [])
