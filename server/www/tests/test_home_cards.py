"""Karuzela „Zobacz w 3D” na głównej z rekordów oznaczonych w adminie (plan strony, Task 7)."""
from django.contrib.auth.models import User
from django.test import TestCase, override_settings

from library.models import Clip, Formation, Pose, PoseKind, Sequence
from library.tests.test_validate import CLIP_DATA, FORMATION_DATA, POSE_DATA
from www import home
from www.models import Article, Like

SITE = override_settings(ROOT_URLCONF="config.urls_site", STUDIO_URL="https://app.made4.pl/")


@SITE
class HomeCardsTests(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", password="x")

    def pose(self, slug, name, **fields):
        fields = {"published": True, "on_home": True, **fields}
        return Pose.objects.create(
            slug=slug, name=name, category="belly", data=POSE_DATA, author=self.alice, **fields
        )

    def test_tylko_opublikowane_na_glownej(self):
        self.pose("a", "A")
        self.pose("b", "B", published=False)
        self.pose("c", "C", on_home=False)
        self.assertEqual([c["name"] for c in home.cards()], ["A"])

    def test_kolejnosc_i_limit_6(self):
        for i in range(8):
            self.pose(f"p{i}", f"P{i}", home_order=8 - i)
        Clip.objects.create(
            slug="carving", label="Carving", data=CLIP_DATA, author=self.alice,
            published=True, on_home=True, home_order=0,
        )
        names = [c["name"] for c in home.cards()]
        self.assertEqual(names, ["Carving", "P7", "P6", "P5", "P4", "P3"])

    def test_href_do_playera(self):
        Clip.objects.create(slug="carving", label="Carving", data=CLIP_DATA, author=self.alice)
        Formation.objects.create(
            slug="xyz", label="Duo", data={**FORMATION_DATA, "code": "A"}, author=self.alice,
            published=True, on_home=True,
        )
        card = home.cards()[0]
        self.assertEqual(card["href"], "https://app.made4.pl/?figure=xyz")
        self.assertEqual(card["kind"], "Figura · A")
        self.assertIsNone(card["cover"])

    def test_rodzaj_pozycji_z_kategorii(self):
        kind = PoseKind.objects.create(slug="sit", name="Sit", orientation="head-up")
        self.pose("a", "A", kind=kind)
        self.pose("b", "B")
        self.assertEqual({c["name"]: c["kind"] for c in home.cards()}, {"A": "Sit", "B": "Belly"})

    def test_nazwa_w_dwoch_rownych_wierszach(self):
        for name, lines in {
            "Neutral Belly": ["Neutral", "Belly"],
            "Head Down Backward": ["Head Down", "Backward"],
            "A B C D": ["A B", "C D"],
            "Carving": ["Carving"],
        }.items():
            with self.subTest(name=name):
                self.assertEqual(home._lines(name), lines)

    def test_dlugosc_najdluzszego_wiersza(self):
        self.pose("a", "Head Down Backward")
        self.assertEqual(home.cards()[0]["len"], 9)

    def test_typ_tylko_gdy_nie_powtarza_rodzaju(self):
        self.pose("a", "A")
        Clip.objects.create(
            slug="c", label="C", data=CLIP_DATA, author=self.alice, published=True, on_home=True
        )
        Formation.objects.create(
            slug="f", label="F", data={**FORMATION_DATA, "code": "A"}, author=self.alice,
            published=True, on_home=True,
        )
        Sequence.objects.create(
            slug="s", label="S", data={"count": 1, "steps": [{"figure": "f"}]}, author=self.alice,
            published=True, on_home=True,
        )
        got = {c["name"]: (c["kind"], c["type"]) for c in home.cards()}
        self.assertEqual(got, {
            "A": ("Belly", "pozycja"), "C": ("Tor", ""),
            "F": ("Figura · A", ""), "S": ("Sekwencja", ""),
        })

    def test_glowna_bez_kart_ma_tylko_link_do_biblioteki(self):
        html = self.client.get("/").content.decode()
        self.assertIn('href="https://app.made4.pl/">Przejdź do biblioteki', html)
        self.assertNotIn('id="track"', html)
        self.assertNotIn('class="round"', html)

    def test_glowna_pokazuje_karty_i_kafel_biblioteki(self):
        self.pose("a", "Neutral Belly", cover="covers/a.webp")
        html = self.client.get("/").content.decode()
        self.assertIn('id="track" role="region" aria-label="Karty pozycji w 3D"', html)
        self.assertIn('<article class="card" style="--len: 7">', html)
        self.assertIn('<span>Neutral</span><span>Belly</span>', html)
        # okładka i pas „Otwórz w 3D” prowadzą do tego samego rekordu w playerze
        self.assertEqual(html.count('href="https://app.made4.pl/?pose=a"'), 2)
        self.assertIn('aria-label="Otwórz w 3D: Neutral Belly"', html)
        self.assertIn('src="/media/covers/a.webp"', html)
        # kafel na końcu: mozaika z okładek i przycisk do biblioteki
        self.assertEqual(html.count('src="/media/covers/a.webp"'), 2)
        self.assertIn('class="card card--all"', html)
        self.assertIn('class="btn btn--air btn--sm" href="https://app.made4.pl/"', html)

    def test_karta_bez_okladki_to_ciemne_pole_bez_obrazka(self):
        self.pose("a", "A")
        html = self.client.get("/").content.decode()
        media = html.split('<div class="card__media">')[1].split("</div>")[0]
        self.assertNotIn("<img", media)

    def test_polubienia_z_licznika_bez_wymyslania(self):
        self.pose("a", "A", home_order=0)
        self.pose("b", "B", home_order=1)
        Like.objects.create(target="pose:a", count=3)
        got = {c["like"]: c["likes"] for c in home.cards()}
        self.assertEqual(got, {"pose:a": 3, "pose:b": 0})

    def test_przycisk_serca_na_karcie(self):
        self.pose("a", "A")
        Like.objects.create(target="pose:a", count=3)
        html = self.client.get("/").content.decode()
        self.assertIn('data-like="pose:a" data-count="3"', html)
        # czytnik po „Lubię to, 3 polubienia” czyta jeszcze nazwę karty
        self.assertIn('aria-describedby="card-1"', html)
        self.assertIn('<h3 class="card__name" id="card-1">', html)

    def test_artykul_pod_osia(self):
        self.assertFalse('href="/artykuly/' in self.client.get("/").content.decode())
        Article.objects.create(
            title="Jak wyglądają zajęcia", slug="zajecia", offer="indywidualne", published=True
        )
        self.assertIn('href="/artykuly/zajecia/"', self.client.get("/").content.decode())
