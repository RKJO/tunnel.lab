from django.contrib.auth.models import User
from django.test import TestCase


class AdminTabsTest(TestCase):
    def setUp(self):
        self.boss = User.objects.create_superuser("boss", "boss@example.com", "haslo")
        self.client.force_login(self.boss)

    def test_index_groups_apps_into_tabs(self):
        tabs = self.client.get("/admin/").context["app_list"]
        self.assertEqual([t["app_label"] for t in tabs], ["library", "www", "people"])
        self.assertEqual(
            [m["object_name"] for m in tabs[0]["models"]],
            [
                "Pose", "PoseKind", "Clip", "Formation", "Sequence", "Pool", "Discipline",
                "PlayerSettings",
            ],
        )
        site = [m["object_name"] for m in tabs[1]["models"]]
        self.assertEqual(site[:2], ["Voucher", "VoucherShop"])
        names = [m["object_name"] for m in tabs[2]["models"]]
        self.assertEqual(names[:3], ["User", "TokenProxy", "Group"])
        self.assertEqual(tabs[0]["models"][0]["count"], 0)

    def test_tab_follows_the_page(self):
        self.assertEqual(self.client.get("/admin/auth/user/").context["admin_tab"], "people")
        self.assertEqual(self.client.get("/admin/library/pose/").context["admin_tab"], "library")

    def test_single_app_page_still_works(self):
        self.assertEqual(self.client.get("/admin/auth/").status_code, 200)

    def test_header_has_tabs_and_language_switch(self):
        res = self.client.get("/admin/library/pose/")
        self.assertContains(res, 'class="tabs__tab tabs__tab--on"')
        self.assertContains(res, 'action="/admin/i18n/setlang/"')
        self.assertContains(res, "tunnel/admin.css")
        self.assertNotContains(res, "dark_mode.css")
