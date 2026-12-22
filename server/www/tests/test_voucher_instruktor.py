"""Instruktor z voucherami: swoje vouchery, ich aktywacja i sprawdzanie, wpłaty na konto sklepu."""
from datetime import date, timedelta

from django.contrib.auth.models import User
from django.core import mail
from django.test import TestCase, override_settings
from django.utils import timezone

from accounts.roles import role_of, set_role
from www.models import Payee, Voucher, VoucherShop
from www.sklep import order_path
from www.tests.test_voucher_sklep import SITE, seller

NRB_M = "98 7654 3210 9876 5432 1098 7654"
GEN = "/admin/www/voucher/generate/"
CHECK = "/admin/www/voucher/check/"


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

    def test_nieaktywny_z_generatora_idzie_z_kontem_sprzedawcy(self):
        m = instructor()
        VoucherShop.objects.create(seller=seller())  # sklep wyłączony, konto i tak jego
        self.client.force_login(m)
        res = self.client.post(GEN, {
            "design": "f", "minutes": "15", "count": "1", "valid_until": "2027-12-18",
            "buyer_email": "klient@example.com", "buyer_name": "Jan Kowalski",
        })
        self.assertTrue(res.url.startswith("/admin/www/voucher/print/"))
        v = Voucher.objects.get()
        self.assertEqual((v.status, v.instructor, v.price), ("unpaid", m, 825))
        self.assertEqual(v.buyer_name, "Jan Kowalski")
        body = mail.outbox[0].body
        self.assertIn("Rafał Jóźwiak", body)
        self.assertIn("12 3456 7890", body)
        self.assertNotIn("Maciej Nowak", body)
        self.assertNotIn(v.code[:4], body)
        with SITE:
            page = self.client.get(order_path(v))
        self.assertContains(page, "12 3456 7890")
        self.assertNotContains(page, "Maciej Nowak")

    def test_bez_sprzedawcy_generator_dziala_ale_nie_wysyla_konta(self):
        """Produkcja po wdrożeniu: sklep wyłączony, sprzedawca nieustawiony."""
        self.client.force_login(instructor())
        res = self.client.post(GEN, {
            "design": "f", "minutes": "15", "count": "1", "valid_until": "2027-12-18",
            "buyer_email": "klient@example.com",
        }, follow=True)
        self.assertContains(res, "nie ma sprzedawcy")
        self.assertEqual(mail.outbox, [])
        with SITE:
            page = self.client.get(order_path(Voucher.objects.get()))
        self.assertContains(page, "a podam numer konta")
        self.assertNotContains(page, "Maciej Nowak")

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
        self.client.post(GEN, {"active": "on", "design": "f", "minutes": "10", "count": "2",
                               "valid_until": "2027-12-18"})
        self.assertEqual(Voucher.objects.filter(instructor=m, status="active").count(), 2)

    def test_aktywuje_swoje_i_nie_przesuwa_waznosci(self):
        m, until = instructor(), date(2027, 1, 1)
        data = {"minutes": 10, "valid_until": until, "status": "unpaid",
                "buyer_email": "k@example.com"}
        mine, other = Voucher.objects.create(instructor=m, **data), Voucher.objects.create(**data)
        self.client.force_login(m)
        self.client.post("/admin/www/voucher/", {"action": "activate",
                                                 "_selected_action": [mine.pk, other.pk]})
        mine.refresh_from_db()
        other.refresh_from_db()
        self.assertEqual((mine.status, mine.valid_until), ("active", until))
        self.assertEqual(other.status, "unpaid")
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn(str(mine), mail.outbox[0].body)

    def test_inny_stan_niz_aktywny_nie_aktywuje(self):
        m = instructor()
        v = Voucher.objects.create(minutes=10, instructor=m, buyer_email="k@example.com")
        self.client.force_login(m)
        for status in ("cancelled", "booked", "used"):
            Voucher.objects.update(status="unpaid")
            self.client.post("/admin/www/voucher/", {
                "form-TOTAL_FORMS": "1", "form-INITIAL_FORMS": "1",
                "form-0-id": str(v.pk), "form-0-status": status, "_save": "Zapisz",
            })
            v.refresh_from_db()
            self.assertEqual((v.status, mail.outbox), (status, []))

    def test_po_terminie_nie_ma_czego_kliknac(self):
        m = instructor()
        Voucher.objects.create(code="K7MX42QH", minutes=10, instructor=m,
                               valid_until=timezone.localdate() - timedelta(days=1))
        self.client.force_login(m)
        page = self.client.post(CHECK, {"code": "K7MX-42QH", "status": "booked"}, follow=True)
        self.assertContains(page, "termin minął")
        self.assertNotContains(page, 'name="status"')

    def test_sprawdz_voucher_z_kartki(self):
        m = instructor()
        v = Voucher.objects.create(code="K7MX42QH", minutes=10, instructor=m, status="unpaid",
                                   buyer_email="k@example.com")
        self.client.force_login(m)
        page = self.client.get(CHECK, {"code": " k7mx-42qh "})
        self.assertContains(page, "nieaktywny")
        self.assertContains(page, 'value="K7MX-42QH"')
        self.assertNotContains(page, 'name="status"')
        Voucher.objects.update(status="active")
        self.assertContains(self.client.get(CHECK, {"code": "K7MX-42QH"}), 'name="status"', 2)
        for status in ("booked", "used", "active"):  # z „wykorzystany” nie ma powrotu
            res = self.client.post(CHECK, {"code": "K7MX-42QH", "status": status}, follow=True)
        self.assertContains(res, "wykorzystany")
        v.refresh_from_db()
        self.assertEqual(v.status, "used")
        self.assertContains(self.client.get(CHECK, {"code": "ZZZZ-ZZZZ"}), "Nie ma vouchera")

    def test_cudzy_voucher_pokazuje_sam_stan(self):
        v = Voucher.objects.create(code="K7MX42QH", minutes=10, buyer_email="k@example.com",
                                   buyer_name="Jan Kowalski", recipient="Ola", note="gotówka")
        self.client.force_login(instructor())
        page = self.client.get(CHECK, {"code": "K7MX-42QH"})
        self.assertContains(page, "aktywny")
        for secret in ("k@example.com", "Jan Kowalski", "Ola", "gotówka", 'name="status"',
                       f"/voucher/{v.pk}/"):
            self.assertNotContains(page, secret)
        self.client.post(CHECK, {"code": "K7MX-42QH", "status": "used"})
        v.refresh_from_db()
        self.assertEqual(v.status, "active")

    def test_lista_znajduje_kod_z_myslnikiem(self):
        m = instructor()
        Voucher.objects.create(code="K7MX42QH", minutes=10, instructor=m)
        Voucher.objects.create(code="ZZZZ2222", minutes=10, instructor=m, buyer_name="Jan Nowak")
        self.client.force_login(m)
        for q, code in (("k7mx-42qh", "K7MX-42QH"), ("Jan Nowak", "ZZZZ-2222")):
            page = self.client.get("/admin/www/voucher/", {"q": q})
            self.assertEqual([str(v) for v in page.context["cl"].result_list], [code])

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
        m = instructor()
        VoucherShop.objects.create(enabled=True, seller=m)
        m.payee.delete()
        with self.settings(ROOT_URLCONF="config.urls_site", STUDIO_URL="https://app.made4.pl/"):
            self.assertEqual(self.client.get("/voucher/kup/").status_code, 404)
