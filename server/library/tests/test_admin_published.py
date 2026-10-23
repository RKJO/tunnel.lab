from django.contrib import admin
from django.contrib.auth.models import User
from django.test import TestCase

from library.models import Clip, Formation, Sequence
from library.tests.test_validate import CLIP_DATA


class PublishedOnListTest(TestCase):
    """„Widoczne dla oglądającego” zaznacza się wprost na liście, bez formularza z JSON-em."""

    def setUp(self):
        self.boss = User.objects.create_superuser("boss", "boss@example.com", "x")
        self.clip = Clip.objects.create(
            slug="carving", label="Carving", data=CLIP_DATA, author=self.boss
        )

    def test_checkbox_on_the_list_shows_the_track_to_a_visitor(self):
        self.assertEqual(self.client.get("/api/clips/").json(), [])
        self.client.force_login(self.boss)
        self.client.post("/admin/library/clip/", {
            "form-TOTAL_FORMS": "1",
            "form-INITIAL_FORMS": "1",
            "form-0-id": self.clip.pk,
            "form-0-published": "on",
            "form-0-home_order": "0",
            "_save": "Save",
        })
        self.client.logout()
        self.assertEqual([c["slug"] for c in self.client.get("/api/clips/").json()], ["carving"])

    def test_tracks_figures_and_sequences_all_have_it(self):
        for model in (Clip, Formation, Sequence):
            with self.subTest(model=model.__name__):
                editable = admin.site._registry[model].list_editable
                for field in ("published", "on_home", "home_order"):
                    self.assertIn(field, editable)

    def test_pose_card_has_home_fields(self):
        from library.admin import PoseCardForm

        self.assertEqual(
            PoseCardForm._meta.fields, ("kind", "locked", "published", "on_home", "home_order")
        )
