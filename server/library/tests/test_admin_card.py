from django.contrib.admin.models import CHANGE, LogEntry
from django.contrib.auth.models import Permission, User
from django.test import TestCase
from django.utils import translation

from library.models import Pose
from library.tests.test_validate import POSE_DATA


class PoseCardTest(TestCase):
    def setUp(self):
        self.boss = User.objects.create_superuser("boss", "boss@example.com", "x")
        self.pose = Pose.objects.create(
            slug="ala-ma", name="Ala ma", category="sit", data=POSE_DATA, author=self.boss
        )
        self.url = f"/admin/library/pose/{self.pose.pk}/card/"

    def test_card_shows_the_pose(self):
        self.client.force_login(self.boss)
        self.assertContains(self.client.get(self.url), "Ala ma")

    def test_post_saves_quick_fields(self):
        self.client.force_login(self.boss)
        res = self.client.post(self.url, {"locked": "on", "home_order": "0", "player_wind": "35"})
        self.assertEqual(res.status_code, 200)
        self.pose.refresh_from_db()
        self.assertTrue(self.pose.locked)
        self.assertFalse(self.pose.published)

    def test_view_only_staff_cannot_post(self):
        viewer = User.objects.create_user("view", password="x", is_staff=True)
        viewer.user_permissions.add(Permission.objects.get(codename="view_pose"))
        self.client.force_login(viewer)
        self.assertEqual(self.client.get(self.url).status_code, 200)
        self.assertEqual(self.client.post(self.url, {"locked": "on"}).status_code, 403)
        self.pose.refresh_from_db()
        self.assertFalse(self.pose.locked)

    def test_missing_pose_is_404(self):
        self.client.force_login(self.boss)
        self.assertEqual(self.client.get("/admin/library/pose/999999/card/").status_code, 404)

    def test_lock_action(self):
        self.client.force_login(self.boss)
        self.client.post(
            "/admin/library/pose/", {"action": "lock", "_selected_action": [self.pose.pk]}
        )
        self.pose.refresh_from_db()
        self.assertTrue(self.pose.locked)

    def test_changelist_has_card_pane_and_one_kind_column(self):
        self.client.force_login(self.boss)
        res = self.client.get("/admin/library/pose/")
        self.assertContains(res, 'id="card"')
        self.assertContains(res, 'class="slug"')
        self.assertNotContains(res, "column-orientation")

    def test_lock_icon_is_markup_not_text(self):
        self.pose.locked = True
        self.pose.save()
        self.client.force_login(self.boss)
        res = self.client.get("/admin/library/pose/")
        self.assertContains(res, '<span class="lock"><svg')
        self.assertNotContains(res, "&lt;svg")

    def test_lock_actions_leave_history_only_for_changed_poses(self):
        other = Pose.objects.create(
            slug="kot", name="Kot", category="sit", data=POSE_DATA, author=self.boss, locked=True
        )
        self.client.force_login(self.boss)
        selected = [self.pose.pk, other.pk]
        self.client.post("/admin/library/pose/", {"action": "lock", "_selected_action": selected})
        self.client.post("/admin/library/pose/", {"action": "unlock", "_selected_action": selected})
        entries = LogEntry.objects.filter(action_flag=CHANGE).order_by("pk")
        # Zablokowana już „Kot” nie dostaje wpisu przy blokowaniu; odblokowanie zmienia obie.
        self.assertEqual(
            [int(e.object_id) for e in entries], [self.pose.pk, self.pose.pk, other.pk]
        )
        # Polska historia, także dla wpisów karty (te same etykiety pól).
        with translation.override("pl"):
            self.assertIn("Zablokowana przed usunięciem", entries[0].get_change_message())
