"""Plakat „Zobacz w 3D” na głównej z rekordów oznaczonych w adminie (plan strony, Task 7)."""
from django.contrib.auth.models import User
from django.test import TestCase, override_settings

from library.models import Clip, Formation, Pose, PoseKind
from library.tests.test_validate import CLIP_DATA, FORMATION_DATA, POSE_DATA
from www import home
from www.models import Article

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

    def test_glowna_bez_kart_ma_link_do_lotow(self):
        html = self.client.get("/").content.decode()
        self.assertTrue('href="https://app.made4.pl/">Wszystkie loty 3D</a>' in html)
        self.assertFalse('class="pose rise' in html)
        self.assertFalse("poses__obj" in html)

    def test_glowna_pokazuje_karty_i_kadr(self):
        self.pose("a", "Neutral Belly", cover="covers/a.webp")
        html = self.client.get("/").content.decode()
        self.assertTrue('href="https://app.made4.pl/?pose=a"' in html)
        self.assertTrue('src="/media/covers/a.webp"' in html)

    def test_kadr_i_podswietlenie_z_pierwszej_karty_z_okladka(self):
        self.pose("a", "A")
        self.pose("b", "B", cover="covers/b.webp")
        html = self.client.get("/").content.decode()
        self.assertIn('class="pose rise is-on" href="https://app.made4.pl/?pose=b"', html)
        self.assertIn('id="pose-link" href="https://app.made4.pl/?pose=b"', html)
        self.assertNotIn('is-on" href="https://app.made4.pl/?pose=a"', html)

    def test_artykul_pod_osia(self):
        self.assertFalse('href="/artykuly/' in self.client.get("/").content.decode())
        Article.objects.create(
            title="Jak wyglądają zajęcia", slug="zajecia", offer="indywidualne", published=True
        )
        self.assertIn('href="/artykuly/zajecia/"', self.client.get("/").content.decode())
