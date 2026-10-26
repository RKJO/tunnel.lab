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
        self.assertEqual(card["href"], "https://app.made4.pl/?figure=xyz&player=1")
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
        # bez kart przycisk w nagłówku sekcji jest jedynym przejściem do biblioteki
        self.assertIn('href="/biblioteka/">Przejdź do biblioteki', html)
        self.assertNotIn('id="track"', html)
        self.assertNotIn('class="round"', html)

    def test_glowna_pokazuje_karty_i_kafel_biblioteki(self):
        self.pose("a", "Neutral Belly", cover="covers/a.webp")
        html = self.client.get("/").content.decode()
        self.assertIn('id="track" role="region" aria-label="Karty pozycji w 3D"', html)
        self.assertIn('<article class="card" style="--len: 7">', html)
        self.assertIn('<span>Neutral</span><span>Belly</span>', html)
        # jeden link na kartę (na nazwie, rozciągnięty na całą kartę z okładką); pasa „Otwórz w 3D”
        # już nie ma, a rodzaj stoi w pomarańczowym znaczku (właściciel 2026-10-26)
        self.assertEqual(html.count('href="https://app.made4.pl/?pose=a&amp;player=1"'), 1)
        self.assertNotIn("Otwórz w 3D", html)
        self.assertIn('<p class="card__tag"><b>Belly</b> · pozycja</p>', html)
        self.assertIn('src="/media/covers/a.webp"', html)
        # z kartami czarny przycisk w nagłówku znika — do biblioteki prowadzi kafel na końcu
        self.assertNotIn('href="/biblioteka/">Przejdź do biblioteki', html)
        # na końcu czerwona karta: cała jest linkiem do biblioteki, z liczbą opublikowanych
        self.pose("b", "Ukryta", on_home=False)
        self.pose("c", "Szkic", published=False)
        html = self.client.get("/").content.decode()
        self.assertIn('<a class="card card--lib" href="/biblioteka/">', html)
        self.assertIn("2 w&nbsp;bibliotece", html)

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


@SITE
class LibraryTests(TestCase):
    """Biblioteka `/biblioteka/`: wszystko, co opublikowane, w rozdziałach (makieta 24.10, 3C)."""

    def setUp(self):
        self.alice = User.objects.create_user("alice", password="x")

    def pose(self, slug, name, orientation="belly", **fields):
        return Pose.objects.create(
            slug=slug, name=name, category=orientation, author=self.alice,
            data={**POSE_DATA, "orientation": orientation}, **{"published": True, **fields},
        )

    def track(self, slug, label, start, **fields):
        waypoints = [{**CLIP_DATA["waypoints"][0], "poseId": start}]
        return Clip.objects.create(
            slug=slug, label=label, data={**CLIP_DATA, "waypoints": waypoints},
            author=self.alice, **{"published": True, **fields},
        )

    def test_horizontal_z_podrozdzialami_tory_pod_pozycja(self):
        back = PoseKind.objects.get(slug="back")  # z migracji: „Back”, orientacja back
        self.pose("hu", "Stand", "head-up")
        self.pose("b2", "Back Layout", "back")
        self.pose("b1", "Neutral Back", kind=back)
        self.pose("be", "Neutral Belly")
        self.pose("x", "Szkic", "head-down", published=False)
        self.track("c2", "Zakręt", "be")
        self.track("c1", "Carving", "be")
        self.track("d", "Szkic toru", "be", published=False)
        self.track("o", "Na szkicu", "hu")
        # Tor bez opublikowanej Pozycji znika
        Pose.objects.filter(slug="hu").update(published=False)
        self.pose("hu2", "Knee Fly", "head-up")
        groups = home.library_groups()
        got = [
            (g["label"], g["id"], g["count"],
             [(s["label"], [c["name"] for c in s["cards"]]) for s in g["subs"]])
            for g in groups
        ]
        self.assertEqual(got, [
            # kategoria z admina i orientacja bez kategorii lądują w jednym podrozdziale, po nazwie
            ("Horizontal", "horizontal", 5,
             [("Belly", ["Neutral Belly"]), ("Back", ["Back Layout", "Neutral Back"])]),
            ("Head up", "head-up", 1, [("", ["Knee Fly"])]),
        ])
        belly = groups[0]["subs"][0]["cards"][0]
        self.assertEqual(
            [t["name"] for t in belly["tracks"]], ["Carving", "Zakręt"]
        )
        self.assertEqual(belly["tracks"][0]["href"], "https://app.made4.pl/?track=c1&player=1")
        self.assertEqual(belly["badge"], "2 tory")

    def test_liczba_torow(self):
        self.assertEqual(
            [home._tracks(n) for n in (1, 2, 5, 12, 22)],
            ["1 tor", "2 tory", "5 torów", "12 torów", "22 tory"],
        )

    def test_rozdzial_bez_orientacji_i_ta_sama_kotwica(self):
        loud = PoseKind.objects.create(slug="back-2", name="BACK", orientation="back")
        self.pose("b1", "Neutral Back", kind=PoseKind.objects.get(slug="back"))
        self.pose("b2", "Back Layout", kind=loud)
        self.pose("x", "Bez orientacji")
        Pose.objects.filter(slug="x").update(orientation="")
        groups = home.library_groups()
        got = [(g["id"], [(s["label"], len(s["cards"])) for s in g["subs"]]) for g in groups]
        # „Back” i „BACK” to jeden podrozdział; pozycja bez kategorii i orientacji trafia do „Inne”
        self.assertEqual(got, [("horizontal", [("Back", 2)]), ("inne", [("", 1)])])

    def test_strona_spis_okladki_tory_i_zgloszenie(self):
        self.pose("b1", "Neutral Back", "back", cover="covers/b1.webp")
        self.track("c", "Carving", "b1")
        html = self.client.get("/biblioteka/").content.decode()
        self.assertIn('<a href="#horizontal">Horizontal <small>2</small></a>', html)
        self.assertIn(
            '<section class="libcat" id="horizontal" aria-labelledby="horizontal-h">', html
        )
        self.assertIn('<h3 class="libsub">Back <small>2</small></h3>', html)
        self.assertIn('<a class="tile" href="https://app.made4.pl/?pose=b1&amp;player=1">', html)
        self.assertIn('src="/media/covers/b1.webp"', html)
        self.assertIn('<span class="tile__badge">1 tor</span>', html)
        self.assertIn(
            '<a class="tile__track" href="https://app.made4.pl/?track=c&amp;player=1">'
            '<b>Tor</b> Carving</a>',
            html,
        )
        self.assertIn("#zgloszenie\">Umów zajęcia</a>", html)

    def test_pusta_biblioteka(self):
        html = self.client.get("/biblioteka/").content.decode()
        self.assertIn("Pierwsze pozycje w&nbsp;3D już wkrótce.", html)
        self.assertNotIn('class="libnav"', html)
