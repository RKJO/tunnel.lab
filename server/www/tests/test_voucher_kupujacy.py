"""Strona kupującego po aktywacji (link z maila), „Odstąp od umowy” i mail z obrazem karty."""
from django.contrib.auth.models import User
from django.core import mail
from django.core.cache import cache
from django.test import TestCase

from www.models import Voucher, VoucherShop
from www.sklep import order_path, save_card, voucher_mail, voucher_text

from .test_voucher_sklep import SITE, seller


@SITE
class BuyerPageTests(TestCase):
    def setUp(self):
        cache.clear()
        VoucherShop.objects.create(enabled=False, seller=seller(), designs=["bohater", "lotnicy"])
        self.v = self.voucher()
        self.url = order_path(self.v)

    def voucher(self, **extra):
        return Voucher.objects.create(**{
            "minutes": 10, "status": "active", "design": "kadr", "occasion": "birthday",
            "recipient": "Ola", "wishes": "Sto lat!", "price": "676.50",
            "buyer_email": "klient@example.com", **extra})

    def change(self, v=None, **extra):
        res = self.client.post(order_path(v or self.v), {
            "design": "lotnicy", "recipient": "Ola i Staś", "wishes": "Leć!\r\nBabcia", **extra})
        (v or self.v).refresh_from_db()
        return res

    def assertSaved(self, res):
        # Podpis adresu zawiera sekundę: nowy order_path() bywa już inny niż ten z żądania.
        self.assertRedirects(res, res.request["PATH_INFO"] + "?zapisane=1")

    def test_zmiana_karty_i_wydruk(self):
        # Działa także przy wyłączonym sklepie: voucher jest już kupiony.
        before = {f: getattr(self.v, f) for f in ("code", "valid_until", "minutes", "occasion")}
        res = self.change(minutes="20", occasion="pair", status="used", code="HAKER123")
        self.assertSaved(res)
        self.assertEqual((self.v.design, self.v.recipient, self.v.wishes),
                         ("lotnicy", "Ola i Staś", "Leć!\nBabcia"))
        self.assertEqual({f: getattr(self.v, f) for f in before}, before)
        self.assertEqual(self.v.status, "active")
        printed = f"/v/{self.v.code}/druk"
        self.assertRedirects(self.change(print=""), printed)
        self.assertContains(self.client.get(printed), "<p>Ola i Staś</p>")

    def test_puste_imie_to_na_okaziciela(self):
        self.change(recipient="", wishes="")
        self.assertEqual((self.v.recipient, self.v.wishes), ("", ""))
        self.assertContains(self.client.get(f"/v/{self.v.code}/druk/"), "<p>na okaziciela</p>")
        # Zaznaczone w adminie: imię pod spodem nie wychodzi na jaw i nie ginie.
        v = self.voucher(bearer=True, recipient="Sekret")
        self.assertNotContains(self.client.get(order_path(v)), "Sekret")
        self.change(v, recipient="")
        self.assertEqual((v.recipient, v.bearer), ("Sekret", True))
        self.change(v, recipient="Ola")
        self.assertEqual((v.recipient, v.bearer), ("Ola", False))

    def test_po_umowieniu_i_przed_wplata_nic_sie_nie_zmienia(self):
        for status in ("unpaid", "booked", "used", "cancelled"):
            v = self.voucher(status=status)
            self.assertNotContains(self.client.get(order_path(v)), "data-karta-form")
            self.assertNotContains(self.change(v), "data-karta-form")
            self.assertEqual((v.design, v.recipient, v.wishes), ("kadr", "Ola", "Sto lat!"))

    def test_zly_wzor_i_za_dlugie_zyczenia(self):
        for bad in ({"design": "bombka"}, {"design": "x"}, {"wishes": "a" * 201}):
            self.assertContains(self.change(**bad), "errorlist")
            self.assertEqual((self.v.design, self.v.wishes), ("kadr", "Sto lat!"))
        # Wzór, którego sklep już nie sprzedaje, zostaje, jeśli voucher go ma.
        v = self.voucher(design="bombka")
        self.assertSaved(self.change(v, design="bombka"))

    def test_linku_kupujacego_nie_ma_na_voucherze(self):
        for path in (f"/v/{self.v.code}", f"/v/{self.v.code}/druk/"):
            self.assertNotContains(self.client.get(path), "zamowienie")
            self.assertNotEqual(self.client.post(path, {"recipient": "X"}).status_code, 500)
        self.v.refresh_from_db()
        self.assertEqual(self.v.recipient, "Ola")
        for token in (str(self.v.pk), self.v.code, self.url.split("/")[-2][:-1] + "_"):
            self.assertEqual(self.client.post(f"/voucher/zamowienie/{token}/", {}).status_code, 404)

    def test_strona_nie_trafia_do_statystyk_ani_pamieci(self):
        res = self.client.get(self.url)
        self.assertNotContains(res, "umami")
        self.assertContains(res, "noindex")
        self.assertIn("no-store", res["Cache-Control"])
        self.assertEqual(res["Referrer-Policy"], "no-referrer")
        self.assertContains(self.client.get("/"), "umami")

    def test_odstap_od_umowy(self):
        for status, shown in (("unpaid", 1), ("active", 1), ("booked", 1), ("used", 0),
                              ("cancelled", 0)):
            page = self.client.get(order_path(self.voucher(status=status)))
            self.assertContains(page, ">Odstąp od umowy</a>", count=shown)

    def test_wpisany_html_zostaje_tekstem(self):
        self.change(recipient="<b>Ola</b>", wishes="</template><script>x</script>")
        page = self.client.get(self.url)
        self.assertContains(page, "&lt;b&gt;Ola&lt;/b&gt;")
        self.assertNotContains(page, "<script>x")

    def test_mail_z_obrazem_i_czytelny_bez_niego(self):
        self.change(recipient="<b>Ola</b>", wishes="https://zle.example/ <i>")
        pair = self.voucher(occasion="pair", minutes=20, bearer=True, recipient="Sekret")
        old = self.voucher(design="f", recipient="")
        shop = VoucherShop.load()
        kid = self.voucher(design="bohater", recipient="Staś")
        group = [self.v, pair, old, kid]
        voucher_mail(group, "Voucher", voucher_text(group, shop)).send()
        sent = mail.outbox[-1]
        html, kind = sent.alternatives[0]
        self.assertEqual((sent.to, kind), (["klient@example.com"], "text/html"))
        for picture in ("lotnicy", "pair", "bohater"):
            self.assertIn(f"https://made4.pl/static/www/voucher/mail/{picture}.jpg", html)
        self.assertEqual(html.count("<img"), 3)  # stary wzór bez obrazu: ma przykładowy kod
        self.assertNotIn("Sekret", html + sent.body)
        self.assertIn("&lt;b&gt;Ola&lt;/b&gt;", html)
        self.assertNotIn("<b>Ola", html)
        self.assertNotIn('href="https://zle', html)
        for v in group:
            for text in (html, sent.body):
                self.assertIn(str(v), text)
                self.assertIn(f"https://made4.pl/v/{v.code}/druk/", text)
        self.assertIn('<a href="https://made4.pl/voucher/zamowienie/', html)
        self.assertIn("link tylko dla Ciebie", sent.body)
        voucher_mail([old], "V", "Zasady: https://made4.pl/voucher/regulamin/.").send()
        html = mail.outbox[-1].alternatives[0][0]
        self.assertIn('href="https://made4.pl/voucher/regulamin/"', html)
        booked = self.voucher(status="booked")
        self.assertNotIn("link tylko dla Ciebie", voucher_text([booked], shop))

    def test_lot_umowiony_w_chwili_zapisu(self):
        data = {"recipient": "X", "wishes": ""}
        Voucher.objects.filter(pk=self.v.pk).update(status="booked")
        self.assertEqual(save_card(self.v, data, {"design": "lotnicy"}), 0)
        self.v.refresh_from_db()
        self.assertEqual(self.v.recipient, "Ola")


class AdminKeepsBuyerChangesTests(TestCase):
    def test_zapis_w_panelu_nie_cofa_zmian_kupujacego(self):
        self.client.force_login(User.objects.create_superuser("szef", password="x"))
        v = Voucher.objects.create(minutes=10, status="active", design="kadr", recipient="Ola",
                                   wishes="Sto\nlat", buyer_email="a@example.com")
        url = f"/admin/www/voucher/{v.pk}/change/"
        form = self.client.get(url).context["adminform"].form
        data = {b.html_name: b.value() for b in form if b.value() not in (None, False)}
        data |= {b.html_initial_name: b.value() for b in form if b.field.show_hidden_initial}
        # Ekran jest otwarty, kupujący zmienia kartę, admin umawia lot i poprawia same życzenia.
        save_card(v, {"recipient": "Staś", "wishes": "Leć"}, {"design": "bohater"})
        res = self.client.post(url, data | {"status": "booked", "wishes": "Od admina"})
        self.assertEqual(res.status_code, 302)
        v.refresh_from_db()
        self.assertEqual((v.status, v.design, v.recipient, v.wishes),
                         ("booked", "bohater", "Staś", "Od admina"))
