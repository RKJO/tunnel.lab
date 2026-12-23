"""Okazje, voucher dla dwojga i wzory wybrane do sprzedaży."""
import re
from decimal import Decimal
from importlib import import_module
from types import SimpleNamespace

from django.contrib.auth.models import User
from django.contrib.staticfiles import finders
from django.core import mail
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.test import TestCase, override_settings

from www.faktury import rows
from www.karty import KID_CARDS, OCCASIONS
from www.models import NEW_CARDS, Voucher, VoucherShop
from www.sklep import order_text, voucher_text
from www.tests.test_voucher_sklep import SITE, order, seller

GEN = "/admin/www/voucher/generate/"
SHOP = "/admin/www/vouchershop/1/change/"


def voucher(**extra):
    return Voucher.objects.create(**{"minutes": 20, "occasion": "pair", "price": 1353,
                                     "buyer_email": "k@example.com", **extra})


@SITE
class PairTests(TestCase):
    def setUp(self):
        cache.clear()
        self.shop = VoucherShop.objects.create(enabled=True, seller=seller())

    def test_ze_sklepu_jeden_kod_za_1353(self):
        self.assertContains(self.client.get("/voucher/kup/"), "dla dwojga, po 10 na osobę")
        page = self.client.get(order(self.client, minutes="20")["Location"])
        v = Voucher.objects.get()
        self.assertEqual((v.occasion, v.minutes, v.price), ("pair", 20, Decimal("1353.00")))
        self.assertContains(page, "20 minut dla dwóch osób")
        self.assertIn("20 minut (dla dwóch osób, po 10 minut) w tunelu", mail.outbox[0].body)
        self.assertIn("20 min dla dwojga", mail.outbox[1].body)
        order(self.client, minutes="15")
        self.assertEqual(Voucher.objects.get(minutes=15).occasion, "any")

    def test_mail_mowi_ile_osob(self):
        pair, one = voucher(), voucher(minutes=10, occasion="any")
        two = "dwie osoby, każda po 10 minut lotu"
        self.assertIn(f"Każdy voucher to {two} w tunelu", voucher_text([pair], self.shop))
        self.assertIn("to jedna osoba i jeden lot w tunelu", voucher_text([one], self.shop))
        self.assertIn(f"jeden lot (dla dwojga: {two}) w", voucher_text([pair, one], self.shop))
        self.assertNotIn("dwóch osób", order_text([one], self.shop))

    def test_strona_z_kodu_regulamin_i_faktura(self):
        v = voucher(invoice=True, invoice_name="Jan", invoice_address="Prosta 1")
        page = self.client.get(f"/v/{v.code}")
        self.assertContains(page, "Dla dwóch osób, po 10 minut na osobę.")
        self.assertContains(page, "Lecą dwie osoby")
        self.assertContains(self.client.get("/voucher/regulamin/"), "Voucher dla dwojga (20 minut)")
        self.assertIn("20 minut (dla dwóch osób, po 10 minut) w tunelu", dict(rows(v))["Za co"])

    def test_dzisiejsze_wzory_mowia_o_dwoch_osobach_tylko_dla_dwojga(self):
        for design in ("f", "b", "fd", "bombka", "wstazka", "choinka"):
            v = voucher(design=design)
            page = self.client.get(f"/v/{v.code}/druk/")
            self.assertContains(page, "po 10 minut lotu", msg_prefix=design)
            self.assertContains(page, "dla dwojga", msg_prefix=design)
            self.assertNotContains(page, "jeden lot", msg_prefix=design)
            v.occasion = "any"
            v.save()
            self.assertContains(self.client.get(f"/v/{v.code}/druk/"), "jeden lot")

    def test_wzory_w_sprzedazy(self):
        VoucherShop.objects.update(designs=["b", "wstazka"])
        page = self.client.get("/voucher/kup/")
        self.assertContains(page, 'type="radio" name="design"', count=2)
        self.assertEqual(page.context["form"].initial["design"], "b")
        self.assertIn("design", order(self.client).context["form"].errors)
        self.assertEqual(order(self.client, design="wstazka").status_code, 302)


@override_settings(EMAIL_HOST="smtp.example.com")
class OccasionAdminTests(TestCase):
    def setUp(self):
        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))

    def generate(self, **extra):
        self.client.post(GEN, {"active": "on", "design": "f", "occasion": "any", "count": "1",
                               "minutes": "15",
                               "valid_until": "2027-12-18", **extra})
        return Voucher.objects.order_by("pk").last()

    def test_okazja_i_zyczenia_z_generatora(self):
        v = self.generate(occasion="aff", wishes="Najpierw tunel, potem samolot. Żaneta")
        self.assertEqual((v.occasion, v.wishes[-6:]), ("aff", "Żaneta"))
        page = self.client.get(f"/admin/www/voucher/check/?code={v}")
        self.assertContains(page, "Najpierw tunel")
        self.assertContains(page, "przygotowanie do AFF")

    def test_staly_czas_okazji(self):
        self.assertIsNone(self.generate(occasion="pair", minutes="10"))
        self.assertIsNone(self.generate(occasion="aff", minutes="20"))
        # Bez faktury zostaje cena netto, jak przy każdym innym voucherze z panelu.
        self.assertEqual(self.generate(occasion="pair", minutes="20").price, 1100)
        self.assertEqual(self.generate(occasion="kid", minutes="10").minutes, 10)

    def test_sklep_zaznaczanie_wzorow(self):
        shop = VoucherShop.objects.create(seller=seller())
        data = {"net_10": "550", "pay_days": "7", "seller": shop.seller_id, "enabled": "on",
                "order_mail": shop.order_mail, "voucher_mail": shop.voucher_mail,
                "reminder_mail": shop.reminder_mail}
        self.assertContains(self.client.get(SHOP), 'name="designs" value="choinka"')
        self.client.post(SHOP, {**data, "designs": ["f", "choinka"]})
        self.assertEqual(VoucherShop.load().designs, ["f", "choinka"])
        self.assertContains(self.client.post(SHOP, data), "co najmniej jeden wzór")
        with self.assertRaises(ValidationError):
            VoucherShop(enabled=True, seller=shop.seller, designs=[]).clean()


@SITE
class NewCardTests(TestCase):
    """Jeden szablon karta.html: pięć okazji to dane, a obraz to plik."""

    def card(self, **extra):
        v = voucher(**{"status": "active", **extra})
        return self.client.get(f"/v/{v.code}/druk/")

    def test_kazda_okazja_w_obu_wersjach_ma_dane_i_obraz(self):
        for occasion in Voucher.Occasion.values:
            for design, file in (("kadr", ".webp"), ("tor", "-tor.svg"), ("tor", "-tor-przod.svg")):
                art = f"www/voucher/okazje/{occasion}{file}"
                self.assertTrue(finders.find(art), art)
                page = self.card(occasion=occasion, design=design)
                self.assertContains(page, OCCASIONS[occasion]["title"])
                self.assertContains(page, art)
        self.assertContains(page, "20 minut w tunelu, po 10 na osobę")

    def test_imie_zyczenia_i_okaziciel(self):
        page = self.card(design="tor", recipient="Żaneta <3", wishes="Leć!\nBabcia")
        self.assertContains(page, "<p>Żaneta &lt;3</p>")
        self.assertContains(page, "Leć!<br>Babcia")
        for extra in ({}, {"recipient": "Ola", "bearer": True}):
            page = self.card(design="kadr", **extra)
            self.assertContains(page, "<p>na okaziciela</p>")
            self.assertNotContains(page, "Ola")

    def test_karty_dziecka(self):
        for design, title in KID_CARDS.items():
            page = self.card(design=design, occasion="any", recipient="Staś <3", wishes="Leć!")
            for text in (title, "<p>Staś &lt;3</p>", "<p>Leć!</p>", f'data-rysuj="{design}"',
                         "data-qr", "data-code"):
                self.assertContains(page, text)
            for file in re.findall(r"www/voucher/dzieci/[\w.-]+", page.content.decode()):
                self.assertTrue(finders.find(file), file)
            self.assertTrue(finders.find(f"www/voucher/mail/{design}.jpg"))
            # Bez imienia: „Lecimy!” z dzieci.js, „na okaziciela” obok czasu i tekst o dzieciach.
            page = self.card(design=design, occasion="any", recipient="Ola", bearer=True)
            self.assertContains(page, "k-imie--brak")
            self.assertContains(page, "rodzic patrzy zza szyby")
            self.assertNotContains(page, "Ola")

    def test_nowe_wzory_nie_wchodza_same_do_sprzedazy(self):
        self.assertFalse(set(NEW_CARDS) & set(VoucherShop().designs))
        shop = VoucherShop.objects.create(enabled=True, seller=seller())
        self.assertNotContains(self.client.get("/voucher/kup/"), 'value="bohater"')
        VoucherShop.objects.filter(pk=shop.pk).update(designs=["bohater"])
        self.assertContains(self.client.get("/voucher/kup/"), 'value="bohater"')


class ShopMigrationTests(TestCase):
    """0016: włącznik świątecznych → lista wzorów, bez zmiany oferty."""

    def test_oferta_i_zdanie_w_mailu(self):
        keep_shop = import_module("www.migrations.0016_voucher_occasion").keep_shop
        all_six = list(Voucher.Design.values)[:6]
        for festive, designs in ((True, all_six), (False, all_six[:3])):
            shop = VoucherShop.load()
            shop.festive = festive
            shop.voucher_mail = "Każdy voucher to jedna osoba i jeden lot w tunelu. Moje zdanie."
            model = SimpleNamespace(objects=SimpleNamespace(all=lambda shop=shop: [shop]))
            keep_shop(SimpleNamespace(get_model=lambda *_, model=model: model), None)
            self.assertEqual(shop.designs, designs)
            self.assertEqual(shop.voucher_mail, "Każdy voucher to {osoby} w tunelu. Moje zdanie.")
