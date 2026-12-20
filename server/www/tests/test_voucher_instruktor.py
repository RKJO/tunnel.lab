"""Instruktor z voucherami: swoje vouchery, swoje dane do przelewu, nieopłacony z generatora."""
from datetime import date

from django.contrib.auth.models import User
from django.core import mail
from django.test import TestCase, override_settings

from accounts.roles import role_of, set_role
from www.models import Payee, Voucher, months_later

NRB_M = "98 7654 3210 9876 5432 1098 7654"
GEN = "/admin/www/voucher/generate/"


def instructor(username="maciek", payee=True):
    user = User.objects.create_user(username, f"{username}@example.com", "x")
    set_role(user, "vouchers")
    if payee:
        Payee.objects.create(user=user, account_name="Maciej Nowak", account_number=NRB_M,
                             blik_phone="600 100 200")
    return User.objects.get(pk=user.pk)


@override_settings(EMAIL_HOST="smtp.example.com", SITE_URL="https://made4.pl")
class VoucherInstructorTests(TestCase):
    def test_rola_daje_generator_i_dane_do_przelewu(self):
        m = instructor()
        self.assertEqual(role_of(m), "vouchers")
        self.assertTrue(m.is_staff and not m.is_superuser)
        self.assertTrue(m.has_perm("www.add_voucher") and m.has_perm("www.change_payee"))
        self.assertFalse(m.has_perm("www.change_vouchershop"))

    def test_instruktor_widzi_tylko_swoje(self):
        m, r = instructor(), User.objects.create_superuser("rafal", "r@example.com", "x")
        mine = Voucher.objects.create(minutes=10, valid_until=date(2027, 12, 1), instructor=m)
        other = Voucher.objects.create(minutes=10, valid_until=date(2027, 12, 1), instructor=r)
        self.client.force_login(m)
        page = self.client.get("/admin/www/voucher/")
        self.assertContains(page, str(mine))
        self.assertNotContains(page, str(other))
        self.assertEqual(self.client.get(f"/admin/www/voucher/print/?ids={other.pk}").status_code,
                         404)
        self.client.force_login(r)
        self.assertContains(self.client.get("/admin/www/voucher/"), str(mine))

    def test_nieoplacony_z_generatora_idzie_z_danymi_instruktora(self):
        m = instructor()
        self.client.force_login(m)
        res = self.client.post(GEN, {
            "design": "f", "minutes": "15", "count": "1", "valid_until": "2027-12-18",
            "buyer_email": "klient@example.com", "buyer_name": "Jan Kowalski",
        })
        self.assertEqual(Voucher.objects.get().buyer_name, "Jan Kowalski")
        self.assertTrue(res.url.startswith("/admin/www/voucher/print/"))
        v = Voucher.objects.get()
        self.assertEqual((v.status, v.instructor, v.price), ("unpaid", m, 825))
        body = mail.outbox[0].body
        self.assertIn("Maciej Nowak", body)
        self.assertIn("98 7654 3210", body)
        self.assertIn("600 100 200", body)
        self.assertNotIn(v.code[:4], body)

    def test_nieoplacony_wymaga_danych_do_przelewu_i_ceny(self):
        self.client.force_login(instructor(payee=False))
        res = self.client.post(GEN, {
            "design": "f", "minutes": "15", "count": "2", "valid_until": "2027-12-18",
        })
        for msg in ("dane do przelewu",):
            self.assertContains(res, msg)
        self.assertFalse(Voucher.objects.exists())

    def test_nieoplacony_bez_maila_nic_nie_wysyla_i_daje_link(self):
        self.client.force_login(instructor())
        res = self.client.post(GEN, {
            "design": "f", "minutes": "15", "count": "1", "valid_until": "2027-12-18",
        }, follow=True)
        v = Voucher.objects.get()
        self.assertEqual(v.status, "unpaid")
        self.assertEqual(mail.outbox, [])
        self.assertContains(res, "https://made4.pl/voucher/zamowienie/")
        self.assertContains(self.client.get(f"/admin/www/voucher/{v.pk}/change/"),
                            "https://made4.pl/voucher/zamowienie/")

    def test_kilka_nieoplaconych_naraz_bez_maila(self):
        self.client.force_login(instructor())
        res = self.client.post(GEN, {
            "design": "f", "minutes": "15", "count": "4", "valid_until": "2027-12-18",
            "buyer_email": "klient@example.com",
        }, follow=True)
        self.assertEqual(Voucher.objects.filter(status="unpaid").count(), 4)
        self.assertEqual(mail.outbox, [])
        self.assertContains(res, "3300")
        self.assertContains(res, "Drukuj")

    def test_instruktor_kasuje_tylko_nieoplacone(self):
        m = instructor()
        unpaid = Voucher.objects.create(minutes=10, valid_until=date(2027, 12, 1), instructor=m,
                                        status="unpaid")
        sold = Voucher.objects.create(minutes=10, valid_until=date(2027, 12, 1), instructor=m)
        self.client.force_login(m)
        self.client.post(f"/admin/www/voucher/{unpaid.pk}/delete/", {"post": "yes"})
        res = self.client.post(f"/admin/www/voucher/{sold.pk}/delete/", {"post": "yes"})
        self.assertEqual(res.status_code, 403)
        self.assertEqual(list(Voucher.objects.all()), [sold])

    def test_oplacony_z_generatora_przypisany_wystawiajacemu(self):
        m = instructor()
        self.client.force_login(m)
        self.client.post(GEN, {"paid": "on", "design": "f", "minutes": "10", "count": "2",
                               "valid_until": "2027-12-18"})
        self.assertEqual(Voucher.objects.filter(instructor=m, status="active").count(), 2)

    def test_wplata_nie_skraca_dluzszej_waznosci(self):
        m = instructor()
        far, near = date(2030, 1, 1), date(2027, 1, 1)
        a = Voucher.objects.create(minutes=10, valid_until=far, instructor=m, status="unpaid",
                                   buyer_email="k@example.com")
        b = Voucher.objects.create(minutes=10, valid_until=near, instructor=m, status="unpaid",
                                   buyer_email="k@example.com")
        self.client.force_login(m)
        self.client.post("/admin/www/voucher/", {"action": "mark_paid",
                                                 "_selected_action": [a.pk, b.pk]})
        a.refresh_from_db()
        b.refresh_from_db()
        self.assertEqual(a.valid_until, far)
        self.assertEqual(b.valid_until, months_later(b.sold, 10))

    def test_instruktor_dodaje_tylko_swoje_dane_do_przelewu(self):
        m = instructor(payee=False)
        other = instructor("ola")
        self.client.force_login(m)
        self.client.post("/admin/www/payee/add/", {"account_name": "Maciek",
                                                    "account_number": NRB_M})
        self.assertEqual(Payee.objects.get(account_name="Maciek").user, m)
        self.assertNotContains(self.client.get("/admin/www/payee/"), other.payee.account_name)
        self.assertEqual(self.client.get("/admin/www/payee/add/").status_code, 403)

    def test_sklep_bez_danych_sprzedawcy_nie_sprzedaje(self):
        from www.models import VoucherShop

        m = instructor()
        VoucherShop.objects.create(enabled=True, seller=m)
        m.payee.delete()
        with self.settings(ROOT_URLCONF="config.urls_site", STUDIO_URL="https://app.made4.pl/"):
            self.assertEqual(self.client.get("/voucher/kup/").status_code, 404)
