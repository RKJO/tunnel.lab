"""Ekran „Dziś”: kolejka, aktywacja jednym kliknięciem z cofnięciem i to, co widzi każda rola."""
from datetime import date, time, timedelta

from django.contrib.admin.models import LogEntry
from django.contrib.auth.models import Permission, User
from django.core import mail
from django.test import TestCase, override_settings
from django.utils import timezone

from accounts.roles import set_role
from www.dzis import whatsapp
from www.models import Inquiry, Voucher, VoucherShop
from www.tests.test_voucher_instruktor import instructor
from www.tests.test_voucher_sklep import seller

START = "/start/dzis/"
TODAY = timezone.localdate()


def unpaid(**data):
    v = Voucher.objects.create(**{"minutes": 10, "status": "unpaid", "price": 550,
                                  "buyer_name": "Jan Kowalski", "buyer_email": "k@example.com",
                                  **data})
    # Zamówiony dziesięć dni temu, ważny rok od zamówienia.
    Voucher.objects.filter(pk=v.pk).update(sold=TODAY - timedelta(days=10))
    v.refresh_from_db()
    return v


@override_settings(EMAIL_HOST="smtp.example.com", SITE_URL="https://made4.pl")
class TodayTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser("rafal", "r@example.com", "x")
        self.client.force_login(self.admin)

    def act(self, key, what):
        return self.client.post(f"{START}?co={key}", {"ruch": what}, follow=True)

    def titles(self, page):
        case = page.context["case"]
        return [c["title"] for c in ([case] if case else []) + page.context["rest"]]

    def test_pusty_dzien(self):
        page = self.client.get(START)
        self.assertContains(page, "Nic nie czeka")
        self.assertContains(page, "Nie ma umówionych lotów")

    def test_aktywacja_i_cofniecie_niczego_nie_gubia(self):
        v = unpaid(ordered_online=True)
        before = Voucher.objects.values().get()
        page = self.act(f"v{v.pk}", "aktywuj")
        v.refresh_from_db()
        self.assertEqual((v.status, v.sold, v.paid), ("active", TODAY, TODAY))
        self.assertEqual((v.code, v.valid_until), (before["code"], before["valid_until"]))
        self.assertEqual(mail.outbox, [])  # mail dopiero z ekranu z adresem i treścią
        self.assertContains(page, "Cofnij aktywację")
        self.assertContains(page, f"/admin/www/voucher/mail/?ids={v.pk}&amp;dzis")
        self.act(f"v{v.pk}", "cofnij")
        # Zostaje tylko ślad po wpłacie: z nim sprzątanie starych zamówień nie skasuje rekordu.
        self.assertEqual(Voucher.objects.values().get(), before | {"paid": TODAY})
        Voucher.objects.update(sold=TODAY - timedelta(days=100))
        self.assertEqual(Voucher.purge_unpaid(), 0)
        self.assertEqual(LogEntry.objects.count(), 2)

    def test_cofniecie_po_wyslaniu_pamieta_mail_i_nie_kasuje_zamowienia(self):
        v = unpaid(ordered_online=True)
        Voucher.objects.update(sold=TODAY - timedelta(days=100))
        self.act(f"v{v.pk}", "aktywuj")
        url = f"/admin/www/voucher/mail/?ids={v.pk}&dzis"
        shown = self.client.get(url).context
        res = self.client.post(url, {"send": "1", "body": shown["body"], "shown": shown["shown"]})
        self.assertRedirects(res, START, fetch_redirect_response=False)
        self.assertEqual([m.to for m in mail.outbox], [["k@example.com"]])
        page = self.act(f"v{v.pk}", "cofnij")
        self.assertContains(page, "Kod z tego maila nie działa")
        self.assertEqual(Voucher.purge_unpaid(), 0)
        v.refresh_from_db()
        self.assertIsNotNone(v.sent)

    def test_drugie_klikniecie_i_umowiony_lot(self):
        v = unpaid()
        self.act(f"v{v.pk}", "aktywuj")
        sold_before = Voucher.objects.get().sold_before
        self.assertContains(self.act(f"v{v.pk}", "aktywuj"), "Nic nie zmieniono")
        self.assertEqual(Voucher.objects.get().sold_before, sold_before)
        Voucher.objects.update(status="booked")
        self.assertContains(self.act(f"v{v.pk}", "cofnij"), "Nic nie zmieniono")
        self.assertEqual(Voucher.objects.get().status, "booked")

    def test_nieaktywny_ustawiony_na_liscie_tez_odzyskuje_date(self):
        v = unpaid()
        self.act(f"v{v.pk}", "aktywuj")
        self.client.post("/admin/www/voucher/", {
            "form-TOTAL_FORMS": "1", "form-INITIAL_FORMS": "1",
            "form-0-id": str(v.pk), "form-0-status": "unpaid", "_save": "Zapisz"})
        v.refresh_from_db()
        self.assertEqual((v.status, v.sold), ("unpaid", TODAY - timedelta(days=10)))

    def test_cofnac_mozna_przez_tydzien_i_przed_faktura(self):
        v = unpaid()
        self.act(f"v{v.pk}", "aktywuj")
        late = TODAY - timedelta(days=8)
        for change in ({"paid": late}, {"paid": TODAY, "invoice_issued": True}):
            Voucher.objects.update(**change)
            self.assertNotContains(self.client.get(START, {"co": f"v{v.pk}"}), "Cofnij aktywację")
            self.assertContains(self.act(f"v{v.pk}", "cofnij"), "Nic nie zmieniono")
            self.assertEqual(Voucher.objects.get().status, "active")

    def test_jeden_mail_na_caly_zakup(self):
        a, b, other = unpaid(), unpaid(), unpaid(buyer_email="inny@example.com")
        for v in (a, b, other):
            page = self.act(f"v{v.pk}", "aktywuj")
        self.assertContains(page, f"?ids={other.pk}&amp;dzis")
        page = self.client.get(START, {"co": f"v{a.pk}"})
        self.assertCountEqual(page.context["case"]["ids"].split(","), [str(a.pk), str(b.pk)])

    def test_kolejka_i_loty(self):
        unpaid()
        Voucher.objects.create(minutes=10, status="booked", recipient="Po", flight_time=time(12),
                               flight_date=TODAY - timedelta(days=1), flight_place="warszawa")
        Voucher.objects.create(minutes=10, status="booked", recipient="Przed", flight_time=time(12),
                               flight_date=TODAY + timedelta(days=1), flight_place="warszawa")
        Voucher.objects.create(minutes=10, recipient="Koniec",
                               valid_until=TODAY + timedelta(days=5))
        Voucher.objects.create(minutes=10, status="used", recipient="Zużyty")
        Inquiry.objects.create(name="Kuba", phone="600 100 200", slot_date=TODAY, offer="aff")
        Inquiry.objects.create(name="Ola", phone="1", status="confirmed", slot_date=TODAY)
        Inquiry.objects.create(name="Dawno", phone="1", status="contacted")
        page = self.client.get(START)
        self.assertEqual(self.titles(page), [
            "Kuba: przygotowanie do AFF", "Po locie: Po", "Wpłata: Jan Kowalski"])
        self.assertContains(page, "3 sprawy czekają")
        self.assertEqual([f["who"] for f in page.context["flights"]], ["Ola", "Przed"])
        self.assertEqual([v.recipient for v in page.context["ending"]], ["Koniec"])
        self.assertContains(page, "po terminie")

    def test_zgloszenie_odpisane_umowione_i_cofniete(self):
        z = Inquiry.objects.create(name="Kuba", phone="600 100 200", slot_date=TODAY)
        for what, status in (("odpisane", "contacted"), ("umowione", "confirmed"), ("nowe", "new")):
            self.act(f"z{z.pk}", what)
            z.refresh_from_db()
            self.assertEqual(z.status, status)
        self.assertContains(self.act(f"z{z.pk}", "aktywuj"), "Nic nie zmieniono")

    def test_link_whatsapp(self):
        z = Inquiry(name="Kuba", phone="600 100-200", slot_date=date(2027, 1, 2),
                    slot_from=time(14))
        self.assertTrue(whatsapp(z).startswith("https://wa.me/48600100200?text=Cze%C5%9B%C4%87"))
        self.assertIn("02.01.2027", whatsapp(z))
        for phone in ("+48 600 100 200", "0048600100200", "0600100200"):
            self.assertIn("/48600100200?", whatsapp(Inquiry(name="x", phone=phone)))
        self.assertIsNone(whatsapp(Inquiry(name="x", phone="brak")))

    def test_dziwny_adres_otwiera_pierwsza_sprawe(self):
        unpaid()
        for key in ("v999", "z1", "x", "v1;", "v" + "9" * 30):
            self.assertContains(self.client.get(START, {"co": key}), "Wpłata: Jan Kowalski")

    # Role: dokładnie to, co w adminie.

    def test_instruktor_z_voucherami_widzi_i_rusza_tylko_swoje(self):
        VoucherShop.objects.create(seller=seller())
        m = instructor()
        mine, other = unpaid(instructor=m), unpaid(buyer_name="Cudzy Klient", invoice=True)
        z = Inquiry.objects.create(name="Kuba", phone="600100200")
        self.client.force_login(m)
        page = self.client.get(START)
        self.assertEqual(self.titles(page), ["Wpłata: Jan Kowalski"])
        for secret in ("Cudzy Klient", "Kuba", "Faktury", "Wycena"):
            self.assertNotContains(page, secret)
        for key in (f"v{other.pk}", f"z{z.pk}"):
            self.assertNotContains(self.client.get(START, {"co": key}), "Cudzy Klient")
        self.act(f"v{other.pk}", "aktywuj")
        self.assertEqual(self.act(f"z{z.pk}", "odpisane").status_code, 403)
        self.act(f"v{mine.pk}", "aktywuj")
        self.assertEqual(list(Voucher.objects.filter(status="active")), [mine])
        z.refresh_from_db()
        self.assertEqual(z.status, "new")

    def test_zwykly_instruktor_i_redaktor_nie_maja_dzis(self):
        v = unpaid()
        for role, url in (("instructor", "/"), ("editor", None)):
            user = User.objects.create_user(role, f"{role}@example.com", "x")
            set_role(user, role)
            self.client.force_login(User.objects.get(pk=user.pk))
            res = self.client.post(f"{START}?co=v{v.pk}", {"ruch": "aktywuj"})
            self.assertRedirects(res, "/start/", fetch_redirect_response=False)
            res = self.client.get("/start/")
            if url:
                self.assertRedirects(res, url, fetch_redirect_response=False)
            else:
                self.assertContains(res, "dokąd idziemy")
                self.assertNotContains(res, "Jan Kowalski")
        self.assertEqual(Voucher.objects.get().status, "unpaid")

    def test_sam_podglad_nie_aktywuje(self):
        user = User.objects.create_user("biuro", is_staff=True)
        user.user_permissions.set(Permission.objects.filter(codename="view_voucher"))
        v = unpaid(instructor=user)
        self.client.force_login(user)
        page = self.client.get(START)
        self.assertContains(page, "Wpłata: Jan Kowalski")
        self.assertNotContains(page, 'name="ruch"')
        self.assertEqual(self.act(f"v{v.pk}", "aktywuj").status_code, 403)

    def test_dolny_pasek_tylko_z_voucherami(self):
        self.assertContains(self.client.get("/admin/"), 'class="dolny"')
        ed = User.objects.create_user("ed", "e@example.com", "x")
        set_role(ed, "editor")
        self.client.force_login(User.objects.get(pk=ed.pk))
        self.assertNotContains(self.client.get("/admin/"), 'class="dolny"')
