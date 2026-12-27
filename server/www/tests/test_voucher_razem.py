"""Wspólna płatność: kilka nieopłaconych voucherów, jeden mail, jedna strona i jeden kod QR."""

from datetime import date
from decimal import Decimal

from django.contrib.auth.models import User
from django.core import mail, signing
from django.test import TestCase, override_settings

from www.models import Voucher, VoucherShop
from www.sklep import SALT, numbers, order_path, order_text, title, transfer_qr

from .test_voucher_sklep import seller

GEN = "/admin/www/voucher/generate/"


@override_settings(EMAIL_HOST="localhost")
class RazemTests(TestCase):
    def setUp(self):
        self.shop = VoucherShop.objects.create(enabled=True, seller=seller())
        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))

    def site(self, url, data=None):
        with override_settings(ROOT_URLCONF="config.urls_site"):
            return self.client.post(url, data) if data else self.client.get(url)

    def voucher(self, **data):
        return Voucher.objects.create(**{
            "status": "unpaid", "minutes": 15, "price": Decimal("825"),
            "valid_until": date(2027, 12, 1), "buyer_email": "k@example.com", **data})

    def test_generator_jeden_mail_na_sume(self):
        page = self.client.post(GEN, {
            "design": "f", "occasion": "any", "minutes": "15", "count": "3",
            "valid_until": "2027-12-18", "buyer_email": "klient@example.com",
        }, follow=True)
        self.assertEqual(mail.outbox, [])  # najpierw ekran z podglądem
        url = page.redirect_chain[-1][0]
        self.client.post(url, {"send": 1, "body": page.context["body"],
                               "shown": page.context["shown"]})
        [message] = mail.outbox
        self.assertEqual(message.to, ["klient@example.com"])
        self.assertIn("3 szt., razem 45 minut", message.body)
        self.assertIn("DO ZAPŁATY: 2475,00 zł", message.body)
        self.assertEqual(message.body.count("/voucher/zamowienie/"), 1)
        self.assertEqual(set(Voucher.objects.values_list("status", "sent")), {("unpaid", None)})

    def test_z_listy_jeden_mail_na_kupujacego(self):
        a, b = self.voucher(recipient="Ola"), self.voucher(minutes=10, price=Decimal("550"))
        other = self.voucher(buyer_email="inny@example.com")
        free = self.voucher(price=None)
        page = self.client.post("/admin/www/voucher/", {
            "action": "email_vouchers", "_selected_action": [a.pk, b.pk, other.pk, free.pk],
        }, follow=True)
        self.assertEqual(page.context["vouchers"], [a, b])
        self.assertIn("1375,00 zł", page.context["body"])
        page = self.client.post(page.redirect_chain[-1][0], {
            "send": 1, "body": page.context["body"], "shown": page.context["shown"]}, follow=True)
        self.assertEqual(page.context["vouchers"], [other])
        self.assertIn(f"Voucher Made4 nr {other.pk}", page.context["body"])

    def test_strona_suma_qr_i_po_wplacie(self):
        a, b = self.voucher(), self.voucher(minutes=10, price=Decimal("550.50"))
        url = order_path(a, b)
        page = self.site(url)
        self.assertContains(page, "1375,50 zł")
        self.assertIn(f"|137550|Rafal Jozwiak|Vouchery Made4 nr {a.pk}-{b.pk}|||",
                      page.context["qr"])
        # Jeden już załatwiony: strona liczy tylko to, co zostało.
        Voucher.objects.filter(pk=a.pk).update(status="active")
        self.assertEqual(self.site(url).context["qr"], transfer_qr([b], self.shop.payee))
        Voucher.objects.update(status="active")
        page = self.site(url)
        self.assertContains(page, "opłacone")
        self.assertContains(page, 'href="/voucher/zamowienie/', 2)
        self.assertNotContains(page, "data-karta-form")
        self.assertEqual(self.site(url, {"recipient": "Ktoś"}).status_code, 200)
        self.assertFalse(Voucher.objects.filter(recipient="Ktoś").exists())
        Voucher.objects.update(status="cancelled")
        self.assertContains(self.site(url), "anulowane")

    def test_bez_ceny_nie_ma_kodu_na_zla_kwote(self):
        page = self.site(order_path(self.voucher(), self.voucher(price=None)))
        self.assertFalse(page.context["qr"])
        self.assertNotContains(page, "Kwota")

    def test_od_10_tysiecy_bez_kodu_qr(self):
        v = [self.voucher(price=Decimal("5000")), self.voucher(price=Decimal("4999.99"))]
        self.assertIn("|999999|", transfer_qr(v, self.shop.payee))
        self.assertEqual(transfer_qr([*v, self.voucher()], self.shop.payee), "")

    def test_bez_numeru_konta_lista_mowi_co_pominieto(self):
        VoucherShop.objects.update(enabled=False, seller=None)
        v = self.voucher()
        page = self.client.post("/admin/www/voucher/", {
            "action": "email_vouchers", "_selected_action": [v.pk]}, follow=True)
        self.assertContains(page, str(v))
        self.assertEqual([m.level_tag for m in page.context["messages"]], ["warning"])

    def test_stary_link_z_jednym_numerem(self):
        v = self.voucher()
        path = f"/voucher/zamowienie/{signing.dumps(v.pk, salt=SALT)}/"
        self.assertContains(self.site(path), f"Voucher Made4 nr {v.pk}")
        self.assertEqual(signing.loads(order_path(v).split("/")[-2], salt=SALT), v.pk)

    def test_tytul_miesci_sie_w_kodzie_qr(self):
        def some(*pks):
            return [Voucher(pk=pk) for pk in pks]

        self.assertEqual(numbers(some(16, 12, 14, 15)), "12, 14-16")
        self.assertEqual(title(*some(12)), "Voucher Made4 nr 12")
        self.assertEqual(title(*some(*range(1001, 1041, 2))), "Vouchery Made4 nr 1001 + 19")

    def test_jedna_faktura_bez_powtorzen(self):
        firm = {"invoice": True, "invoice_name": "Firma", "invoice_address": "Prosta 1"}
        text = order_text([self.voucher(**firm), self.voucher(**firm)], self.shop)
        self.assertEqual(text.count("Firma, Prosta 1"), 1)
        self.assertIn("(brutto, z VAT)", text)
