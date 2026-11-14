"""
Publikacja ciągnie zależności (plan strony, D11): oglądający nie dostaje pustej Figury. Wyjątek:
Tor publikuje się tylko na opublikowanych Pozycjach i chowa się razem z nimi (właściciel 25.10);
tak samo Figura z Torem i Sekwencja z Figurą.
"""
from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from django.test import TestCase

from library.models import Clip, Formation, Pose, Sequence
from library.tests.test_validate import CLIP_DATA, FORMATION_DATA, POSE_DATA

CLIP_WITH_POSE = {**CLIP_DATA, "waypoints": [{**CLIP_DATA["waypoints"][0], "poseId": "sit-fly"}]}


class PublishCascadeTests(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", password="x")
        self.pose = Pose.objects.create(
            slug="sit-fly", name="Sit fly", category="sit", data=POSE_DATA, author=self.alice
        )
        self.other = Pose.objects.create(
            slug="other", name="Other", category="sit", data=POSE_DATA, author=self.alice
        )
        self.clip = Clip.objects.create(
            slug="carving", label="Carving", data=CLIP_WITH_POSE, author=self.alice
        )
        self.figure = Formation.objects.create(
            slug="duo", label="Duo", data=FORMATION_DATA, author=self.alice
        )

    def published(self, *records):
        return [type(r).objects.get(pk=r.pk).published for r in records]

    def publish(self, record):
        record.published = True
        record.save()

    def test_tor_na_nieopublikowanej_pozycji_sie_nie_publikuje(self):
        message = "Najpierw opublikuj Pozycje tego Toru: Sit fly."
        with self.assertRaisesMessage(ValidationError, message):
            self.publish(self.clip)
        self.assertEqual(self.published(self.clip, self.pose), [False, False])

    def test_tor_na_opublikowanej_pozycji_sie_publikuje(self):
        self.publish(self.pose)
        self.publish(self.clip)
        self.assertEqual(self.published(self.clip, self.other), [True, False])

    def test_cofniecie_publikacji_pozycji_chowa_jej_tory(self):
        self.publish(self.pose)
        self.publish(self.clip)
        elsewhere = Clip.objects.create(
            slug="free", label="Free", data=CLIP_DATA, author=self.alice, published=True
        )
        self.pose.published = False
        self.pose.save()
        self.assertEqual(self.published(self.clip, elsewhere), [False, True])

    def sequence(self, slug="speed", figure="duo", **fields):
        return Sequence.objects.create(
            slug=slug, label=slug, author=self.alice, **fields,
            data={"id": slug, "count": 2, "steps": [{"figure": figure, "pinned": True}]},
        )

    def test_cofniecie_publikacji_toru_chowa_figury_i_ich_sekwencje(self):
        self.publish(self.pose)
        sequence = self.sequence()
        self.publish(sequence)
        free = Clip.objects.create(
            slug="free", label="Free", data=CLIP_DATA, author=self.alice, published=True
        )
        elsewhere = Formation.objects.create(
            slug="solo", label="Solo", author=self.alice, published=True,
            data={**FORMATION_DATA, "id": "solo", "count": 1,
                  "flyers": [{"clipId": "free", "offset": {"x": 0, "z": 0}}]},
        )
        self.clip.published = False
        self.clip.save()
        self.assertEqual(
            self.published(self.figure, sequence, free, elsewhere), [False, False, True, True]
        )

    def test_cofniecie_publikacji_figury_chowa_jej_sekwencje(self):
        self.publish(self.pose)
        using = self.sequence()
        self.publish(using)
        other = Formation.objects.create(
            slug="duo-2", label="Duo 2", data=FORMATION_DATA, author=self.alice
        )
        self.publish(other)
        apart = self.sequence(slug="apart", figure="duo-2", published=True)
        self.figure.published = False
        self.figure.save()
        self.assertEqual(self.published(using, apart, self.clip), [False, True, True])

    def test_cofniecie_publikacji_pozycji_chowa_cala_galaz(self):
        self.publish(self.pose)
        sequence = self.sequence()
        self.publish(sequence)
        self.pose.published = False
        self.pose.save()
        self.assertEqual(self.published(self.clip, self.figure, sequence), [False, False, False])

    def test_publikacja_figury_publikuje_tory(self):
        self.publish(self.pose)
        self.publish(self.figure)
        self.assertEqual(self.published(self.clip, self.other), [True, False])

    def test_figura_z_torem_na_ukrytej_pozycji_nie_zapisuje_nic(self):
        with self.assertRaises(ValidationError):
            self.publish(self.figure)
        self.assertEqual(self.published(self.figure, self.clip), [False, False])

    def test_publikacja_sekwencji_publikuje_figury_i_lokalne_pozycje(self):
        local = {**CLIP_DATA, "waypoints": [{**CLIP_DATA["waypoints"][0], "poseId": "other"}]}
        sequence = Sequence.objects.create(
            slug="speed", label="Speed", author=self.alice,
            data={"id": "speed", "count": 2, "steps": [
                {"figure": "duo", "pinned": True, "local": {"0": local}},
            ]},
        )
        self.publish(self.pose)
        self.publish(sequence)
        self.assertEqual(
            self.published(self.figure, self.clip, self.pose, self.other), [True, True, True, True]
        )

    def test_cofniecie_publikacji_nie_rusza_zaleznosci(self):
        self.publish(self.pose)
        self.publish(self.figure)
        self.figure.published = False
        self.figure.save()
        self.assertEqual(self.published(self.figure, self.clip, self.pose), [False, True, True])

    def test_brakujaca_zaleznosc_nie_wywraca_zapisu(self):
        ghost = {**CLIP_DATA, "waypoints": [{**CLIP_DATA["waypoints"][0], "poseId": "nie-ma"}]}
        clip = Clip.objects.create(slug="ghost", label="Ghost", data=ghost, author=self.alice)
        self.publish(clip)
        self.assertEqual(self.published(clip), [True])

    def test_zapis_nieopublikowanego_nic_nie_publikuje(self):
        self.figure.label = "Duo 2"
        self.figure.save()
        self.assertEqual(self.published(self.clip, self.pose), [False, False])

    def test_kolejny_zapis_nie_wraca_cofnietej_publikacji(self):
        self.publish(self.pose)
        self.publish(self.figure)
        Clip.objects.filter(pk=self.clip.pk).update(published=False)
        self.figure.label = "Duo 2"
        self.figure.save()
        self.assertEqual(self.published(self.clip), [False])


class PublishRuleResponsesTests(TestCase):
    """Zasada publikacji Toru w API (400 z polem) i w adminie (błąd na liście, nie 500)."""

    def setUp(self):
        self.boss = User.objects.create_superuser("boss", "boss@example.com", "x")
        Pose.objects.create(
            slug="sit-fly", name="Sit fly", category="sit", data=POSE_DATA, author=self.boss
        )
        self.clip = Clip.objects.create(
            slug="carving", label="Carving", data=CLIP_WITH_POSE, author=self.boss
        )
        self.client.force_login(self.boss)

    def test_api_odpowiada_400(self):
        res = self.client.patch(
            "/api/clips/carving/", {"published": True}, content_type="application/json"
        )
        self.assertEqual(res.status_code, 400)
        self.assertEqual(
            res.json(), {"published": ["Najpierw opublikuj Pozycje tego Toru: Sit fly."]}
        )

    def test_admin_pokazuje_blad_na_liscie(self):
        res = self.client.post("/admin/library/clip/", {
            "form-TOTAL_FORMS": "1",
            "form-INITIAL_FORMS": "1",
            "form-0-id": self.clip.pk,
            "form-0-published": "on",
            "form-0-home_order": "0",
            "_save": "Save",
        })
        self.assertContains(res, "Najpierw opublikuj Pozycje tego Toru: Sit fly.")
        self.assertFalse(Clip.objects.get().published)

    def test_admin_sekwencji_pokazuje_blad_zamiast_500(self):
        Formation.objects.create(slug="duo", label="Duo", data=FORMATION_DATA, author=self.boss)
        sequence = Sequence.objects.create(
            slug="speed", label="Speed", author=self.boss,
            data={"id": "speed", "count": 2, "steps": [{"figure": "duo", "pinned": True}]},
        )
        res = self.client.post("/admin/library/sequence/", {
            "form-TOTAL_FORMS": "1",
            "form-INITIAL_FORMS": "1",
            "form-0-id": sequence.pk,
            "form-0-published": "on",
            "form-0-home_order": "0",
            "_save": "Save",
        })
        self.assertContains(res, "Najpierw opublikuj Pozycje tego Toru: Sit fly.")
        self.assertFalse(Sequence.objects.get().published)
