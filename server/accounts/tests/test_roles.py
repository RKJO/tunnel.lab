from django.contrib.auth.models import Group, User
from django.core.exceptions import ValidationError
from django.test import TestCase

from accounts.roles import LIBRARY_EDITOR, role_of, set_role


class RolesTest(TestCase):
    def test_editor_group_has_every_library_permission(self):
        group = Group.objects.get(name=LIBRARY_EDITOR)
        # 6 modeli biblioteki × view/add/change/delete.
        self.assertEqual(group.permissions.filter(content_type__app_label="library").count(), 24)

    def test_role_round_trip(self):
        ala = User.objects.create_user("ala")
        self.assertEqual(role_of(ala), "instructor")
        set_role(ala, "editor")
        ala.refresh_from_db()
        self.assertEqual(role_of(ala), "editor")
        self.assertTrue(ala.is_staff)
        set_role(ala, "instructor")
        ala.refresh_from_db()
        self.assertFalse(ala.is_staff)
        self.assertFalse(ala.groups.exists())

    def test_last_admin_keeps_the_role(self):
        boss = User.objects.create_superuser("boss", "boss@example.com", "x")
        with self.assertRaises(ValidationError):
            set_role(boss, "editor")
        boss.refresh_from_db()
        self.assertTrue(boss.is_superuser)

    def test_editor_sees_only_library(self):
        ed = User.objects.create_user("ed", password="x")
        set_role(ed, "editor")
        self.client.force_login(ed)
        self.assertEqual(
            [t["app_label"] for t in self.client.get("/admin/").context["app_list"]], ["library"]
        )
        self.assertEqual(self.client.get("/admin/auth/user/").status_code, 403)
