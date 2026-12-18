"""Cel QR z vouchera (`/v/KOD`) i regulamin voucherów."""
from datetime import date, timedelta

from django.core.exceptions import ValidationError
from django.test import TestCase, override_settings

from www.models import Voucher

SITE = override_settings(ROOT_URLCONF="config.urls_site", STUDIO_URL="https://app.made4.pl/")


@SITE
class VoucherPageTests(TestCase):
    def setUp(self):
        self.v = Voucher.objects.create(
            code="test-2345", minutes=15, valid_until=date.today() + timedelta(days=300)
        )

    def test_kod_zapisany_bez_myslnika_wielkimi(self):
        self.assertEqual(self.v.code, "TEST2345")
        self.assertEqual(str(self.v), "TEST-2345")

    def test_adres_z_qr_bez_ukosnika_i_z_myslnikiem(self):
        for url in ("/v/TEST2345", "/v/test-2345/"):
            res = self.client.get(url)
            self.assertContains(res, "15 minut w tunelu z coachem")
            self.assertContains(res, '<meta name="robots" content="noindex">')
            self.assertContains(res, "Dzie%C5%84%20dobry%2C%20mam%20voucher%20Made4%20TEST-2345")

    def test_nieznany_kod_404_nigdy_wazny(self):
        res = self.client.get("/v/ZZZZZZZZ")
        self.assertContains(res, "Nie znamy tego kodu", status_code=404)
        self.assertNotContains(res, "ważny do", status_code=404)

    def test_wykorzystany_i_po_terminie(self):
        self.v.status = Voucher.Status.USED
        self.v.save()
        self.assertContains(self.client.get("/v/TEST2345"), "już wykorzystany")
        self.v.status = Voucher.Status.ACTIVE
        self.v.valid_until = date.today() - timedelta(days=1)
        self.v.save()
        self.assertContains(self.client.get("/v/TEST2345"), "Termin vouchera minął")

    def test_umowiony_po_dacie_waznosci_nie_minal(self):
        self.v.status = Voucher.Status.BOOKED
        self.v.valid_until = date.today() - timedelta(days=1)
        self.v.save()
        res = self.client.get("/v/TEST2345")
        self.assertNotContains(res, "Termin vouchera minął")
        self.assertEqual(res["Cache-Control"].count("no-store"), 1)

    def test_kod_w_adminie_z_myslnikiem_tak_inny_nie(self):
        ok = Voucher(code="abcd-6789", minutes=10, valid_until=date.today())
        ok.full_clean()
        self.assertEqual(ok.code, "ABCD6789")
        with self.assertRaises(ValidationError):
            Voucher(code="ABCD67891", minutes=10, valid_until=date.today()).full_clean()

    def test_regulamin(self):
        self.assertContains(self.client.get("/voucher/regulamin/"), "Regulamin voucherów")


class VoucherAdminTests(TestCase):
    """Generator w adminie: kody w bazie od razu, strona A4 z kartą wybranego wzoru."""

    def setUp(self):
        from django.contrib.auth.models import User

        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))

    def test_generuje_kody_i_strone_do_druku(self):
        res = self.client.post("/admin/www/voucher/generate/", {
            "design": "choinka", "minutes": "10", "count": "4",
            "valid_until": "2027-12-18", "buyer_email": "klient@example.com",
        })
        vouchers = list(Voucher.objects.order_by("pk"))
        self.assertEqual(len(vouchers), 4)
        self.assertEqual(len({v.code for v in vouchers}), 4)
        self.assertTrue(all(v.design == "choinka" and v.minutes == 10 for v in vouchers))
        ids = ",".join(str(v.pk) for v in vouchers)
        self.assertRedirects(res, f"/admin/www/voucher/print/?ids={ids}")
        page = self.client.get(res["Location"])
        for v in vouchers:
            self.assertContains(page, f'data-code-for="{v.code}"')
        self.assertContains(page, "18.12.2027")
        self.assertContains(page, "10 minut w tunelu")
        self.assertContains(page, "www/voucher/qrcode.min.js")

    def test_data_w_przeszlosci_odrzucona(self):
        res = self.client.post("/admin/www/voucher/generate/", {
            "design": "f", "minutes": "15", "count": "1", "valid_until": "2020-01-01",
        })
        self.assertEqual(res.status_code, 200)
        self.assertFalse(Voucher.objects.exists())

    def test_kazdy_wzor_sie_renderuje(self):
        for design in Voucher.Design.values:
            v = Voucher.objects.create(minutes=15, valid_until=date(2027, 12, 18), design=design)
            page = self.client.get(f"/admin/www/voucher/print/?ids={v.pk}")
            self.assertContains(page, f'data-code-for="{v.code}"', msg_prefix=design)
            self.assertContains(page, "data-qr", msg_prefix=design)

    def test_swiateczne_i_inne_osobno(self):
        a = Voucher.objects.create(minutes=15, valid_until=date(2027, 12, 18), design="f")
        b = Voucher.objects.create(minutes=15, valid_until=date(2027, 12, 18), design="bombka")
        res = self.client.get(f"/admin/www/voucher/print/?ids={a.pk},{b.pk}")
        self.assertRedirects(res, "/admin/www/voucher/")

    def test_druk_tylko_dla_zalogowanych(self):
        self.client.logout()
        res = self.client.get("/admin/www/voucher/print/?ids=1")
        self.assertEqual(res.status_code, 302)
        self.assertIn("/login/", res["Location"])
