import re

from django.contrib.auth.models import Permission, User
from django.test import TestCase

from accounts.roles import role_of, set_role


class UserCardTest(TestCase):
    def setUp(self):
        self.boss = User.objects.create_superuser("boss", "boss@example.com", "x")
        self.ala = User.objects.create_user("ala", password="x")
        self.client.force_login(self.boss)

    def test_list_shows_roles(self):
        res = self.client.get("/admin/auth/user/")
        self.assertContains(res, "Instruktor")
        self.assertContains(res, 'id="card"')

    def test_card_changes_role(self):
        res = self.client.post(
            f"/admin/auth/user/{self.ala.pk}/card/", {"role": "editor", "is_active": "on"}
        )
        self.assertEqual(res.status_code, 200)
        self.ala.refresh_from_db()
        self.assertEqual(role_of(self.ala), "editor")

    def test_last_admin_cannot_demote_self(self):
        res = self.client.post(
            f"/admin/auth/user/{self.boss.pk}/card/", {"role": "instructor", "is_active": "on"}
        )
        self.assertContains(res, "Ostatni admin nie może stracić roli Admin.")
        self.boss.refresh_from_db()
        self.assertTrue(self.boss.is_superuser)

    def test_saving_unchanged_card_keeps_custom_staff(self):
        # Personel z własnymi uprawnieniami (bez grupy redaktora) nie traci wejścia po „Zapisz”.
        staff = User.objects.create_user("st", password="x", is_staff=True)
        staff.user_permissions.add(Permission.objects.get(codename="view_pose"))
        url = f"/admin/auth/user/{staff.pk}/card/"
        shown = re.search(r'<option value="(\w+)" selected>', self.client.get(url).text).group(1)
        # Zapis bez zmian = odesłanie tego, co pokazuje karta.
        res = self.client.post(url, {"role": shown, "is_active": "on"})
        self.assertEqual(res.status_code, 200)
        staff.refresh_from_db()
        self.assertTrue(staff.is_staff)

    def test_last_admin_cannot_lock_self_out(self):
        res = self.client.post(f"/admin/auth/user/{self.boss.pk}/card/", {"role": "admin"})
        self.assertContains(res, "Ostatniego admina nie można wyłączyć.")
        self.boss.refresh_from_db()
        self.assertTrue(self.boss.is_active)

    def test_editor_cannot_open_user_card(self):
        ed = User.objects.create_user("ed", password="x")
        set_role(ed, "editor")
        self.client.force_login(ed)
        self.assertEqual(self.client.get(f"/admin/auth/user/{self.ala.pk}/card/").status_code, 403)
