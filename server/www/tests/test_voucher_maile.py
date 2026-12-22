"""Treść maili z admina i ekran „sprawdź i wyślij” po wystawieniu vouchera w panelu."""
import time
from datetime import date, timedelta
from unittest import mock

from django.contrib.auth.models import User
from django.core import mail
from django.core.cache import cache
from django.test import TestCase, override_settings

from www.models import Voucher, VoucherShop
from www.sklep import order_path, order_text, voucher_text
from www.tests.test_voucher_instruktor import instructor
from www.tests.test_voucher_sklep import SITE, order, seller

GEN = "/admin/www/voucher/generate/"
LIST = "/admin/www/voucher/"
SHOP = "/admin/www/vouchershop/1/change/"


@override_settings(EMAIL_HOST="smtp.example.com", SITE_URL="https://made4.pl")
class VoucherMailTextTests(TestCase):
    def setUp(self):
        cache.clear()
        self.shop = VoucherShop.objects.create(enabled=True, seller=seller())
        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))

    def generate(self, **extra):
        return self.client.post(GEN, {
            "design": "f", "minutes": "15", "count": "1", "valid_until": "2027-12-18",
            "buyer_email": "klient@example.com", **extra,
        })

    def save_shop(self, **texts):
        data = {"net_10": "550", "pay_days": "7", "seller": self.shop.seller_id,
                "enabled": "on", "festive": "on",
                "order_mail": self.shop.order_mail, "voucher_mail": self.shop.voucher_mail}
        return self.client.post(SHOP, {**data, **texts}, follow=True)

    def test_startowe_teksty_wypelniaja_sie_same(self):
        v = Voucher.objects.create(minutes=15, valid_until=date(2027, 12, 18), recipient="Ola",
                                   price=825, buyer_email="k@example.com")
        body = voucher_text([v], self.shop)
        self.assertIn("Poniżej jest voucher „Pierwszy lot", body)
        self.assertIn(f"1. Kod {v}: 15 minut w tunelu, ważny do 18.12.2027, dla: Ola", body)
        self.assertIn(f"https://made4.pl/v/{v.code}/druk/", body)
        self.assertIn("są vouchery (2 szt.)", voucher_text([v, v], self.shop))
        body = order_text(v, self.shop)
        for text in ("15 minut w tunelu, dla: Ola.", "825", "12 3456 7890",
                     f"Voucher Made4 nr {v.pk}", order_path(v)):
            self.assertIn(text, body)
        # Bez faktury nie ma zdania o fakturze ani pustych przecinków po nim.
        self.assertNotIn("Fakturę", body)
        v.invoice, v.invoice_name, v.invoice_address = True, "Jan {link}", "Prosta 1"
        self.assertIn("Fakturę wystawię na: Jan {link}, Prosta 1.", order_text(v, self.shop))
        for text in (body, voucher_text([v], self.shop)):
            self.assertNotRegex(text, r"[{}]|[ \t]\n|None")

    def test_zdanie_zmienione_w_adminie_jest_w_mailu(self):
        page = self.save_shop(voucher_mail="Cześć, oto prezent.\n{vouchery}\nRafał")
        self.assertNotContains(page, "brakuje")
        v = Voucher.objects.create(minutes=15, buyer_email="k@example.com")
        self.assertTrue(voucher_text([v], VoucherShop.load()).startswith("Cześć, oto prezent.\n"))

    def test_zapis_bez_linku_albo_z_literowka_ostrzega(self):
        page = self.save_shop(voucher_mail="Cześć!", order_mail="{przelew} {link} {fakturra}")
        self.assertContains(page, "{vouchery}")
        self.assertContains(page, "brakuje")
        self.assertContains(page, "{fakturra}")
        self.assertEqual(VoucherShop.load().voucher_mail, "Cześć!")

    def test_po_wystawieniu_ekran_z_trescia_i_podgladem(self):
        res = self.generate(active="on", count="2")
        self.assertEqual(mail.outbox, [])
        page = self.client.get(res.url)
        a, b = Voucher.objects.order_by("pk")
        self.assertContains(page, f'href="/admin/www/voucher/print/?ids={a.pk}" target="_blank"')
        body = page.context["body"]
        self.assertIn(f"/v/{b.code}/druk/", body)
        done = self.client.post(res.url, {"body": "Dopisane.\n" + body, "send": "1"})
        self.assertEqual(done.url, LIST)
        self.assertEqual([m.to for m in mail.outbox], [["klient@example.com"]])
        self.assertTrue(mail.outbox[0].body.startswith("Dopisane."))
        self.assertFalse(Voucher.objects.filter(sent=None).exists())

    def test_zapis_bez_wysylania(self):
        res = self.generate(active="on")
        self.assertEqual(self.client.post(res.url, {"body": "x", "skip": "1"}).url, LIST)
        self.assertEqual(mail.outbox, [])
        self.assertIsNone(Voucher.objects.get().sent)

    def test_nieaktywny_ma_ekran_z_danymi_do_przelewu(self):
        """Gotówka: nic nie wychodzi samo, „Zapisz bez wysyłania” wystarczy."""
        res = self.generate()
        self.assertEqual(mail.outbox, [])
        page = self.client.get(res.url)
        v = Voucher.objects.get()
        self.assertIn("12 3456 7890", page.context["body"])
        self.assertNotIn(v.code, page.context["body"])
        # Link do zamówienia ma w podpisie czas: po minucie poprawiania to dalej ten sam link.
        with mock.patch("django.core.signing.time.time", return_value=time.time() + 60):
            self.client.post(res.url, {"body": page.context["body"], "send": "1"})
        self.assertIn("dane do przelewu", mail.outbox[0].subject)
        v.refresh_from_db()
        self.assertEqual((v.status, v.sent), ("unpaid", None))

    def test_wyslanie_bez_linku_najpierw_ostrzega(self):
        res = self.generate(active="on")
        page = self.client.post(res.url, {"body": "Bez linku", "send": "1"})
        self.assertEqual(mail.outbox, [])
        self.assertEqual(page.context["body"], "Bez linku")
        self.assertContains(page, f"/v/{Voucher.objects.get().code}/druk/")
        self.client.post(res.url, {"body": "Bez linku", "send": "1", "anyway": "1"})
        self.assertEqual(mail.outbox[0].body, "Bez linku")

    def test_aktywacja_sklep_sam_panel_przez_ekran(self):
        self.save_shop(voucher_mail="Nowa treść.\n{vouchery}")
        with SITE:
            order(self.client)
        shop_v = Voucher.objects.get()
        panel = [Voucher.objects.create(minutes=10, status="unpaid", buyer_email=e)
                 for e in ("a@example.com", "b@example.com")]
        mail.outbox.clear()
        res = self.client.post(LIST, {"action": "activate", "_selected_action": [
            shop_v.pk, *(v.pk for v in panel)]})
        self.assertEqual([m.to for m in mail.outbox], [["klient@example.com"]])
        self.assertTrue(mail.outbox[0].body.startswith("Nowa treść."))
        # Dwóch kupujących z panelu: ekran dla pierwszego, potem dla drugiego.
        for v in panel:
            body = self.client.get(res.url).context["body"]
            self.assertIn(v.code, body)
            res = self.client.post(res.url, {"body": body, "send": "1"})
        self.assertEqual(res.url, LIST)
        self.assertEqual([m.to[0] for m in mail.outbox[1:]], ["a@example.com", "b@example.com"])

    def test_stan_zmieniony_w_formularzu_tez_otwiera_ekran(self):
        v = Voucher.objects.create(minutes=10, status="unpaid", buyer_email="a@example.com")
        res = self.client.post(LIST, {
            "form-TOTAL_FORMS": "1", "form-INITIAL_FORMS": "1",
            "form-0-id": str(v.pk), "form-0-status": "active", "_save": "Zapisz",
        })
        self.assertEqual(res.url, f"/admin/www/voucher/mail/?ids={v.pk}")
        self.assertEqual(mail.outbox, [])

    def test_ekran_tylko_dla_swoich(self):
        v = Voucher.objects.create(minutes=10, buyer_email="a@example.com")
        self.client.force_login(instructor())
        res = self.client.post(f"/admin/www/voucher/mail/?ids={v.pk}", {"body": "x", "send": "1",
                                                                       "anyway": "1"})
        self.assertEqual((res.status_code, mail.outbox), (302, []))

    def test_strona_zamowienia_bez_maila_kupujacego(self):
        v = Voucher.objects.create(minutes=10, status="unpaid", price=550)
        with SITE:
            page = self.client.get(order_path(v))
            self.assertNotContains(page, "wyślę na ,")
            self.assertNotContains(page, "Te same dane są w mailu")
            Voucher.objects.update(status="active")
            self.assertNotContains(self.client.get(order_path(v)), "wkrótce na")

    def test_anulowane_zamowienie_ze_sklepu_znika_po_60_dniach(self):
        old = date.today() - timedelta(days=61)
        data = {"minutes": 10, "status": "cancelled", "sold": old, "ordered_online": True}
        Voucher.objects.create(**data)
        # Opłacone, potem anulowane (zwrot): ślad wpłaty i faktury zostaje.
        Voucher.objects.create(**data, sent="2026-01-01T10:00Z")
        Voucher.objects.create(**data, invoice_issued=True)
        self.assertEqual(Voucher.purge_unpaid(), 1)

    def test_instruktor_nie_wpisuje_danych_do_przelewu(self):
        self.client.force_login(instructor())
        self.assertEqual(self.client.get("/admin/www/payee/").status_code, 403)
