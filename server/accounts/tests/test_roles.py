from unittest import mock

from django.contrib.auth.models import Group, User
from django.core.exceptions import ValidationError
from django.db import DatabaseError
from django.test import TestCase

from accounts.roles import LIBRARY_EDITOR, role_of, set_role


class RolesTest(TestCase):
    def test_editor_group_has_every_library_permission(self):
        group = Group.objects.get(name=LIBRARY_EDITOR)
        # 7 modeli biblioteki × view/add/change/delete (Pula od etapu B, accounts/0002).
        self.assertEqual(group.permissions.filter(content_type__app_label="library").count(), 28)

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

    def test_inactive_admin_does_not_count(self):
        boss = User.objects.create_superuser("boss", "boss@example.com", "x")
        User.objects.create_superuser("old", "old@example.com", "x", is_active=False)
        with self.assertRaises(ValidationError):
            set_role(boss, "editor")

    def test_custom_staff_is_its_own_role(self):
        self.assertEqual(role_of(User.objects.create_user("st", is_staff=True)), "staff")

    def test_editor_sees_only_library(self):
        ed = User.objects.create_user("ed", password="x")
        set_role(ed, "editor")
        self.client.force_login(ed)
        self.assertEqual(
            [t["app_label"] for t in self.client.get("/admin/").context["app_list"]], ["library"]
        )
        self.assertEqual(self.client.get("/admin/auth/user/").status_code, 403)

    def test_missing_editor_group_is_recreated(self):
        # Grupę da się skasować w zakładce Uprawnienia; wcześniej każda zmiana roli dawała 500.
        Group.objects.filter(name=LIBRARY_EDITOR).delete()
        ala = User.objects.create_user("ala")
        set_role(ala, "editor")
        group = ala.groups.get()
        self.assertEqual(group.name, LIBRARY_EDITOR)
        self.assertTrue(group.permissions.filter(codename="change_pose").exists())

    def test_failed_group_write_rolls_back_flags(self):
        ala = User.objects.create_user("ala")
        with mock.patch.object(User, "groups") as groups:
            groups.add.side_effect = DatabaseError("boom")
            with self.assertRaises(DatabaseError):
                set_role(ala, "editor")
        ala.refresh_from_db()
        self.assertFalse(ala.is_staff)
