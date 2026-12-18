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
            code="4jr2-reba", minutes=15, valid_until=date.today() + timedelta(days=300)
        )

    def test_kod_zapisany_bez_myslnika_wielkimi(self):
        self.assertEqual(self.v.code, "4JR2REBA")
        self.assertEqual(str(self.v), "4JR2-REBA")

    def test_adres_z_qr_bez_ukosnika_i_z_myslnikiem(self):
        for url in ("/v/4JR2REBA", "/v/4jr2-reba/"):
            res = self.client.get(url)
            self.assertContains(res, "15 minut w tunelu z coachem")
            self.assertContains(res, '<meta name="robots" content="noindex">')
            self.assertContains(res, "Dzie%C5%84%20dobry%2C%20mam%20voucher%20Made4%204JR2-REBA")

    def test_nieznany_kod_404_nigdy_wazny(self):
        res = self.client.get("/v/ZZZZZZZZ")
        self.assertContains(res, "Nie znamy tego kodu", status_code=404)
        self.assertNotContains(res, "ważny do", status_code=404)

    def test_wykorzystany_i_po_terminie(self):
        self.v.status = Voucher.Status.USED
        self.v.save()
        self.assertContains(self.client.get("/v/4JR2REBA"), "już wykorzystany")
        self.v.status = Voucher.Status.ACTIVE
        self.v.valid_until = date.today() - timedelta(days=1)
        self.v.save()
        self.assertContains(self.client.get("/v/4JR2REBA"), "Termin vouchera minął")

    def test_umowiony_po_dacie_waznosci_nie_minal(self):
        self.v.status = Voucher.Status.BOOKED
        self.v.valid_until = date.today() - timedelta(days=1)
        self.v.save()
        res = self.client.get("/v/4JR2REBA")
        self.assertNotContains(res, "Termin vouchera minął")
        self.assertEqual(res["Cache-Control"].count("no-store"), 1)

    def test_kod_w_adminie_z_myslnikiem_tak_inny_nie(self):
        ok = Voucher(code="hhfr-j54w", minutes=10, valid_until=date.today())
        ok.full_clean()
        self.assertEqual(ok.code, "HHFRJ54W")
        with self.assertRaises(ValidationError):
            Voucher(code="HHFRJ54W1", minutes=10, valid_until=date.today()).full_clean()

    def test_regulamin(self):
        self.assertContains(self.client.get("/voucher/regulamin/"), "Regulamin voucherów")
