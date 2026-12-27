"""Faktury do wystawienia: strona dla właściciela i mail pierwszego dnia miesiąca."""
from datetime import date
from unittest import mock

from django.contrib.auth.models import User
from django.core import mail
from django.core.management import CommandError, call_command
from django.test import TestCase, override_settings

from www.models import Voucher
from www.tests.test_voucher_instruktor import instructor

URL = "/admin/www/voucher/invoices/"


@override_settings(EMAIL_HOST="smtp.example.com", SITE_URL="https://made4.pl")
class InvoiceTests(TestCase):
    def setUp(self):
        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))
        patch = mock.patch("www.faktury.timezone.localdate", return_value=date(2027, 1, 1))
        patch.start()
        self.addCleanup(patch.stop)

    def sell(self, invoice=True, **data):
        extra = {"invoice_name": "Firma <X>", "invoice_address": "Prosta 1, Warszawa",
                 "invoice_nip": "1234567890"} if invoice else {}
        return Voucher.objects.create(**{
            "minutes": 10, "price": "676.50" if invoice else "550", "invoice": invoice,
            "sold": date(2026, 12, 20), "buyer_name": "Anna", **extra, **data})

    def test_lista_ma_wszystko_do_faktury_i_kwoty_sie_sumuja(self):
        v = self.sell(instructor=instructor())  # także vouchery Maćka
        self.sell(price="100.01", invoice_nip="")
        self.sell(price=None)
        page = self.client.get(URL)
        for text in ("Firma &lt;X&gt;", "Prosta 1, Warszawa", "1234567890", "550,00", "126,50",
                     "676,50", "20.12.2026", "wystawił(a): maciek",
                     f"Voucher Made4 nr {v.pk}: Pierwszy lot z coachem, 10 minut w tunelu"):
            self.assertContains(page, text)
        rows = dict(page.context["vouchers"][1][1])
        self.assertEqual((rows["Netto (zł)"], rows["VAT 23% (zł)"], rows["Brutto (zł)"]),
                         ("81,31", "18,70", "100,01"))
        self.assertEqual(dict(page.context["vouchers"][2][1])["Kwota"], "")

    def test_tylko_oplacone_i_niewystawione(self):
        wanted = [self.sell(status=s) for s in ("active", "booked", "used")]
        self.sell(status="unpaid")
        self.sell(status="cancelled")
        self.sell(invoice_issued=True)
        self.assertEqual([v for v, _ in self.client.get(URL).context["vouchers"]], wanted)

    def test_bez_faktury_jest_osobno_z_cena(self):
        self.sell(invoice=False)
        self.sell(invoice=False, sold=date(2026, 11, 30), buyer_name="Stary")
        page = self.client.get(URL)
        self.assertEqual(page.context["vouchers"], [])
        self.assertContains(page, "BEZ FAKTURY")
        self.assertContains(page, "Anna: 550,00 zł")
        self.assertNotContains(page, "Stary")
        self.assertNotContains(page, "prezent")
        listing = self.client.get("/admin/www/voucher/")
        self.assertContains(listing, "bez faktury")
        self.assertContains(listing, "550,00")
        self.assertContains(listing, URL)

    def test_odhaczenie(self):
        v = self.sell()
        page = self.client.post(URL, {"issued": v.pk}, follow=True)
        self.assertContains(page, "odhaczona")
        self.assertEqual(page.context["vouchers"], [])
        v.refresh_from_db()
        self.assertTrue(v.invoice_issued)
        self.assertEqual(self.client.post(URL, {"issued": "0"}).status_code, 404)

    def test_tylko_wlasciciel(self):
        v = self.sell()
        self.client.force_login(instructor())
        self.assertEqual(self.client.get(URL).status_code, 403)
        self.assertEqual(self.client.post(URL, {"issued": v.pk}).status_code, 403)
        self.assertNotContains(self.client.get("/admin/www/voucher/"), URL)

    def change(self, v, **data):
        form = self.client.get(f"/admin/www/voucher/{v.pk}/change/").context["adminform"].form
        values = {k: x for k in form.fields if (x := form[k].value()) not in (None, False)}
        self.client.post(f"/admin/www/voucher/{v.pk}/change/", {**values, **data})
        v.refresh_from_db()

    def test_faktura_dopisana_przed_wplata_dolicza_vat(self):
        invoice = {"invoice": "on", "invoice_name": "Jan", "invoice_address": "Prosta 1"}
        v, paid = self.sell(invoice=False, status="unpaid"), self.sell(invoice=False)
        self.change(v, **invoice)
        self.assertEqual((v.invoice, str(v.price)), (True, "676.50"))
        self.change(paid, **invoice)  # wpłacone 550 zł to już kwota brutto
        self.assertEqual((paid.invoice, str(paid.price)), (True, "550.00"))

    def test_rozliczony_przy_locie_ma_date_wplaty(self):
        v = self.sell(status="unpaid", sold=date(2026, 10, 5))
        self.change(v, status="used")
        self.assertEqual((v.status, v.sold), ("used", date(2027, 1, 1)))

    def test_instruktor_nie_odhacza_faktury(self):
        m = instructor()
        v = self.sell(instructor=m)
        self.client.force_login(m)
        self.change(v, invoice_issued="on")
        self.assertFalse(v.invoice_issued)
        self.client.post("/admin/www/voucher/", {
            "form-TOTAL_FORMS": "1", "form-INITIAL_FORMS": "1", "form-0-id": str(v.pk),
            "form-0-status": "booked", "form-0-invoice_issued": "on", "_save": "Zapisz"})
        v.refresh_from_db()
        self.assertEqual((v.status, v.invoice_issued), ("booked", False))

    def test_mail_za_zakonczone_miesiace(self):
        self.sell(sold=date(2026, 10, 5), invoice_name="Zaległy & Syn")
        self.sell(sold=date(2027, 1, 1), invoice_name="Styczniowy")
        self.sell(invoice=False)
        self.sell(invoice=False, sold=date(2026, 11, 30), buyer_name="Stary")
        call_command("mail_invoices", verbosity=0, stdout=mock.Mock())
        msg = mail.outbox[0]
        self.assertEqual((msg.to, msg.subject), (["lecimy@made4.pl"], "Faktury do wystawienia: 1"))
        for text in ("Zaległy & Syn", "Brutto (zł): 676,50", "https://made4.pl" + URL,
                     "BEZ FAKTURY, 12.2026", "Anna: 550,00 zł"):
            self.assertIn(text, msg.body)
        for text in ("Styczniowy", "Stary", "prezent"):
            self.assertNotIn(text, msg.body)

    def test_mail_takze_bez_faktur_a_brak_poczty_to_blad(self):
        call_command("mail_invoices", stdout=mock.Mock())
        self.assertIn("Nie ma faktur do wystawienia.", mail.outbox[0].body)
        with override_settings(EMAIL_HOST=""), self.assertRaises(CommandError):
            call_command("mail_invoices")
