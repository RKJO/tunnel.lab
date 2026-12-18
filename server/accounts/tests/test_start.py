"""Ekran po zalogowaniu: kafle zależą od roli, sam Lab to od razu przekierowanie."""
from django.contrib.auth.models import Permission, User
from django.core.cache import cache
from django.test import TestCase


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
