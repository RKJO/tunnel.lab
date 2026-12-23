"""Karty składane w panelu: wydruk, wersje sprzedanych kart, lista."""
from importlib import import_module
from pathlib import Path
from tempfile import TemporaryDirectory

from django.apps import apps
from django.contrib.auth.models import User
from django.core.files.base import ContentFile
from django.db.models import ProtectedError
from django.template.loader import render_to_string
from django.test import TestCase, override_settings
from django.urls import reverse

from accounts.roles import set_role
from library.models import Pose
from library.tests.test_api_cover import WEBP, image
from www.karty_panel import with_cover
from www.models import SKY_CREDIT, CardPhoto, Voucher, VoucherCard, VoucherPhoto

ADD = reverse("admin:www_vouchercard_add")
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

    def test_design_without_a_card_is_not_offered(self):
        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))
        for url in ("/admin/www/voucher/generate/", "/admin/www/voucher/add/",
                    "/admin/www/vouchershop/1/change/"):
            self.assertNotContains(self.client.get(url, follow=True), 'value="wlasna"')
