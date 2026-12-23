"""Zakup vouchera na stronie: zamówienie bez kodu, dane do przelewu, aktywacja w adminie."""
from datetime import date, timedelta
from decimal import Decimal

from django.contrib.admin import site
from django.contrib.auth.models import User
from django.core import mail
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.test import Client, TestCase, override_settings

from www.models import Payee, Voucher, VoucherShop, months_later
from www.sklep import transfer_qr

SITE = override_settings(
    ROOT_URLCONF="config.urls_site", STUDIO_URL="https://app.made4.pl/",
    EMAIL_HOST="smtp.example.com", SITE_URL="https://made4.pl",
)
NRB = "12 3456 7890 1234 5678 9012 3456"


def seller(username="rafal-sklep"):
    """Sprzedawca sklepu z danymi do przelewu (Payee)."""
    user = User.objects.create_user(username, f"{username}@example.com", "x")
    Payee.objects.create(user=user, account_name="Rafał Jóźwiak", account_number=NRB)
    return user


def order(client, **extra):
    return client.post("/voucher/kup/", {
        "occasion": "any", "minutes": "10", "design": "bombka", "recipient": "Ola",
        "buyer_email": "klient@example.com", "terms": "on", "invoice_name": "Jan Kowalski",
        "invoice_address": "ul. Prosta 1, 00-001 Warszawa", **extra,
    })


@SITE
class VoucherShopTests(TestCase):
    def setUp(self):
        cache.clear()
        VoucherShop.objects.create(enabled=True, seller=seller())

    def test_link_w_menu_tylko_przy_wlaczonej_sprzedazy(self):
        self.assertContains(self.client.get("/voucher/regulamin/"), 'href="/voucher/kup/">Voucher<')
        VoucherShop.objects.update(enabled=False)
        self.assertNotContains(self.client.get("/voucher/regulamin/"), ">Voucher<")

    def test_przycisk_mowi_o_zaplacie(self):
        # Art. 17 ust. 3 ustawy o prawach konsumenta; regulamin cytuje ten sam napis.
        label = "Zamawiam z obowiązkiem zapłaty"
        self.assertContains(self.client.get("/voucher/kup/"), f">{label}</button>")
        self.assertContains(self.client.get("/voucher/regulamin/"), f"„{label}”")

    def test_strony_vouchera_bez_paska_umow_zajecia(self):
        # Pasek na telefonie zasłaniał wybór minut i kod QR do przelewu.
        paid = order(self.client)["Location"]
        for url in ("/voucher/kup/", "/voucher/regulamin/", paid, "/v/NIEZNANY"):
            page = self.client.get(url)
            self.assertContains(page, "</html>", status_code=page.status_code)
            self.assertNotContains(page, 'id="sticky"', status_code=page.status_code)
        self.assertContains(self.client.get("/"), 'id="sticky"')

    def test_bez_ciasteczek(self):
        # Strona obiecuje „bez ciasteczek”: formularz nie ustawia csrftoken, a zamówienie
        # przechodzi także przy włączonej ochronie CSRF.
        client = Client(enforce_csrf_checks=True)
        self.assertFalse(client.get("/voucher/kup/").cookies)
        order(client)
        self.assertTrue(Voucher.objects.exists())

    def test_podglad_wylaczonego_sklepu_nic_nie_zamawia(self):
        VoucherShop.objects.update(enabled=False)
        self.client.force_login(User.objects.create_user("r", is_staff=True))
        order(self.client)
        self.assertFalse(Voucher.objects.exists())

    def test_limit_zamowien_z_jednego_ip(self):
        for _ in range(6):
            order(self.client)
        self.assertEqual(Voucher.objects.count(), 5)

    def test_rok_waznosci_od_zamowienia(self):
        order(self.client)
        v = Voucher.objects.get()
        self.assertTrue(v.ordered_online)
        self.assertEqual(v.valid_until, months_later(v.sold, 12))
        for url in ("/voucher/kup/", "/voucher/regulamin/"):
            self.assertContains(self.client.get(url), "12 miesięcy od dnia zamówienia")

    def test_zamowienie_bez_ceny_ma_strone(self):
        res = order(self.client)
        Voucher.objects.update(price=None)
        self.assertEqual(self.client.get(res["Location"]).status_code, 200)

    def test_anulowane_nie_udaje_oplaconego(self):
        res = order(self.client)
        Voucher.objects.update(status="cancelled")
        self.assertContains(self.client.get(res["Location"]), "anulowane")

    def test_status_zmieniony_na_liscie_to_aktywacja(self):
        order(self.client)
        v = Voucher.objects.get()
        until = v.valid_until
        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))
        res = self.client.post("/admin/www/voucher/", {
            "form-TOTAL_FORMS": "1", "form-INITIAL_FORMS": "1",
            "form-0-id": str(v.pk), "form-0-status": "active", "_save": "Zapisz",
        })
        v.refresh_from_db()
        self.assertEqual(v.status, "active")
        self.assertEqual(v.valid_until, until)
        self.assertEqual(res.url, f"/admin/www/voucher/mail/?ids={v.pk}")
        self.assertIsNone(v.sent)

    def test_wylaczony_sklep_widzi_tylko_admin(self):
        VoucherShop.objects.update(enabled=False)
        self.assertEqual(self.client.get("/voucher/kup/").status_code, 404)
        self.client.force_login(User.objects.create_user("r", is_staff=True))
        self.assertEqual(self.client.get("/voucher/kup/").status_code, 200)

    def test_zamowienie_bez_kodu_z_danymi_do_przelewu(self):
        res = order(self.client)
        v = Voucher.objects.get()
        self.assertEqual((v.status, v.price, v.minutes, v.design),
                         ("unpaid", Decimal("676.50"), 10, "bombka"))
        page = self.client.get(res["Location"])
        # Bez podpisu: ma w sobie sekundę, a mail i przekierowanie podpisują osobno.
        self.assertIn(res["Location"].rsplit(":", 2)[0], mail.outbox[0].body)
        self.assertContains(page, "12 3456 7890 1234 5678 9012 3456")
        self.assertContains(page, f"Voucher Made4 nr {v.pk}")
        self.assertNotContains(page, v.code)
        # Standard banków: rachunek, kwota w groszach (6 cyfr), odbiorca bez polskich liter, tytuł.
        self.assertEqual(
            transfer_qr([v], v.instructor.payee),
            f"|PL|12345678901234567890123456|067650|Rafal Jozwiak|Voucher Made4 nr {v.pk}|||",
        )
        # Kupujący dostaje dane do przelewu, Rafał powiadomienie; kod w żadnym.
        self.assertEqual([m.to for m in mail.outbox], [["klient@example.com"], ["lecimy@made4.pl"]])
        self.assertTrue(all(v.code not in m.body for m in mail.outbox))
        # Nieopłacony kod na /v/KOD wygląda jak nieznany.
        self.assertEqual(self.client.get(f"/v/{v.code}").status_code, 404)

    def test_bez_swiat_nie_ma_wzorow_swiatecznych(self):
        VoucherShop.objects.update(designs=["f", "b", "fd"])
        res = order(self.client, minutes="15")
        self.assertEqual(res.status_code, 200)
        self.assertIn("design", res.context["form"].errors)
        self.assertFalse(Voucher.objects.exists())

    def test_pulapka_na_boty(self):
        order(self.client, website="http://spam")
        self.assertFalse(Voucher.objects.exists())

    def test_falszywy_link_zamowienia(self):
        self.assertEqual(self.client.get("/voucher/zamowienie/123/").status_code, 404)

    def test_oplacony_aktywny_i_wyslany(self):
        order(self.client)
        mail.outbox.clear()
        v = Voucher.objects.get()
        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))
        res = self.client.post("/admin/www/voucher/", {
            "action": "activate", "_selected_action": [v.pk],
        })
        self.assertEqual(mail.outbox, [])  # najpierw ekran z adresem i treścią
        shown = self.client.get(res.url).context
        self.client.post(res.url, {"send": "1", "body": shown["body"], "shown": shown["shown"]})
        v.refresh_from_db()
        self.assertEqual(v.status, "active")
        self.assertIsNotNone(v.sent)
        self.assertIn(v.code[:4], mail.outbox[0].body)


@SITE
class VoucherShopInvoiceTests(TestCase):
    def setUp(self):
        cache.clear()
        VoucherShop.objects.create(enabled=True, seller=seller())

    def test_wejscie_na_strone_bez_bledow_i_z_domyslnym_wyborem(self):
        res = self.client.get("/voucher/kup/")
        self.assertNotContains(res, "wymagane")
        self.assertContains(res, 'value="bombka"')
        self.assertEqual(res.context["form"].is_bound, False)

    def test_sklep_zawsze_z_faktura(self):
        order(self.client, invoice_nip="534-234-50-41")
        v = Voucher.objects.get()
        self.assertEqual(
            (v.invoice, v.invoice_name, v.invoice_nip), (True, "Jan Kowalski", "5342345041")
        )
        self.assertIn("NIP 5342345041", mail.outbox[1].body)
        self.assertIn("Fakturę wystawię na: Jan Kowalski", mail.outbox[0].body)

    def test_bez_danych_do_faktury_albo_ze_zlym_nip_nie_ma_zamowienia(self):
        order(self.client, invoice_address="")
        res = order(self.client, invoice_nip="123")
        self.assertContains(res, "NIP ma 10 cyfr.")
        self.assertFalse(Voucher.objects.exists())


@SITE
class CardOnTheShopPageTests(TestCase):
    """Okazja, imię i życzenia przy zakupie; podgląd z tego samego szablonu, co druk."""

    def setUp(self):
        cache.clear()
        VoucherShop.objects.create(enabled=True, seller=seller(),
                                   designs=["f", "bohater", "lotnicy", "kadr"])

    def test_okazja_i_zyczenia_ida_na_karte(self):
        order(self.client, design="bohater", occasion="birthday", wishes="Sto lat!\r\n\r\n Ola ")
        v = Voucher.objects.get()
        self.assertEqual((v.occasion, v.wishes, v.minutes), ("birthday", "Sto lat!\nOla", 10))
        self.assertIn("Okazja: urodziny\nŻyczenia: Sto lat!\nOla", mail.outbox[1].body)

    def test_czas_pasuje_do_okazji(self):
        # Bez skryptu da się wybrać parę, która do siebie nie pasuje: mówi o tym serwer.
        for occasion, minutes in (("aff", "10"), ("pair", "15"), ("kid", "20"), ("x", "10")):
            res = order(self.client, design="bohater", occasion=occasion, minutes=minutes)
            self.assertContains(res, "Zamówienie jeszcze nie poszło", msg_prefix=occasion)
        self.assertFalse(Voucher.objects.exists())
        order(self.client, design="bohater", occasion="aff", minutes="15")
        self.assertEqual(Voucher.objects.get().price, Decimal("1014.75"))

    def test_podglad_to_szablon_druku_i_nowe_karty_sa_pierwsze(self):
        # „Pełny obraz” zaznaczony dawniej w sklepie nie wraca do wyboru.
        page = self.client.get("/voucher/kup/")
        self.assertTemplateUsed(page, "www/voucher_druk/karta.html")
        self.assertEqual([k for k, _ in page.context["form"].fields["design"].choices],
                         ["bohater", "lotnicy", "f"])
        self.assertContains(page, "<template data-karta=", count=15)
        self.assertContains(page, "po wpłacie")

    def test_wpisany_html_zostaje_tekstem(self):
        page = order(self.client, design="bohater", recipient="<b>Ola</b>", wishes="<i>Sto</i>",
                     buyer_email="")
        self.assertContains(page, "<p>&lt;b&gt;Ola&lt;/b&gt;</p>")
        self.assertContains(page, "&lt;i&gt;Sto&lt;/i&gt;")
        self.assertNotContains(page, "<b>Ola")
        self.assertNotContains(page, "<i>Sto")

    def test_za_dlugie_zyczenia(self):
        self.assertContains(order(self.client, design="bohater", wishes="a" * 201), "200 znaków")
        self.assertContains(order(self.client, design="bohater", wishes="a\r\n" * 6), "5 linii")
        # Enter to jeden znak, choć formularz przysyła dwa.
        order(self.client, design="bohater", wishes="a" * 99 + "\r\n" + "a" * 100)
        self.assertEqual(len(Voucher.objects.get().wishes), 200)
        # Panel liczy tak samo: zapis innego pola nie zatrzymuje się na życzeniach.
        field = site.get_model_admin(Voucher).formfield_for_dbfield(
            Voucher._meta.get_field("wishes"), None)
        self.assertEqual(len(field.clean("a" * 99 + "\r\n" + "a" * 100)), 200)

    def test_bez_skryptu_karta_pokazuje_wybrany_czas_i_notke_starego_wzoru(self):
        page = order(self.client, design="bohater", minutes="15", buyer_email="")
        self.assertEqual(page.context["shown"].minutes, 15)
        self.assertContains(page, "data-stary hidden")
        self.assertNotContains(order(self.client, design="f", buyer_email=""), "data-stary hidden")


class VoucherShopRulesTests(TestCase):
    def test_wlaczenie_wymaga_sprzedawcy_z_kontem(self):
        with self.assertRaises(ValidationError):
            VoucherShop(enabled=True).clean()
        with self.assertRaises(ValidationError):
            Payee(account_name="X", account_number="123").clean()
        VoucherShop(enabled=True, seller=seller()).clean()

    def test_cena_netto_z_faktura_plus_vat(self):
        shop = VoucherShop()
        self.assertEqual(shop.price(10, invoice=False), Decimal("550"))
        self.assertEqual(shop.price(15, invoice=False), Decimal("825"))
        self.assertEqual(shop.price(15, invoice=True), Decimal("1014.75"))

    def test_stare_nieoplacone_znika_tylko_ze_sklepu(self):
        old, fresh = date(2026, 1, 1), date.today()
        stale = Voucher.objects.create(status="unpaid", minutes=10, sold=old, valid_until=fresh,
                                       ordered_online=True)
        Voucher.objects.create(status="active", minutes=10, sold=old, valid_until=fresh,
                               ordered_online=True)
        Voucher.objects.create(status="unpaid", minutes=10, valid_until=fresh, ordered_online=True)
        # Z generatora: po 61 dniach dalej jest, bo kartka mogła już trafić do kupującego.
        Voucher.objects.create(status="unpaid", minutes=10, valid_until=fresh,
                               sold=fresh - timedelta(days=61))
        self.assertEqual(Voucher.purge_unpaid(), 1)
        self.assertFalse(Voucher.objects.filter(pk=stale.pk).exists())
        self.assertEqual(Voucher.objects.count(), 3)

    def test_miesiace_do_konca_miesiaca(self):
        self.assertEqual(months_later(date(2026, 12, 18), 10), date(2027, 10, 18))
        self.assertEqual(months_later(date(2027, 4, 30), 10), date(2028, 2, 29))
