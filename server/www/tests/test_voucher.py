"""Cel QR z vouchera (`/v/KOD`) i regulamin voucherów."""
import re
from datetime import date, timedelta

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

    def test_regulamin(self):
        res = self.client.get("/voucher/regulamin/")
        self.assertContains(res, "Regulamin voucherów")
        self.assertContains(res, "NIP 5342345041")


class VoucherAdminTests(TestCase):
    """Generator w adminie: kody w bazie od razu, strona A4 z kartą wybranego wzoru."""

    def setUp(self):
        from django.contrib.auth.models import User

        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))

    def test_wzor_wybiera_sie_z_miniatur(self):
        from django.contrib.staticfiles import finders

        res = self.client.get("/admin/www/voucher/generate/")
        self.assertContains(res, 'type="radio" name="design"', count=len(Voucher.Design))
        for d in Voucher.Design.values:
            self.assertTrue(finders.find(f"www/voucher/wzory/{d}.jpg"), d)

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

    def test_dowolne_minuty_co_5_od_10(self):
        def gen(minutes):
            return self.client.post("/admin/www/voucher/generate/", {
                "design": "b", "minutes": str(minutes), "count": "1", "valid_until": "2027-12-18",
            })

        for bad in (5, 12, 0):
            self.assertEqual(gen(bad).status_code, 200, bad)
        self.assertFalse(Voucher.objects.exists())
        page = self.client.get(gen(120)["Location"])
        self.assertContains(page, "120 minut w tunelu")
        self.assertContains(page, "data-fit")
        self.assertContains(self.client.get("/admin/www/voucher/generate/"), 'data-min="45"')

    def test_imienny_z_imieniem_albo_pusta_linia(self):
        for design in Voucher.Design.values:
            named = Voucher.objects.create(minutes=15, valid_until=date(2027, 12, 18),
                                           design=design, personal=True, recipient="Ola Nowak")
            blank = Voucher.objects.create(minutes=15, valid_until=date(2027, 12, 18),
                                           design=design, personal=True)
            bearer = Voucher.objects.create(minutes=15, valid_until=date(2027, 12, 18),
                                            design=design, recipient="Tylko notatka")
            page = self.client.get(f"/admin/www/voucher/print/?ids={named.pk},{blank.pk}")
            self.assertContains(page, "Ola Nowak</span>", count=1, msg_prefix=design)
            names = re.findall(r"<span[^>]*\sdata-name[\s>]", page.content.decode())
            self.assertEqual(len(names), 2, design)
            self.assertContains(page, f'data-name-for="{blank.code}"', msg_prefix=design)
            self.assertNotContains(page, "na okaziciela", msg_prefix=design)
            page = self.client.get(f"/admin/www/voucher/print/?ids={bearer.pk}")
            self.assertNotRegex(page.content.decode(), r"<span[^>]*\sdata-name[\s>]")
            self.assertNotContains(page, "Tylko notatka", msg_prefix=design)
            self.assertContains(page, "na okaziciela", msg_prefix=design)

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

    def test_dodaj_voucher_sam_nadaje_kod(self):
        self.client.post("/admin/www/voucher/add/", {
            "code": "AAAA2222", "minutes": "10", "valid_until": "2027-12-18", "sold": "2026-12-18",
            "status": "active", "design": "f",
        })
        v = Voucher.objects.get()
        self.assertNotEqual(v.code, "AAAA2222")
        self.assertRegex(v.code, "^[23456789A-HJ-NP-Z]{8}$")

    def test_druk_tylko_dla_zalogowanych(self):
        self.client.logout()
        res = self.client.get("/admin/www/voucher/print/?ids=1")
        self.assertEqual(res.status_code, 302)
        self.assertIn("/login/", res["Location"])


MAIL = override_settings(EMAIL_HOST="smtp.example.com", SITE_URL="https://made4.pl")


class VoucherMailTests(TestCase):
    """Wysyłka z admina: jeden mail na kupującego, linki do druku, znacznik „wysłany”."""

    def setUp(self):
        from django.contrib.auth.models import User

        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))

    @MAIL
    def test_generator_wysyla_jeden_mail_z_czterema_voucherami(self):
        from django.core import mail

        self.client.post("/admin/www/voucher/generate/", {
            "design": "f", "minutes": "15", "count": "4", "valid_until": "2027-12-18",
            "buyer_email": "klient@example.com", "send": "on",
        })
        self.assertEqual(len(mail.outbox), 1)
        msg = mail.outbox[0]
        self.assertEqual(msg.to, ["klient@example.com"])
        for v in Voucher.objects.all():
            self.assertIn(f"https://made4.pl/v/{v.code}/druk/", msg.body)
            self.assertIsNotNone(v.sent)
        self.assertIn("nie rezerwować przez FlySpot", msg.body)

    @MAIL
    def test_akcja_grupuje_po_kupujacym_i_pomija_bez_adresu(self):
        from django.core import mail

        for email in ("a@example.com", "a@example.com", "b@example.com", ""):
            Voucher.objects.create(minutes=10, valid_until=date(2027, 12, 18), buyer_email=email)
        Voucher.objects.create(
            minutes=10, valid_until=date(2027, 12, 18), buyer_email="c@example.com",
            status=Voucher.Status.USED,
        )
        self.client.post("/admin/www/voucher/", {
            "action": "email_vouchers",
            "_selected_action": list(Voucher.objects.values_list("pk", flat=True)),
        })
        self.assertEqual(sorted(m.to[0] for m in mail.outbox), ["a@example.com", "b@example.com"])
        self.assertEqual(Voucher.objects.filter(sent__isnull=True).count(), 2)

    @MAIL
    def test_do_zaplaty_mail_z_danymi_do_przelewu_bez_kodow(self):
        from django.core import mail

        from www.models import VoucherShop

        VoucherShop.objects.create(price_15=825, account_number="12 3456 7890 1234 5678 9012 3456")
        res = self.client.post("/admin/www/voucher/generate/", {
            "design": "f", "minutes": "15", "count": "2", "paid": "0",
            "valid_until": "2027-12-18", "buyer_email": "klient@example.com", "send": "on",
        })
        self.assertRedirects(res, "/admin/www/voucher/")
        vouchers = list(Voucher.objects.order_by("pk"))
        self.assertEqual({(v.status, v.price, v.sent) for v in vouchers}, {("unpaid", 825, None)})
        self.assertEqual(len(mail.outbox), 1)
        body = mail.outbox[0].body
        self.assertIn("DO ZAPŁATY: 1650 zł", body)
        self.assertIn("12 3456 7890 1234 5678 9012 3456", body)
        self.assertIn(f"Vouchery Made4 nr {vouchers[0].pk}, {vouchers[1].pk}", body)
        for v in vouchers:
            self.assertNotIn(v.code, body)
        # Link do strony z QR przelewu na sumę obu voucherów.
        url = next(w for w in body.split() if "/voucher/zamowienie/" in w)
        with SITE:
            page = self.client.get(url.removeprefix("https://made4.pl"))
        self.assertContains(page, "1650 zł")
        self.assertContains(page, "|PL|12345678901234567890123456|165000|")

        # Po wpłacie: aktywny, ważność z generatora zostaje, mail z linkami do druku.
        self.client.post("/admin/www/voucher/", {
            "action": "mark_paid", "_selected_action": [v.pk for v in vouchers],
        })
        self.assertEqual(
            set(Voucher.objects.values_list("status", "valid_until")),
            {("active", date(2027, 12, 18))},
        )
        self.assertIn(f"/v/{vouchers[0].code}/druk/", mail.outbox[1].body)

    def test_do_zaplaty_wymaga_ceny(self):
        res = self.client.post("/admin/www/voucher/generate/", {
            "design": "f", "minutes": "45", "count": "1", "paid": "0", "valid_until": "2027-12-18",
        })
        self.assertIn("price", res.context["form"].errors)
        self.assertFalse(Voucher.objects.exists())

    def test_bez_konfiguracji_poczty_nic_nie_wychodzi(self):
        from django.core import mail

        self.client.post("/admin/www/voucher/generate/", {
            "design": "f", "minutes": "15", "count": "1", "valid_until": "2027-12-18",
            "buyer_email": "klient@example.com", "send": "on",
        })
        self.assertEqual(len(mail.outbox), 0)
        self.assertEqual(Voucher.objects.count(), 1)


@SITE
class VoucherPrintPageTests(TestCase):
    def test_strona_druku_z_linku_w_mailu(self):
        v = Voucher.objects.create(minutes=15, valid_until=date(2027, 12, 18), design="bombka")
        res = self.client.get(f"/v/{v.code}/druk/")
        self.assertContains(res, f'data-code-for="{v.code}"')
        self.assertContains(res, f'href="/v/{v.code}"')
        self.assertContains(self.client.get(f"/v/{v.code}"), f'href="/v/{v.code}/druk"')

    def test_anulowany_wykorzystany_i_nieznany_bez_druku(self):
        for status in (Voucher.Status.CANCELLED, Voucher.Status.USED):
            v = Voucher.objects.create(minutes=15, valid_until=date(2027, 12, 18), status=status)
            self.assertEqual(self.client.get(f"/v/{v.code}/druk/").status_code, 404)
        self.assertEqual(self.client.get("/v/ZZZZZZZZ/druk/").status_code, 404)


class VoucherCheckTests(TestCase):
    """Sprawdzanie kodu w adminie: wpisany jak na kartce, status jednym kliknięciem."""

    URL = "/admin/www/voucher/check/"

    def setUp(self):
        from django.contrib.auth.models import User

        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))
        self.v = Voucher.objects.create(
            code="TEST2345", minutes=20, valid_until=date.today() + timedelta(days=30),
            recipient="Ola",
        )

    def test_kod_jak_na_kartce(self):
        res = self.client.get(self.URL, {"code": " test-2345 "})
        self.assertContains(res, "TEST-2345")
        self.assertContains(res, 'class="stan ok"')
        self.assertContains(res, "Ola")
        self.assertContains(res, 'name="status" value="booked"')

    def test_nieznany_kod(self):
        res = self.client.get(self.URL, {"code": "ZZZZ9999"})
        self.assertContains(res, 'class="stan zle"')

    def test_po_terminie_i_nieoplacony(self):
        self.v.valid_until = date.today() - timedelta(days=1)
        self.v.save()
        self.assertContains(self.client.get(self.URL, {"code": "TEST2345"}), 'class="stan uwaga"')
        self.v.status = Voucher.Status.UNPAID
        self.v.save()
        res = self.client.get(self.URL, {"code": "TEST2345"})
        self.assertContains(res, 'class="stan zle"')
        self.assertNotContains(res, 'name="status"')

    def test_umowiony_potem_wykorzystany(self):
        res = self.client.post(self.URL, {"code": "test-2345", "status": "booked"})
        self.assertRedirects(res, self.URL + "?code=TEST2345")
        self.v.refresh_from_db()
        self.assertEqual(self.v.status, Voucher.Status.BOOKED)
        self.client.post(self.URL, {"code": "TEST2345", "status": "used"})
        self.v.refresh_from_db()
        self.assertEqual(self.v.status, Voucher.Status.USED)
        # Wykorzystany nie wraca do aktywnych z tego ekranu.
        self.client.post(self.URL, {"code": "TEST2345", "status": "active"})
        self.v.refresh_from_db()
        self.assertEqual(self.v.status, Voucher.Status.USED)

    def test_link_z_listy(self):
        self.assertContains(self.client.get("/admin/www/voucher/"), self.URL)
