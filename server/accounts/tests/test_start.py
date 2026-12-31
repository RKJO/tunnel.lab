"""Ekran po zalogowaniu: kafle zależą od roli, sam Lab to od razu przekierowanie."""
from django.contrib.auth.models import Permission, User
from django.core.cache import cache
from django.test import TestCase

from www.models import Inquiry


class StartTests(TestCase):
    def setUp(self):
        cache.clear()  # licznik nieudanych logowań z innych testów dałby 429

    def test_logowanie_haslem_prowadzi_na_ekran_wyboru(self):
        User.objects.create_superuser("rafal", "r@example.com", "haslo-testowe-1")
        res = self.client.post("/login/", {"username": "rafal", "password": "haslo-testowe-1"})
        self.assertRedirects(res, "/start/", fetch_redirect_response=False)

    def test_admin_widzi_lab_i_vouchery(self):
        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))
        res = self.client.get("/start/")
        self.assertContains(res, "Lab")
        self.assertContains(res, "/admin/www/voucher/generate/")

    def test_kafle_przed_sprawami(self):
        Inquiry.objects.create(name="Kuba", phone="600100200")
        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))
        res = self.client.get("/start/")
        self.assertEqual([t["title"] for t in res.context["tiles"]],
                         ["Lab", "Rolki", "Dokumentacja"])
        self.assertContains(res, "1 sprawa czeka")
        self.assertNotContains(res, "Kuba")  # sama sprawa dopiero w „Dziś”
        for path in ("/start/social/", "/start/dzis/", "/start/szkice/"):
            self.assertContains(res, f'href="{path}"')
            self.assertEqual(self.client.get(path).status_code, 200, path)

    def test_stary_adres_sprawy_prowadzi_do_dzis(self):
        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))
        self.assertRedirects(self.client.get("/start/?co=v12"), "/start/dzis/?co=v12",
                             fetch_redirect_response=False)

    def test_szkice_wgrywa_tylko_admin(self):
        self.assertTrue(self.client.get("/start/szkice/")["Location"].startswith("/login/"))
        self.client.force_login(User.objects.create_user("ola", "o@example.com", "x"))
        self.assertEqual(self.client.get("/start/szkice/").status_code, 403)

    def test_dzis_wymaga_logowania(self):
        self.assertTrue(self.client.get("/start/dzis/")["Location"].startswith("/login/"))

    def test_instruktor_bez_uprawnien_od_razu_w_labie(self):
        self.client.force_login(User.objects.create_user("ola", "o@example.com", "x"))
        self.assertRedirects(self.client.get("/start/"), "/", fetch_redirect_response=False)

    def test_redaktor_z_uprawnieniem_do_voucherow_widzi_generator(self):
        user = User.objects.create_user("ed", "e@example.com", "x", is_staff=True)
        user.user_permissions.add(Permission.objects.get(codename="add_voucher"))
        self.client.force_login(user)
        self.assertContains(self.client.get("/start/"), "/admin/www/voucher/generate/")

    def test_niezalogowany_na_logowanie(self):
        res = self.client.get("/start/")
        self.assertEqual(res.status_code, 302)
        self.assertTrue(res["Location"].startswith("/login/"))

    def test_logowanie_do_admina_prowadzi_na_start(self):
        User.objects.create_superuser("rafal", "r@example.com", "haslo-testowe-1")
        login = {"username": "rafal", "password": "haslo-testowe-1"}
        res = self.client.post("/admin/login/?next=/admin/", {**login, "next": "/admin/"})
        self.assertRedirects(res, "/start/", fetch_redirect_response=False)
        # Konkretny adres panelu zostaje.
        self.client.logout()
        res = self.client.post("/admin/login/", {**login, "next": "/admin/www/voucher/"})
        self.assertRedirects(res, "/admin/www/voucher/", fetch_redirect_response=False)

    def test_admin_ma_zakladke_start_i_vouchery(self):
        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))
        res = self.client.get("/admin/")
        self.assertContains(res, 'href="/start/"')
        self.assertContains(res, "/admin/www/voucher/")
        self.assertContains(self.client.get("/start/"), 'href="/admin/"')
