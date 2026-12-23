"""Karty składane w panelu: wydruk, wersje sprzedanych kart, lista."""
from importlib import import_module
from pathlib import Path
from tempfile import TemporaryDirectory

from django.apps import apps
from django.contrib.auth.models import User
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.db.models import ProtectedError
from django.template.loader import render_to_string
from django.test import TestCase, override_settings
from django.urls import reverse

from accounts.roles import set_role
from library.models import Pose
from library.tests.test_api_cover import WEBP, image
from www.karty_panel import with_cover
from www.models import SKY_CREDIT, CardPhoto, Voucher, VoucherCard, VoucherPhoto, VoucherShop
from www.sklep import order_path, voucher_mail

from .test_voucher_sklep import order, seller

ADD = reverse("admin:www_vouchercard_add")
GENERATE = reverse("admin:www_voucher_generate")
LIST = reverse("admin:www_vouchercard_changelist")


class VoucherCardTests(TestCase):
    def setUp(self):
        media = TemporaryDirectory()
        self.addCleanup(media.cleanup)
        self.media = Path(media.name)
        patcher = override_settings(MEDIA_ROOT=self.media, MEDIA_URL="/media/")
        patcher.enable()
        self.addCleanup(patcher.disable)
        self.photo = VoucherPhoto(name="Belly", scenery="sky")
        self.photo.file.save("a.webp", ContentFile(WEBP))
        self.card = VoucherCard(name="Belly", layout="szer", color="ciemna", title="Leć!")
        self.card.save_version([self.frame()])

    def frame(self, **kwargs):
        return CardPhoto(photo=self.photo, **{"x": 20, "y": 30, "zoom": 140, **kwargs})

    def voucher(self, **kwargs):
        return Voucher.objects.create(
            design="wlasna", own_card=self.card, minutes=10, recipient="<b>Ola</b>", **kwargs
        )

    def html(self, voucher):
        return render_to_string(voucher.template, {"v": voucher})

    def test_print_has_the_layout_the_frame_and_the_sources(self):
        html = self.html(self.voucher(wishes="Raz\nDwa"))
        self.assertInHTML(f'<img src="{self.photo.file.url}" alt="" '
                          'style="--x: 20%; --y: 30%; --zoom: 140">', html)
        for part in ("u--szer u--ciemna", "Leć!", "Raz<br>Dwa", "&lt;b&gt;Ola", SKY_CREDIT[:40]):
            self.assertIn(part, html)

    def test_empty_texts_come_from_the_occasion(self):
        self.card.title = ""
        self.assertEqual(self.voucher(occasion="birthday").card,
                         Voucher(occasion="birthday", design="kadr").card)

    def test_sold_card_keeps_its_look(self):
        voucher, old = self.voucher(), self.card.pk
        card = VoucherCard.objects.get(pk=old)
        card.title, card.for_sale = "Inny", True
        card.save_version([self.frame()])
        self.assertNotEqual(card.pk, old)
        voucher = Voucher.objects.get(pk=voucher.pk)
        self.assertEqual((voucher.own_card_id, voucher.card["title"]), (old, "Leć!"))
        self.assertEqual([p.frame for p in voucher.own_card.pictures], [self.frame().frame])
        self.assertTrue(voucher.own_card.archived)
        self.assertFalse(voucher.own_card.for_sale)

    def test_new_frame_is_a_new_look_but_a_new_name_is_not(self):
        self.voucher()
        pk = self.card.pk
        self.card.name, self.card.for_sale = "Belly 2", True
        self.card.save_version([self.frame()])
        self.assertEqual((self.card.pk, VoucherCard.objects.count()), (pk, 1))
        self.card.save_version([self.frame(x=80)])
        self.assertNotEqual(self.card.pk, pk)

    def test_late_save_does_not_bring_back_the_archived_version(self):
        self.voucher()
        late = VoucherCard.objects.get(pk=self.card.pk)
        self.card.title = "Inny"
        self.card.save_version([self.frame()])
        late.name = "Spóźniona"
        late.save_version([self.frame()])
        self.assertEqual([c.title for c in VoucherCard.objects.filter(archived=False)], ["Inny"])

    def test_another_design_drops_the_card(self):
        voucher = self.voucher()
        voucher.design = "kadr"
        self.assertNotIn("u-foto", self.html(voucher))
        self.assertNotEqual(voucher.card["title"], "Leć!")

    def test_unsold_card_changes_in_place(self):
        self.card.title = "Inny"
        self.card.save_version([self.frame(zoom=100)])
        card = VoucherCard.objects.get()
        self.assertEqual((card.title, card.photos.get().zoom), ("Inny", 100))

    def test_used_card_and_photo_cannot_be_deleted(self):
        self.voucher()
        for used in (self.card, self.photo):
            with self.assertRaises(ProtectedError):
                used.delete()
        self.assertTrue(Path(self.photo.file.path).exists())

    def test_starter_cards_copy_the_covers_that_exist(self):
        author = User.objects.create(username="a")
        joints = Pose.objects.first().data if Pose.objects.exists() else {}
        for slug in ("belly-neutral", "sit-neutral"):
            Pose.objects.filter(slug=slug).delete()
            Pose.objects.bulk_create([Pose(slug=slug, data=joints, author=author)])
        pose = Pose.objects.get(slug="belly-neutral")
        pose.cover.save("b.webp", ContentFile(WEBP), save=False)
        Pose.objects.filter(pk=pose.pk).update(cover=pose.cover.name)
        Pose.objects.filter(slug="sit-neutral").update(cover="covers/brak.webp")
        self.card.delete()
        import_module("www.migrations.0025_starter_cards").add_cards(apps, None)
        card = VoucherCard.objects.get()
        self.assertEqual((card.name, card.layout, card.for_sale), ("Belly", "bok", False))
        pose.cover.delete(save=False)
        self.assertEqual(Path(card.photos.get().photo.file.path).read_bytes(), WEBP)

    def test_list_shows_current_cards_to_voucher_sellers(self):
        self.voucher()
        self.card.title = "Nowy tytuł"
        self.card.save_version([self.frame()])
        seller = User.objects.create_user("instruktor", password="x")
        set_role(seller, "vouchers")
        self.client.force_login(seller)
        res = self.client.get(LIST)
        self.assertContains(res, "Nowy tytuł")
        self.assertNotContains(res, "Leć!")
        self.client.force_login(User.objects.create_user("obcy", password="x", is_staff=True))
        self.assertEqual(self.client.get(LIST).status_code, 403)

    def save(self, url=ADD, **data):
        self.client.force_login(User.objects.get_or_create(
            username="rafal", is_superuser=True, is_staff=True)[0])
        res = self.client.post(url, {
            "name": "Nowa", "layout": "bok", "color": "jasna", "title": "", "text": "",
            "occasion": "any", "order": "0", "x": "10", "y": "20", "zoom": "150", **data,
        })
        return res if res.status_code == 200 else VoucherCard.objects.order_by("pk").last()

    def test_new_card_from_the_gallery(self):
        card = self.save(pick=f"photo:{self.photo.pk}")
        self.assertEqual(card.name, "Nowa")
        self.assertEqual(card.photos.get().frame, (self.photo.pk, 10, 20, 150))

    def test_new_card_from_a_file_puts_it_in_the_gallery(self):
        card = self.save(upload=image())
        self.assertEqual(card.photos.get().photo, VoucherPhoto.objects.first())
        res = self.save(upload=image(b"<svg onload=alert(1)>", "a.webp"))
        self.assertContains(res, "2 MB")

    def test_new_card_needs_a_photo(self):
        for pick in ("", "photo:999", "photo:x", "user:1", "pose:999"):
            self.assertContains(self.save(pick=pick), "Wybierz zdjęcie albo wgraj plik.")

    def test_cover_is_copied_and_only_from_visible_records(self):
        author = User.objects.create(username="a")
        pose = Pose(slug="x", data={"name": "Moja"}, author=author)
        pose.cover.save("b.webp", ContentFile(WEBP), save=False)
        Pose.objects.bulk_create([pose])
        pose = Pose.objects.get(slug="x")
        card = self.save(pick=f"pose:{pose.pk}")
        pose.cover.delete(save=False)
        photo = card.photos.get().photo
        self.assertEqual((photo.name, Path(photo.file.path).read_bytes()), ("Moja", WEBP))
        self.assertContains(self.save(pick=f"pose:{pose.pk}"), "Tej okładki nie ma pliku")
        self.assertFalse(with_cover(Pose, User.objects.create(username="b")).exists())
        self.assertTrue(with_cover(Pose, author).exists())

    def test_edit_of_a_sold_card_leaves_the_voucher_alone(self):
        voucher, pick = self.voucher(), f"photo:{self.photo.pk}"
        url = reverse("admin:www_vouchercard_change", args=[self.card.pk])
        self.assertContains(self.client_page(url), f'data-pick="{pick}"')
        card = self.save(url, pick=pick, title="Inny")
        voucher.refresh_from_db()
        self.assertEqual((card.title, voucher.card["title"]), ("Inny", "Leć!"))
        self.assertRedirects(self.client.get(url), "/admin/")

    def test_delete_keeps_the_card_of_a_sold_voucher(self):
        voucher, url = self.voucher(), reverse("admin:www_vouchercard_delete", args=[self.card.pk])
        self.assertContains(self.client_page(url), 'name="post"')
        self.client.post(url, {"post": "yes"})
        voucher.refresh_from_db()
        self.assertTrue(voucher.own_card.archived)
        voucher.delete()
        VoucherCard.objects.update(archived=False)
        self.client.post(url, {"post": "yes"})
        self.assertFalse(VoucherCard.objects.exists())

    def client_page(self, url):
        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))
        return self.client.get(url)

    def test_webp_photo_gets_a_jpeg_file_and_stays_the_same_photo(self):
        pick, old = f"photo:{self.photo.pk}", self.photo.file
        jpeg = image(b"\xff\xd8\xff\xe0" + bytes(20), "a.jpg")
        url = reverse("admin:www_vouchercard_photo", args=[pick])
        self.assertEqual(b"".join(self.client_page(url).streaming_content), WEBP)
        photo = self.save(pick=pick, jpeg=jpeg).pictures[0].photo
        self.assertEqual((photo.pk, photo.credits), (self.photo.pk, self.photo.credits))
        self.assertTrue(photo.file.name.endswith(".jpg"))
        self.assertTrue(old.storage.exists(old.name))
        jpeg.seek(0)
        again = self.save(pick=pick, jpeg=jpeg).pictures[0].photo
        self.assertEqual(again.file.name, photo.file.name)
        self.assertEqual(VoucherPhoto.objects.count(), 1)
        for wrong in ("photo:999", "user:1", "pose:x"):
            url = reverse("admin:www_vouchercard_photo", args=[wrong])
            self.assertEqual(self.client.get(url).status_code, 404)
        self.client.logout()
        self.assertEqual(self.client.get(url).status_code, 302)

    def sell(self, **kwargs):
        VoucherCard.objects.update(for_sale=True, **kwargs)
        cache.clear()
        return VoucherShop.objects.create(enabled=True, seller=seller(), designs=["kadr", "f"])

    def order(self, **extra):
        with override_settings(ROOT_URLCONF="config.urls_site"):
            return order(self.client, **{"design": f"k{self.card.pk}", **extra})

    def test_shop_sells_only_cards_marked_for_sale(self):
        self.sell()
        hidden = VoucherCard(name="Ukryta")
        hidden.save_version([self.frame()])
        with override_settings(ROOT_URLCONF="config.urls_site"):
            page = self.client.get("/voucher/kup/")
        self.assertEqual(list(page.context["form"].picks), [f"k{self.card.pk}", "f"])
        self.assertContains(page, SKY_CREDIT.split(" (")[0])
        self.assertEqual(self.order(design=f"k{hidden.pk}").status_code, 200)
        self.assertFalse(Voucher.objects.exists())
        self.order()
        voucher = Voucher.objects.get()
        self.assertEqual((voucher.design, voucher.own_card), ("wlasna", self.card))

    def test_shop_closes_without_a_card_to_choose(self):
        shop = self.sell()
        VoucherShop.objects.update(designs=["kadr", "tor"])
        shop.refresh_from_db()
        shop.clean()
        VoucherCard.objects.update(for_sale=False)
        with self.assertRaises(ValidationError):
            shop.clean()
        with override_settings(ROOT_URLCONF="config.urls_site"):
            self.assertEqual(self.client.get("/voucher/kup/").status_code, 404)
            self.assertNotContains(self.client.get("/"), "/voucher/kup/")

    def test_shop_opens_with_a_card_that_fits_the_occasion(self):
        self.sell(occasion="birthday")
        with override_settings(ROOT_URLCONF="config.urls_site"):
            form = self.client.get("/voucher/kup/").context["form"]
        self.assertEqual((form["occasion"].value(), form["design"].value()), ("any", "f"))

    def test_card_for_one_occasion(self):
        self.sell(occasion="birthday")
        self.assertContains(self.order(occasion="any"), "Ta karta jest na inną okazję")
        self.assertEqual(self.order(occasion="birthday").status_code, 302)
        VoucherShop.objects.update(designs=[])
        with override_settings(ROOT_URLCONF="config.urls_site"):
            form = self.client.get("/voucher/kup/").context["form"]
        self.assertEqual([o for o, _ in form.fields["occasion"].choices], ["birthday"])

    def test_buyer_keeps_the_archived_card_or_takes_another(self):
        self.sell()
        voucher = Voucher.objects.get(pk=self.voucher(price=1).pk)
        self.card.refresh_from_db()
        self.card.title = "Inny"
        self.card.save_version([self.frame()])
        data = {"recipient": "Staś", "wishes": ""}
        with override_settings(ROOT_URLCONF="config.urls_site"):
            url = order_path(voucher)
            self.assertContains(self.client.get(url), "Belly (obecna)")
            for key, card in ((voucher.key, voucher.own_card), (f"k{self.card.pk}", self.card),
                              ("f", None)):
                self.assertEqual(self.client.post(url, data | {"design": key}).status_code, 302)
                voucher.refresh_from_db()
                self.assertEqual((voucher.recipient, voucher.own_card), ("Staś", card))

    def test_generator_and_voucher_form_take_cards(self):
        data = {"occasion": "any", "minutes": "10", "count": "2", "active": "on",
                "valid_until": "2099-01-01"}
        self.assertContains(self.client_page(GENERATE), "Karty z panelu")
        self.client.post(GENERATE, data | {"design": f"k{self.card.pk}"})
        self.assertEqual(self.card.vouchers.count(), 2)
        VoucherCard.objects.update(occasion="aff")
        res = self.client.post(GENERATE, data | {"design": f"k{self.card.pk}"})
        self.assertContains(res, "Ta karta jest na inną okazję")
        VoucherCard.objects.update(occasion="any")
        voucher = self.card.vouchers.first()
        url = reverse("admin:www_voucher_change", args=[voucher.pk])
        form = self.client.get(url).context["adminform"].form
        data = {b.html_name: b.value() for b in form if b.value() not in (None, False)}
        data |= {b.html_initial_name: b.value() for b in form if b.field.show_hidden_initial}
        for change, card in (({"note": "x"}, self.card), ({"design": "f"}, None)):
            self.assertEqual(self.client.post(url, data | change).status_code, 302)
            voucher.refresh_from_db()
            self.assertEqual((voucher.note, voucher.own_card), (change.get("note", ""), card))

    def test_mail_shows_the_photo_and_its_sources(self):
        voucher = self.voucher(buyer_email="a@example.com")
        html = voucher_mail([voucher], "V", "Treść").alternatives[0][0]
        self.assertIn(f'src="https://made4.pl{self.photo.file.url}"', html)
        self.assertIn("EOxCloudless", html)

    def test_design_without_a_card_is_not_offered(self):
        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))
        for url in ("/admin/www/voucher/generate/", "/admin/www/voucher/add/",
                    "/admin/www/vouchershop/1/change/"):
            self.assertNotContains(self.client.get(url, follow=True), 'value="wlasna"')
